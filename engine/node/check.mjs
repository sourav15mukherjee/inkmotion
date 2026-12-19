// check = automated review. Catches what agents cannot see: clipped/overlapping/tiny text, dead air, script pacing, scene errors.
import { step, ok, warn, fail, log, paint, fmtTime } from './util.mjs';
import { buildTiming } from './build.mjs';
import { splitWords } from '../shared/timing.js';
import { startServer } from './server.mjs';
import { launchBrowser, openStage } from './browser.mjs';

export async function check(slug, flags = {}) {
  const { timing, script } = await buildTiming(slug, { quiet: true });
  const issues = [];
  const add = (level, scene, msg) => issues.push({ level, scene, msg });

  // ---- script-level
  const mins = timing.duration / 60;
  const vertical = script.size && script.size.h > script.size.w;
  if (vertical && !flags.any && (timing.duration < 15 || timing.duration > 60)) add('warn', '-', `total length ${fmtTime(timing.duration)} is outside the 15–60 s Shorts target`);
  if (!vertical && !flags.any && (timing.duration < 240 || timing.duration > 480)) add('warn', '-', `total length ${fmtTime(timing.duration)} is outside the 4–8 minute target`);
  for (const sc of timing.scenes) {
    if (sc.dur > 55) add('warn', sc.id, `scene runs ${sc.dur.toFixed(0)}s — split it; aim for 15–40s per scene`);
    for (const b of sc.beats) {
      const n = splitWords(b.text || '').length;
      if (b.dur > 11) add('warn', sc.id, `beat "${b.id}" is ${b.dur.toFixed(1)}s (${n} words) — split into shorter beats for tighter sync`);
    }
  }
  const words = timing.scenes.reduce((a, s) => a + s.beats.reduce((x, b) => x + splitWords(b.text || '').length, 0), 0);

  // ---- visual
  const server = await startServer();
  const browser = await launchBrowser();
  try {
    const st = await openStage(browser, server.url, slug, { mode: 'render', w: script.size.w, h: script.size.h });
    for (const e of st.info.errors || []) add('error', e.scene, `scene failed to build: ${e.message}`);
    const res = await st.page.evaluate((only) => window.__ink.inspect({ scene: only }), flags.scene || null);
    for (const r of res) add(r.level, r.scene, r.msg);
    for (const l of st.logs) if (l.type === 'error') add('error', '-', `console: ${l.text}`);
    await st.close();
  } finally {
    await browser.close(); await server.close();
  }

  // ---- report
  const filtered = flags.scene ? issues.filter((i) => i.scene === flags.scene || i.scene === '-') : issues;
  const errors = filtered.filter((i) => i.level === 'error'), warns = filtered.filter((i) => i.level === 'warn');
  step(`check "${slug}" — ${fmtTime(timing.duration)}, ${timing.scenes.length} scenes, ${words} words (${Math.round(words / mins)} wpm)${timing.estimated ? paint('yellow', '  [timing estimated]') : ''}`);
  const byScene = {};
  for (const i of filtered) (byScene[i.scene] ||= []).push(i);
  for (const [scene, list] of Object.entries(byScene)) {
    log(paint('bold', `\n  ${scene === '-' ? 'video' : scene}`));
    for (const i of list) log(`    ${i.level === 'error' ? paint('red', 'ERROR') : paint('yellow', 'warn ')}  ${i.msg}`);
  }
  log('');
  if (errors.length) fail(`${errors.length} error(s), ${warns.length} warning(s)`);
  else if (warns.length) warn(`0 errors, ${warns.length} warning(s) — review each; fix or consciously accept`);
  else ok('No issues found. Still look at the frames (`npm run frames`) — lint cannot judge beauty.');
  return { errors: errors.length, warnings: warns.length };
}
