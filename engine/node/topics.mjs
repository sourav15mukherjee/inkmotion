// Topic finder: find topics with real demand, thin supply and a high bar to copy.
//
//   topics expand "<seed>"      YouTube search suggestions around a seed  → research/<name>/suggestions.txt
//   topics score <name>         score research/<name>/topics.js            → research/<name>/report.md + report.json
//
// Sources (all public): YouTube search suggestions, Wikipedia (opensearch + pageviews), Hacker News (Algolia),
// and — when YOUTUBE_API_KEY is set — the YouTube Data API (search.list, videos.list, channels.list) for supply.
// Every number is a proxy. YouTube does not publish search volume; scores rank candidates, they do not predict views.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, ensureDir, sha1, log, ok, warn, step, paint, UserError } from './util.mjs';

const RESEARCH = path.join(ROOT, 'research');
const CACHE = path.join(RESEARCH, '.cache');
const UA = { 'User-Agent': 'inkmotion-topic-finder/1.0 (open-source research tool)' };
const DAY = 86400e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'topics';
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const fmtN = (n) => n == null ? '–' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k' : String(Math.round(n));

const stats = { requests: 0, cached: 0, ytSearch: 0, ytUnits: 0 };

// ------------------------------------------------------------------ cached fetch
async function getJSON(url, { ttlDays = 7, fresh = false, text = false } = {}) {
  const key = sha1(url.replace(/([?&]key=)[^&]+/, '$1*'));          // never let the API key reach the cache name
  const file = path.join(CACHE, key + '.json');
  if (!fresh && fs.existsSync(file)) {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Date.now() - c.at < ttlDays * DAY) { stats.cached++; return c.body; }
  }
  let last;
  for (let attempt = 0; attempt < 5; attempt++) {
    stats.requests++;
    const r = await fetch(url, { headers: UA }).catch((e) => ({ ok: false, status: 0, statusText: e.message }));
    if (r.ok) {
      const body = text ? await r.text() : await r.json();
      ensureDir(CACHE);
      fs.writeFileSync(file, JSON.stringify({ at: Date.now(), body }));
      await sleep(/wikimedia|wikipedia/.test(url) ? 350 : 120);   // stay well under public rate limits
      return body;
    }
    last = r;
    if (r.status === 403 || r.status === 400 || r.status === 404) break;
    const retryAfter = Number(r.headers?.get?.('retry-after'));       // seconds, when the server says how long to wait
    await sleep(retryAfter > 0 ? Math.min(retryAfter, 30) * 1000 : (r.status === 429 ? 2500 : 800) * (attempt + 1));
  }
  let detail = '';
  try { detail = (await last.json())?.error?.message || ''; } catch { /* not JSON */ }
  throw new Error(`HTTP ${last.status} ${last.statusText || ''} ${detail}`.trim());
}

