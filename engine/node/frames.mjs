// frames = stills + contact sheets so an agent (or human) can LOOK at the video without rendering it.
import fs from 'node:fs';
import path from 'node:path';
import { buildDir, ensureDir, step, ok, warn, UserError, fmtTime } from './util.mjs';
import { buildTiming } from './build.mjs';
import { startServer } from './server.mjs';
import { launchBrowser, openStage } from './browser.mjs';

function sceneSamples(sc) {
  const out = [];
  for (const b of sc.beats) {
    if (b.dur >= 2.4) out.push({ t: sc.start + b.start + b.dur * 0.45, label: `${b.id} · mid` });
    out.push({ t: sc.start + Math.min(sc.dur - 0.04, b.end + 0.12), label: `${b.id} · end` });
  }
  return out;
}

export async function frames(slug, flags = {}) {
  const { timing, script } = await buildTiming(slug, { quiet: true });
  const { w, h } = script.size;
  const dir = ensureDir(path.join(buildDir(slug), 'frames'));
  const cols = Math.max(1, Math.min(4, Number(flags.cols) || 3));
  const server = await startServer();
  const browser = await launchBrowser();
  const written = [];
  try {
    const st = await openStage(browser, server.url, slug, { mode: 'render', w, h, captions: flags.captions != null ? !!flags.captions : null });
    for (const e of st.info.errors || []) warn(`scene "${e.scene}": ${e.message}`);
    const sceneAt = (t) => timing.scenes.find((s) => t >= s.start && t < s.end) || timing.scenes[timing.scenes.length - 1];

    // --at: full-resolution stills
    if (flags.at != null) {
      for (const raw of String(flags.at).split(',')) {
        const t = Number(raw);
        if (!Number.isFinite(t)) throw new UserError(`--at expects seconds, got "${raw}"`);
        const buf = await st.shot(Math.min(t, timing.duration - 0.001), { format: 'png' });
        const f = path.join(dir, `at-${t.toFixed(2).replace('.', '_')}s.png`);
        fs.writeFileSync(f, buf); written.push(f);
      }
    } else {
      // sheets
      let groups = [];
      if (flags.every) {
        const every = Number(flags.every);
        const from = Number(flags.from || 0), to = Number(flags.to || timing.duration);
        const samples = [];
        for (let t = from; t < to; t += every) samples.push({ t, label: sceneAt(t).id });
        groups.push({ name: `every-${every}s`, samples });
      } else {
        const ids = flags.scene ? String(flags.scene).split(',') : timing.scenes.map((s) => s.id);
        for (const id of ids) {
          const sc = timing.scenes.find((s) => s.id === id);
          if (!sc) throw new UserError(`No scene "${id}". Scenes: ${timing.scenes.map((s) => s.id).join(', ')}`);
          groups.push({ name: `${String(sc.index + 1).padStart(2, '0')}-${sc.id}`, samples: sceneSamples(sc), scene: sc });
        }
      }
      const perSheet = cols * (cols >= 3 ? 4 : 3);
      const sheetPage = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      for (const g of groups) {
        for (let p = 0; p * perSheet < g.samples.length; p++) {
          const part = g.samples.slice(p * perSheet, (p + 1) * perSheet);
          const tiles = [];
          for (const s of part) {
            const buf = await st.shot(Math.min(s.t, timing.duration - 0.001), { format: 'jpeg', quality: 88, clipScale: 1 / cols });
            const sc = sceneAt(s.t);
            tiles.push({ src: `data:image/jpeg;base64,${buf.toString('base64')}`, cap: `${fmtTime(s.t)} · ${sc.id} +${(s.t - sc.start).toFixed(1)}s · ${s.label}` });
          }
          const tw = Math.floor(1920 / cols);
          const html = `<body style="margin:0;background:#111;font:600 ${cols >= 3 ? 17 : 20}px system-ui,sans-serif;color:#eee">
            <div style="padding:10px 14px;background:#000;font-size:20px">${slug} — ${g.name}${g.scene ? ` · scene ${fmtTime(g.scene.start)}–${fmtTime(g.scene.end)}` : ''}${g.samples.length > perSheet ? ` · sheet ${p + 1}` : ''}</div>
            <div style="display:grid;grid-template-columns:repeat(${cols},${tw}px)">${tiles.map((t) => `<div><img src="${t.src}" style="display:block;width:${tw}px"><div style="padding:5px 10px 9px;background:#1b1b1f;border-right:1px solid #333">${t.cap}</div></div>`).join('')}</div></body>`;
          await sheetPage.setContent(html);
          await sheetPage.waitForFunction(() => [...document.images].every((i) => i.complete));
          const f = path.join(dir, `${g.name}${g.samples.length > perSheet ? `-${p + 1}` : ''}.jpg`);
          await sheetPage.screenshot({ path: f, fullPage: true, type: 'jpeg', quality: 86 });
          written.push(f);
        }
      }
    }
    for (const l of st.logs.filter((l) => l.type === 'error')) warn(`console: ${l.text}`);
  } finally {
    await browser.close(); await server.close();
  }
  if (timing.estimated) warn('Timing is estimated (no narration built yet).');
  ok(`${written.length} image(s):`);
  for (const f of written) console.log('  ' + path.relative(process.cwd(), f));
  return written;
}
