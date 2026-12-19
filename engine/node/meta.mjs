// meta = publishing kit for the finished video: title, description with exact chapter timestamps, tags, hashtags,
// thumbnail and captions, written to out/ ready to paste into YouTube (and reusable for other platforms).
// The words come from videos/<slug>/meta.js (written by the agent); the timestamps and limits come from here.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { videoDir, outDir, buildDir, UserError, ok, warn, fail, log, paint } from './util.mjs';
import { buildTiming } from './build.mjs';
import { startServer } from './server.mjs';
import { launchBrowser, openStage } from './browser.mjs';

const LIMITS = { title: 100, titleIdeal: 70, description: 5000, tags: 500, hashtags: 15, x: 280, linkedin: 3000 };

const stamp = (s) => {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/** Scenes → YouTube chapters. Scenes without a label join the previous chapter; chapters under 10 s are merged. */
export function chapters(timing, overrides = {}) {
  const out = [];
  for (const sc of timing.scenes) {
    const o = overrides[sc.id];
    let label = o === undefined ? sc.chapter : o;
    if (!out.length) label = label || overrides.intro || 'Intro';
    if (!label || (out.length && out[out.length - 1].label === label)) { out[out.length - 1].end = sc.end; continue; }
    out.push({ label: String(label), start: sc.start, end: sc.end });
  }
  for (let i = out.length - 1; i > 0; i--) {
    if (out[i].end - out[i].start < 10) { out[i - 1].end = out[i].end; out.splice(i, 1); }
  }
  if (out.length > 1 && out[0].end - out[0].start < 10) { out[1].start = 0; out.shift(); }
  return out.map((c) => ({ ...c, time: stamp(c.start) }));
}

const tagLength = (tags) => tags.reduce((n, t) => n + t.length + (/\s/.test(t) ? 2 : 0), 0) + Math.max(0, tags.length - 1);

async function loadMeta(slug) {
  const p = path.join(videoDir(slug), 'meta.js');
  if (!fs.existsSync(p)) {
    throw new UserError(`videos/${slug}/meta.js not found. Create it (see "Publishing metadata" in AGENTS.md, or copy templates/video/meta.js).`);
  }
  const mod = await import(pathToFileURL(p).href + '?t=' + Date.now());
  if (!mod.default || typeof mod.default !== 'object') throw new UserError(`videos/${slug}/meta.js must \`export default { … }\``);
  return mod.default;
}

export async function meta(slug, flags = {}) {
  const m = await loadMeta(slug);
  const { timing, script } = await buildTiming(slug, { quiet: true });
  const errors = [], warnings = [];
  const E = (s) => errors.push(s), Wn = (s) => warnings.push(s);

  // --- title
  const title = String(m.title || '').trim();
  if (!title) E('title is required');
  if (title.length > LIMITS.title) E(`title is ${title.length} characters (YouTube limit ${LIMITS.title})`);
  else if (title.length > LIMITS.titleIdeal) Wn(`title is ${title.length} characters; search results cut it off near ${LIMITS.titleIdeal}`);
  if (/[<>]/.test(title)) E('title contains < or > (not allowed by YouTube)');
  if (title && title === title.toUpperCase() && /[A-Z]{6}/.test(title)) Wn('title is all caps');

  // --- Shorts (vertical): no chapters or custom thumbnail; they live to send viewers to a long video
  const isShort = script.size.h > script.size.w;
  if (isShort && timing.duration > 180) E(`a vertical video must be 3:00 or shorter to count as a Short (this is ${Math.round(timing.duration)} s)`);
  if (isShort && !/#shorts/i.test(title)) Wn('Short title has no #Shorts; optional, but it helps the first impressions');
  let related = null;
  if (isShort && m.related) {
    try { related = String((await loadMeta(m.related)).title || m.related); }
    catch { E(`meta.js related: "${m.related}" is not a video with a meta.js`); }
  } else if (isShort) Wn('Short has no `related: \'<long-video slug>\'` in meta.js; the Related-video link is what turns Short views into long-video views');

  // --- chapters
  const ch = m.chapters === false || isShort ? [] : chapters(timing, m.chapters || {});
  if (!isShort && m.chapters !== false && ch.length < 3) Wn(`only ${ch.length} chapter(s); YouTube needs at least 3 to show chapters (add \`chapter\` to scenes in script.js)`);
  const chapterBlock = ch.map((c) => `${c.time} ${c.label}`).join('\n');

  // --- hashtags and tags
  const hashtags = (m.hashtags || []).map((h) => String(h).trim().replace(/^#/, ''));
  for (const h of hashtags) if (!h || /[\s#]/.test(h)) E(`hashtag "${h}" must be one word with no spaces`);
  if (hashtags.length > LIMITS.hashtags) Wn(`${hashtags.length} hashtags; YouTube ignores all of them past 60 and shows only the first 3. Keep it under ${LIMITS.hashtags}.`);
  if (new Set(hashtags.map((h) => h.toLowerCase())).size !== hashtags.length) Wn('duplicate hashtags');
  const hashLine = hashtags.map((h) => `#${h}`).join(' ');

  const tags = (m.tags || []).map((t) => String(t).trim()).filter(Boolean);
  for (const t of tags) if (/[,<>]/.test(t)) E(`tag "${t}" contains a comma or angle bracket`);
  const tl = tagLength(tags);
  if (tl > LIMITS.tags) E(`tags total ${tl} characters (YouTube limit ${LIMITS.tags}); remove some`);
  if (new Set(tags.map((t) => t.toLowerCase())).size !== tags.length) Wn('duplicate tags');
  if (!tags.length) Wn('no tags');

  // --- description
  let body = String(m.description || '').trim();
  if (!body) E('description is required');
  const fill = (s) => s.replaceAll('{chapters}', chapterBlock).replaceAll('{hashtags}', hashLine).replaceAll('{title}', title);
  let description = fill(body);
  if (chapterBlock && !body.includes('{chapters}')) description += `\n\nChapters\n${chapterBlock}`;
  if (hashLine && !body.includes('{hashtags}')) description += `\n\n${hashLine}`;
  if (description.length > LIMITS.description) E(`description is ${description.length} characters (YouTube limit ${LIMITS.description})`);
  if (/[<>]/.test(description)) E('description contains < or > (not allowed by YouTube)');
  const firstLine = description.split('\n')[0];
  if (firstLine.length > 160) Wn(`the first line of the description is ${firstLine.length} characters; only about 150 show before "…more"`);
  if (/\[[^\]]*\]\([^)]*\)/.test(description)) Wn('description uses markdown links; YouTube shows them literally. Paste plain URLs.');
  if (/\b(TODO|TBD|your-?link|example\.com)\b/i.test(description)) Wn('description still contains a placeholder (TODO / example.com)');

  // --- other platforms (optional)
  const posts = {};
  for (const [k, v] of Object.entries(m.posts || {})) {
    posts[k] = fill(String(v).trim());
    if (LIMITS[k] && posts[k].length > LIMITS[k]) E(`posts.${k} is ${posts[k].length} characters (limit ${LIMITS[k]})`);
  }

  // --- thumbnail: a still from the video itself
  const odir = outDir(slug);
  let thumbFile = null;
  const { hasThumbnail, thumbs } = await import('./thumbs.mjs');
  if (m.thumbnail !== false && flags.thumbnail !== false && hasThumbnail(slug) && flags.thumb == null) {
    // designed thumbnail (thumbnail.js): render every variant, publish the chosen one as thumbnail.jpg
    const r = await thumbs(slug, {});
    const pick = (m.thumbnail && m.thumbnail.variant) || r.made[0]?.name;
    const chosen = r.made.find((x) => x.name === pick);
    if (!chosen) E(`meta.js thumbnail.variant "${pick}" is not a variant of thumbnail.js (have: ${r.made.map((x) => x.name).join(', ')})`);
    else { thumbFile = path.join(odir, 'thumbnail.jpg'); fs.copyFileSync(chosen.file, thumbFile); }
    if (r.made.some((x) => x.errors.length)) E('thumbnail.js threw an error (see above)');
  } else if (m.thumbnail !== false && flags.thumbnail !== false) {
    if (!isShort) Wn('no thumbnail.js — using a still from the video. A designed thumbnail gets far more clicks (docs/thumbnails.md).');
    const th = m.thumbnail || {};
    let at = Number(flags.thumb ?? th.at);
    if (!Number.isFinite(at)) {
      const sc = th.scene ? timing.scenes.find((s) => s.id === th.scene) : timing.scenes[Math.min(1, timing.scenes.length - 1)];
      if (!sc) throw new UserError(`meta.js thumbnail.scene "${th.scene}" is not a scene. Scenes: ${timing.scenes.map((s) => s.id).join(', ')}`);
      const b = th.beat ? sc.beats.find((x) => x.id === th.beat) : null;
      if (th.beat && !b) throw new UserError(`meta.js thumbnail.beat "${th.beat}" is not a beat of scene "${sc.id}"`);
      at = b ? sc.start + b.end + (th.offset || 0) : sc.end - 0.6;
    }
    at = Math.max(0, Math.min(at, timing.duration - 0.05));
    const server = await startServer();
    const browser = await launchBrowser();
    try {
      const st = await openStage(browser, server.url, slug, { mode: 'render', w: script.size.w, h: script.size.h, captions: false });
      let q = 92, buf = await st.shot(at, { format: 'jpeg', quality: q });
      while (buf.length > 2 * 1024 * 1024 && q > 60) { q -= 8; buf = await st.shot(at, { format: 'jpeg', quality: q }); }
      thumbFile = path.join(odir, 'thumbnail.jpg');
      fs.writeFileSync(thumbFile, buf);
      await st.close();
    } finally { await browser.close(); await server.close(); }
  }

  // --- captions travel with the video
  const srt = path.join(buildDir(slug), 'captions.srt');
  const srtOut = fs.existsSync(srt) ? path.join(odir, `${slug}.srt`) : null;
  if (srtOut) fs.copyFileSync(srt, srtOut);
  else Wn('no captions yet (run `build`); upload captions.srt with the video for accessibility and search');

  // --- write
  const data = {
    title, altTitles: m.altTitles || [], description, tags, hashtags,
    category: m.category || 'Education', language: m.language || 'en', madeForKids: false,
    chapters: ch.map(({ time, label, start }) => ({ time, label, seconds: Math.round(start) })),
    duration: Math.round(timing.duration), posts, short: isShort, related: m.related || null,
    files: { video: `${slug}.mp4`, thumbnail: thumbFile && 'thumbnail.jpg', captions: srtOut && `${slug}.srt` },
  };
  const bar = (s) => `==== ${s} ${'='.repeat(Math.max(4, 70 - s.length))}`;
  const txt = [
    bar(`TITLE (${title.length}/${LIMITS.title})`), title, '',
    ...(data.altTitles.length ? [bar('ALTERNATIVE TITLES (for A/B tests)'), ...data.altTitles, ''] : []),
    bar(`DESCRIPTION (${description.length}/${LIMITS.description})`), description, '',
    bar(`TAGS (${tl}/${LIMITS.tags}) paste into the Tags field`), tags.join(', '), '',
    ...(related ? [bar('SHORT: after uploading, in YouTube Studio'), `Related video: ${related}`, 'Upload the long video first, so the link exists on day one.', ''] : []),
    bar('SETTINGS'), `Category: ${data.category}`, `Language: ${data.language}`, 'Audience: not made for kids',
    `Thumbnail: ${data.files.thumbnail || '(none)'}`, `Captions: ${data.files.captions || '(none)'}`, '',
    ...Object.entries(posts).flatMap(([k, v]) => [bar(`POST: ${k.toUpperCase()} (${v.length}${LIMITS[k] ? '/' + LIMITS[k] : ''})`), v, '']),
  ].join('\n');
  const rel = (f) => path.relative(process.cwd(), f);
  const txtFile = path.join(odir, 'youtube.txt'), jsonFile = path.join(odir, 'metadata.json');
  fs.writeFileSync(txtFile, txt);
  fs.writeFileSync(jsonFile, JSON.stringify(data, null, 2));

  log(paint('dim', `\n  ${title}`));
  for (const c of ch) log(`  ${c.time.padStart(5)}  ${c.label}`);
  log('');
  if (timing.estimated) Wn('timing is estimated (narration not built); chapter times will change after `build`');
  for (const w of warnings) warn(w);
  for (const e of errors) fail(e);
  ok(`${[txtFile, jsonFile, thumbFile, srtOut].filter(Boolean).map(rel).join('\n  ')}`);
  if (errors.length) log(paint('dim', '  Fix the errors in meta.js and run again.'));
  return { errors: errors.length, warnings: warnings.length, data };
}