// ------------------------------------------------------------------ sources
async function suggest(q, o) {
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=${o.lang}&gl=${o.region}&q=${encodeURIComponent(q)}`;
  const j = await getJSON(url, { ttlDays: 3, fresh: o.fresh });
  return Array.isArray(j?.[1]) ? j[1] : [];
}

async function wikipedia(q, article, o) {
  let title = article || (await getJSON(`https://${o.lang}.wikipedia.org/w/api.php?action=opensearch&limit=1&format=json&search=${encodeURIComponent(q)}`, { ttlDays: 30, fresh: o.fresh }))?.[1]?.[0];
  if (!title) return null;
  // Pageviews are counted per exact title and do not follow redirects, so resolve the canonical article first.
  const rq = await getJSON(`https://${o.lang}.wikipedia.org/w/api.php?action=query&redirects=1&format=json&titles=${encodeURIComponent(title)}`, { ttlDays: 30, fresh: o.fresh }).catch(() => null);
  const page = Object.values(rq?.query?.pages || {})[0];
  if (page && page.missing === undefined && page.title) title = page.title;
  else if (page && page.missing !== undefined) {                       // named article does not exist: fall back to search
    title = (await getJSON(`https://${o.lang}.wikipedia.org/w/api.php?action=opensearch&limit=1&format=json&search=${encodeURIComponent(article || q)}`, { ttlDays: 30, fresh: o.fresh }))?.[1]?.[0];
    if (!title) return null;
  }
  // Last 12 complete months: end on the last day of the previous month (a partial month would fake a downtrend).
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
  const art = encodeURIComponent(title.replace(/ /g, '_'));
  {
    const j = await getJSON(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${o.lang}.wikipedia/all-access/user/${art}/monthly/${ymd(start)}/${ymd(end)}`, { ttlDays: 14, fresh: o.fresh });
    const v = (j.items || []).map((i) => i.views);
    if (!v.length) return { title, monthly: 0, trend: 0 };
    const recent = v.slice(-3), prior = v.slice(-6, -3);
    const avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
    return { title, monthly: Math.round(avg(v)), trend: prior.length ? avg(recent) / Math.max(1, avg(prior)) - 1 : 0, url: `https://${o.lang}.wikipedia.org/wiki/${art}` };
  }
}

async function hackerNews(q, o) {
  const since = Math.floor((Date.now() - 365 * DAY) / 1000);
  const base = `https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=0&query=${encodeURIComponent(q)}`;
  const [all, recent] = await Promise.all([
    getJSON(base, { ttlDays: 7, fresh: o.fresh }),
    getJSON(`${base}&numericFilters=created_at_i>${since}`, { ttlDays: 7, fresh: o.fresh }),
  ]);
  return { stories: all.nbHits || 0, lastYear: recent.nbHits || 0 };
}

const isoDur = (s) => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || '') || []; return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); };

async function youtube(q, o) {
  const key = process.env.YOUTUBE_API_KEY;
  const api = 'https://www.googleapis.com/youtube/v3';
  const before = stats.requests;
  const s = await getJSON(`${api}/search?part=snippet&type=video&maxResults=25&q=${encodeURIComponent(q)}&relevanceLanguage=${o.lang}&regionCode=${o.region}&key=${key}`, { ttlDays: 7, fresh: o.fresh });
  if (stats.requests > before) stats.ytSearch++;                       // count only searches that used quota (not cache hits)
  const ids = (s.items || []).map((i) => i.id.videoId).filter(Boolean);
  if (!ids.length) return { results: [] };
  const v = await getJSON(`${api}/videos?part=snippet,statistics,contentDetails&id=${ids.join(',')}&key=${key}`, { ttlDays: 7, fresh: o.fresh });
  const chIds = [...new Set((v.items || []).map((i) => i.snippet.channelId))];
  const c = await getJSON(`${api}/channels?part=statistics,snippet&id=${chIds.join(',')}&key=${key}`, { ttlDays: 14, fresh: o.fresh });
  stats.ytUnits += 2;
  const subs = Object.fromEntries((c.items || []).map((i) => [i.id, i.statistics.hiddenSubscriberCount ? null : +i.statistics.subscriberCount]));
  const results = (v.items || []).map((i) => {
    const ageDays = Math.max(1, (Date.now() - Date.parse(i.snippet.publishedAt)) / DAY);
    const views = +i.statistics.viewCount || 0;
    const sub = subs[i.snippet.channelId];
    return {
      title: i.snippet.title, channel: i.snippet.channelTitle, url: `https://www.youtube.com/watch?v=${i.id}`,
      views, ageDays: Math.round(ageDays), perDay: views / ageDays, subs: sub, secs: isoDur(i.contentDetails.duration),
      ratio: sub ? views / Math.max(sub, 1) : null,
    };
  });
  return { results };
}

