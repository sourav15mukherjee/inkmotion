// Thumbnails: render videos/<slug>/thumbnail.js (one still or several named variants) to 1280×720 JPGs, plus a review sheet
// that shows every variant the way viewers meet it: big, as a YouTube home-feed card (dark and light), and as a tiny
// phone search result. Look at the sheet — a thumbnail that doesn't read at 168 px wide doesn't work.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { videoDir, buildDir, outDir, ensureDir, loadScript, UserError, step, ok, warn, readJSON, fmtTime } from './util.mjs';
import { startServer } from './server.mjs';
import { launchBrowser, openStage } from './browser.mjs';

export function hasThumbnail(slug) { return fs.existsSync(path.join(videoDir(slug), 'thumbnail.js')); }

async function loadMeta(slug) {
  const p = path.join(videoDir(slug), 'meta.js');
  if (!fs.existsSync(p)) return {};
  try { return (await import(pathToFileURL(p).href + '?t=' + Date.now())).default || {}; } catch { return {}; }
}

export async function thumbs(slug, flags = {}) {
  if (!hasThumbnail(slug)) throw new UserError(`No videos/${slug}/thumbnail.js. Copy templates/video/thumbnail.js and design one (docs/thumbnails.md).`);
  const script = await loadScript(slug);
  const meta = await loadMeta(slug);
  const odir = outDir(slug);
  const tdir = ensureDir(path.join(buildDir(slug), 'thumbs'));
  const W = script.size.w, H = script.size.h;
  const server = await startServer();
  const browser = await launchBrowser();
  const made = [];
  try {
    const st = await openStage(browser, server.url, slug, { mode: 'render', w: W, h: H, thumb: true });
    let names = await st.page.evaluate(() => window.__ink.thumbs);
    if (flags.only) names = names.filter((n) => String(flags.only).split(',').includes(n));
    step(`Thumbnails: ${names.join(', ')}`);
    for (const name of names) {
      const { errors } = await st.page.evaluate((n) => window.__ink.renderThumb(n), name);
      for (const e of errors) warn(`${e.scene}: ${e.message}`);
      let q = 92, buf = await st.shot(null, { format: 'jpeg', quality: q, clipScale: 1280 / W });
      while (buf.length > 2 * 1024 * 1024 && q > 60) { q -= 8; buf = await st.shot(null, { format: 'jpeg', quality: q, clipScale: 1280 / W }); }
      const f = path.join(odir, `thumbnail-${name}.jpg`);
      fs.writeFileSync(f, buf);
      made.push({ name, file: f, b64: buf.toString('base64'), errors });
    }
    await st.close();

    // ---- review sheet
    const title = meta.title || script.title || slug;
    const channel = meta.channel || 'Your channel';
    const tj = readJSON(path.join(buildDir(slug), 'timing.json'), null);
    const durLabel = tj ? fmtTime(tj.duration).replace(/\.\d+$/, '') : '8:00';
    const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const card = (m, dark) => `
      <div class="feed ${dark ? 'dark' : 'light'}">
        <div class="thumbwrap"><img src="data:image/jpeg;base64,${m.b64}"><span class="dur">${durLabel}</span></div>
        <div class="meta"><div class="av"></div><div><div class="ttl">${esc(title)}</div><div class="ch">${esc(channel)} · 1.2K views · 2 days ago</div></div></div>
      </div>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 28px; background: #1b1b1f; font-family: Roboto, Arial, sans-serif; color: #eee; width: 1840px; }
      h1 { font-size: 26px; margin: 0 0 18px; font-weight: 600; } h2 { font-size: 22px; margin: 26px 0 12px; color: #ffb84d; }
      .row { display: flex; gap: 26px; align-items: flex-start; }
      .big { width: 760px; border-radius: 10px; display: block; }
      .feed { width: 360px; padding: 12px; border-radius: 12px; }
      .feed.dark { background: #0f0f0f; color: #f1f1f1; } .feed.light { background: #fff; color: #0f0f0f; }
      .thumbwrap { position: relative; } .thumbwrap img { width: 360px; height: 202px; border-radius: 10px; display: block; object-fit: cover; }
      .dur { position: absolute; right: 6px; bottom: 6px; background: rgba(0,0,0,.82); color: #fff; font-size: 12px; font-weight: 600; padding: 1px 4px; border-radius: 4px; }
      .meta { display: flex; gap: 10px; margin-top: 10px; } .av { width: 36px; height: 36px; border-radius: 50%; background: #888; flex: none; }
      .ttl { font-size: 15px; font-weight: 600; line-height: 1.35; max-height: 42px; overflow: hidden; } .ch { font-size: 13px; opacity: .65; margin-top: 4px; }
      .tiny { display: flex; flex-direction: column; gap: 14px; } .tiny img { width: 168px; height: 94px; border-radius: 6px; display: block; }
      .tiny .lbl { font-size: 13px; opacity: .6; }
    </style></head><body>
      <h1>${esc(slug)} — thumbnail review · ${made.length} variant(s) · title: “${esc(title)}”</h1>
      ${made.map((m) => `<h2>${esc(m.name)}</h2><div class="row">
        <img class="big" src="data:image/jpeg;base64,${m.b64}">
        ${card(m, true)}${card(m, false)}
        <div class="tiny"><img src="data:image/jpeg;base64,${m.b64}"><div class="lbl">phone search size (168 px)</div></div>
      </div>`).join('')}
    </body></html>`;
    const page = await browser.newPage({ viewport: { width: 1900, height: 800 } });
    await page.setContent(html, { waitUntil: 'load' });
    const sheet = path.join(tdir, 'review.jpg');
    await page.screenshot({ path: sheet, fullPage: true, type: 'jpeg', quality: 88 });
    await page.close();
    ok(`${made.map((m) => path.relative(process.cwd(), m.file)).join('\n  ')}\n  review sheet → ${path.relative(process.cwd(), sheet)}  (open it and look)`);
    return { made, sheet };
  } finally { await browser.close(); await server.close(); }
}