// ------------------------------------------------------------------ scoring
// Transparent weights: demand 40, supply gap 30, outliers 15, barrier 15. Shown in every report.
function score(t) {
  const parts = {};
  const d = [];
  if (t.yt) {
    const top = t.yt.results.slice(0, 10).map((r) => r.views);
    t.ytMedian = median(top);
    d.push([0.5, clamp(Math.log10(t.ytMedian + 1) / 6)]);              // 1M median views of the top 10 → 1
  }
  if (t.wiki) d.push([0.3, clamp(Math.log10(t.wiki.monthly + 1) / 5.5)]); // ~300k views a month → 1
  d.push([0.2, clamp(t.suggestions.length / 10)]);                      // YouTube shows up to 10 completions
  const wsum = d.reduce((s, [w]) => s + w, 0);
  parts.demand = d.reduce((s, [w, v]) => s + w * v, 0) / wsum;

  if (t.yt) {
    const long = t.yt.results.filter((r) => r.secs >= 180);
    t.strong = long.filter((r) => r.ageDays <= 730 && r.views >= 50e3).length;      // good, recent long-form competitors
    t.giants = t.yt.results.filter((r) => (r.subs || 0) >= 1e6).length;             // channels with 1M+ subscribers
    t.outliers = t.yt.results.filter((r) => r.secs >= 180 && r.subs != null && r.subs <= 100e3 && r.views >= 10e3 && r.ratio >= 3);
    t.stale = long.length ? median(long.map((r) => r.ageDays)) : null;
    parts.gap = 1 - clamp((t.strong + 0.5 * t.giants) / 12);
    parts.outliers = clamp(t.outliers.length / 4);
  }
  parts.barrier = t.barrier ? clamp((t.barrier - 1) / 4) : 0.5;
  const w = t.yt ? { demand: 40, gap: 30, outliers: 15, barrier: 15 } : { demand: 70, barrier: 30 };
  t.parts = parts;
  t.score = Math.round(Object.entries(w).reduce((s, [k, wt]) => s + wt * (parts[k] ?? 0), 0));
  return t;
}

// ------------------------------------------------------------------ input
async function loadCandidates(name) {
  const dir = path.join(RESEARCH, name);
  for (const f of ['topics.js', 'topics.mjs', 'topics.json', 'topics.txt']) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) continue;
    let cfg;
    if (f.endsWith('.txt')) cfg = { candidates: fs.readFileSync(p, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((q) => ({ q })) };
    else if (f.endsWith('.json')) cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
    else cfg = (await import(pathToFileURL(p).href + '?t=' + Date.now())).default;
    const list = (cfg.candidates || []).map((c) => (typeof c === 'string' ? { q: c } : c)).filter((c) => c.q);
    if (!list.length) throw new UserError(`research/${name}/${f} has no candidates`);
    return { cfg, list, dir, file: f };
  }
  throw new UserError(`No research/${name}/topics.js. Copy templates/research/topics.js there (or run \`topics expand "<seed>" --name ${name}\` first).`);
}

// ------------------------------------------------------------------ commands
export async function expand(seed, flags = {}) {
  if (!seed) throw new UserError('Usage: topics expand "<seed phrase>" [--name folder] [--deep]');
  const o = opts(flags);
  const name = flags.name || slugify(seed);
  const dir = ensureDir(path.join(RESEARCH, name));
  const prefixes = ['', 'how ', 'why ', 'what is ', 'what if '];
  const queries = prefixes.map((p) => p + seed);
  if (flags.deep) for (const ch of 'abcdefghijklmnopqrstuvwxyz') queries.push(`${seed} ${ch}`);
  step(`YouTube suggestions for "${seed}" (${queries.length} lookups)`);
  const seen = new Map();
  for (const q of queries) {
    const list = await suggest(q, o).catch(() => []);
    list.forEach((s, i) => { const e = seen.get(s) || { s, hits: 0, best: 99 }; e.hits++; e.best = Math.min(e.best, i); seen.set(s, e); });
  }
  const rows = [...seen.values()].sort((a, b) => b.hits - a.hits || a.best - b.best);
  const out = path.join(dir, 'suggestions.txt');
  fs.writeFileSync(out, `# YouTube search suggestions around "${seed}" (${o.lang}-${o.region}). hits = how many lookups returned it.\n` + rows.map((r) => `${r.s}\t# hits ${r.hits}`).join('\n') + '\n');
  rows.slice(0, 25).forEach((r) => log(`  ${paint('dim', String(r.hits).padStart(2))}  ${r.s}`));
  ok(`${rows.length} suggestions → ${path.relative(process.cwd(), out)}`);
  log(paint('dim', `  Next: write research/${name}/topics.js (see templates/research/topics.js), then \`topics score ${name}\``));
  return rows;
}

function opts(flags) {
  return { lang: flags.lang || 'en', region: (flags.region || 'US').toUpperCase(), fresh: !!flags.fresh };
}

export async function scoreTopics(name, flags = {}) {
  if (!name) throw new UserError('Usage: topics score <name>   (reads research/<name>/topics.js)');
  const { cfg, list, dir, file } = await loadCandidates(name);
  const o = opts({ ...cfg, ...flags });
  // Tolerate stray characters around the key (quotes, a pasted "key=" prefix): use the AIza… token when one is present.
  const m = /AIza[0-9A-Za-z_-]{35}/.exec(process.env.YOUTUBE_API_KEY || '');
  if (m) process.env.YOUTUBE_API_KEY = m[0];
  const useYT = !!process.env.YOUTUBE_API_KEY && flags.youtube !== false;
  const limit = Number(flags.limit) || list.length;
  if (!useYT) warn('YOUTUBE_API_KEY not set — scoring demand only (no competition data). See docs/research.md to add a free key.');
  step(`Scoring ${Math.min(limit, list.length)} candidates from research/${name}/${file}${useYT ? ' (YouTube search: 1 of your 100 daily searches each, cached 7 days)' : ''}`);

  const out = [];
  for (const c of list.slice(0, limit)) {
    const t = { q: c.q, why: c.why || '', barrier: c.barrier ?? null, format: c.format || '', errors: [] };
    try { t.suggestions = await suggest(c.q, o); } catch (e) { t.suggestions = []; t.errors.push('suggest: ' + e.message); }
    try { t.wiki = c.wiki === false ? null : await wikipedia(c.q, c.wiki, o); } catch (e) { t.errors.push('wikipedia: ' + e.message); }
    try { t.hn = await hackerNews(c.q, o); } catch (e) { t.errors.push('hn: ' + e.message); }
    if (useYT && process.env.YOUTUBE_API_KEY) {
      try { t.yt = await youtube(c.q, o); } catch (e) {
        t.errors.push('youtube: ' + e.message);
        if (/quota/i.test(e.message)) { warn('YouTube quota exhausted — remaining topics are scored on demand only.'); process.env.YOUTUBE_API_KEY = ''; }
        if (/key not valid|API key|has not been used|disabled/i.test(e.message)) { warn('YouTube API key rejected — remaining topics are scored on demand only. Check the key and that "YouTube Data API v3" is enabled.'); process.env.YOUTUBE_API_KEY = ''; }
      }
    }
    score(t);
    out.push(t);
    log(`  ${paint('bold', String(t.score).padStart(3))}  ${c.q}${t.errors.length ? paint('yellow', '  (' + t.errors.join('; ') + ')') : ''}`);
  }
  out.sort((a, b) => b.score - a.score);

  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ generated: new Date().toISOString(), lang: o.lang, region: o.region, youtube: useYT, topics: out }, null, 2));
  fs.writeFileSync(path.join(dir, 'report.md'), reportMd(name, out, o, useYT, cfg));
  ok(`report → research/${name}/report.md  (${stats.requests} requests, ${stats.cached} from cache${useYT ? `, ${stats.ytSearch} YouTube searches` : ''})`);
  return out;
}

function reportMd(name, list, o, useYT, cfg) {
  const L = [];
  L.push(`# Topic report: ${cfg.title || name}`, '');
  L.push(`Generated ${new Date().toISOString().slice(0, 10)} · ${o.lang}-${o.region} · ${list.length} candidates · ${useYT ? 'with YouTube competition data' : '**demand only — no YouTube API key, so competition is not measured**'}`, '');
  if (cfg.audience) L.push(`Audience: ${cfg.audience}`, '');
  L.push(useYT
    ? 'Score (0-100) = 40 × demand + 30 × supply gap + 15 × small-channel outliers + 15 × barrier to entry.'
    : 'Score (0-100) = 70 × demand + 30 × barrier to entry. Competition is unknown until a YouTube API key is set.', '');
  L.push('These are proxies: YouTube does not publish search volume. Use the ranking to choose what to research next, not to predict views.', '');
  const head = useYT
    ? '| # | Score | Topic | Demand | Gap | Outliers | Barrier | Top-10 median views | Strong recent rivals | 1M+ channels | Wikipedia / month | Suggestions |'
    : '| # | Score | Topic | Demand | Barrier | Wikipedia / month | Trend | Suggestions | HN stories (12 mo) |';
  L.push(head, head.replace(/[^|]+/g, '---'));
  list.forEach((t, i) => {
    const p = t.parts; const pc = (v) => v == null ? '–' : Math.round(v * 100);
    L.push(useYT
      ? `| ${i + 1} | **${t.score}** | ${t.q} | ${pc(p.demand)} | ${pc(p.gap)} | ${t.outliers ? t.outliers.length : '–'} | ${t.barrier ?? '?'} | ${fmtN(t.ytMedian)} | ${t.strong ?? '–'} | ${t.giants ?? '–'} | ${fmtN(t.wiki?.monthly)} | ${t.suggestions.length} |`
      : `| ${i + 1} | **${t.score}** | ${t.q} | ${pc(p.demand)} | ${t.barrier ?? '?'} | ${fmtN(t.wiki?.monthly)} | ${t.wiki ? (t.wiki.trend >= 0 ? '+' : '') + Math.round(t.wiki.trend * 100) + '%' : '–'} | ${t.suggestions.length} | ${t.hn?.lastYear ?? '–'} |`);
  });
  L.push('', '## Evidence per topic', '');
  for (const t of list) {
    L.push(`### ${t.q}  (score ${t.score})`, '');
    if (t.why) L.push(`Angle: ${t.why}`, '');
    if (t.format) L.push(`Format: ${t.format}`, '');
    if (t.barrier) L.push(`Barrier ${t.barrier}/5 (agent's judgement).`, '');
    if (t.wiki) L.push(`- Wikipedia: [${t.wiki.title}](${t.wiki.url || ''}) — ${fmtN(t.wiki.monthly)} views/month, last 3 months ${t.wiki.trend >= 0 ? '+' : ''}${Math.round(t.wiki.trend * 100)}% vs the 3 before`);
    if (t.hn) L.push(`- Hacker News: ${t.hn.stories} stories ever, ${t.hn.lastYear} in the last 12 months`);
    L.push(`- YouTube suggestions: ${t.suggestions.length ? t.suggestions.slice(0, 8).map((s) => `"${s}"`).join(', ') : 'none (few people type this exact phrase — try a shorter or plainer wording)'}`);
    if (t.yt) {
      L.push(`- Competition: ${t.strong} strong long-form videos from the last 2 years (50k+ views), ${t.giants} from channels with 1M+ subscribers; median age of long-form results ${t.stale ?? '–'} days`);
      const top = [...t.yt.results].sort((a, b) => b.views - a.views).slice(0, 3);
      top.forEach((r) => L.push(`  - ${fmtN(r.views)} views · ${r.channel} (${fmtN(r.subs)} subs) · ${Math.round(r.ageDays / 30)} mo · ${Math.round(r.secs / 60)} min — [${r.title.replace(/[[\]|]/g, '')}](${r.url})`));
      if (t.outliers.length) {
        L.push(`- Small-channel long-form outliers (3+ min, views ≥ 3× subscribers, channel ≤ 100k): demand the big channels are not meeting`);
        t.outliers.slice(0, 4).forEach((r) => L.push(`  - ${fmtN(r.views)} views on a ${fmtN(r.subs)}-subscriber channel (${r.ratio.toFixed(1)}×) — [${r.title.replace(/[[\]|]/g, '')}](${r.url})`));
      }
    }
    if (t.errors.length) L.push(`- Errors: ${t.errors.join('; ')}`);
    L.push('');
  }
  return L.join('\n');
}
