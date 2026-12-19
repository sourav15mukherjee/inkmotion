#!/usr/bin/env node
// inkmotion CLI — `node engine/cli.mjs <command> [video] [--flags]`  (or `npm run <command> -- [video] [--flags]`)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, resolveSlug, listVideos, ROOT, VIDEOS, log, ok, warn, fail, step, paint, UserError, copyDir, ffmpegPath, ensureDir } from './node/util.mjs';

const HELP = `
${paint('bold', 'inkmotion')} — narrated, animated videos from code

  ${paint('cyan', 'doctor')}                     verify Node, browser, ffmpeg, voice
  ${paint('cyan', 'new')} <slug>                 scaffold videos/<slug> from the template (--short: a vertical Short)
  ${paint('cyan', 'build')} [video]              narration → timeline → audio mix → captions
  ${paint('cyan', 'frames')} [video]             contact sheets, one per scene → build/frames/*.jpg
      --scene a,b              only these scenes        --cols 2      bigger tiles
      --at 12.5,40             full-res PNG stills at absolute seconds
      --every 5                one tile every N seconds
  ${paint('cyan', 'check')} [video]              lint: clipped / overlapping / tiny text, dead air, pacing, errors
      --scene id               only this scene
  ${paint('cyan', 'dev')} [video]                live preview player with audio  (--port 4173)
  ${paint('cyan', 'render')} [video]             final MP4 → videos/<video>/out/
      --draft                  fast half-res preview    --scene a,b   only these scenes
      --from 30 --to 60        time range (seconds)     --fps 60      --scale 2 (4K)
      --captions               burn captions in         --workers 4
  ${paint('cyan', 'meta')} [video]               publishing kit from meta.js → out/youtube.txt, metadata.json, thumbnail.jpg, .srt
      --thumb 24.5             thumbnail from this second   --no-thumbnail
  ${paint('cyan', 'thumb')} [video]              render thumbnail.js variants → out/thumbnail-*.jpg + build/thumbs/review.jpg
      --only a,b               just these variants
  ${paint('cyan', 'topics expand')} "<seed>"      YouTube search suggestions around a seed → research/<name>/suggestions.txt
      --deep                   also seed + a..z             --name folder
  ${paint('cyan', 'topics score')} <name>        rank research/<name>/topics.js by demand, competition, barrier → report.md
      --limit 10               first N only   --fresh   ignore cache   --no-youtube   skip competition lookups
  ${paint('cyan', 'pack')}                       zip the kit for sharing (no node_modules / build output)

Start with AGENTS.md. Choosing a topic: docs/research.md. Typical loop:  build → frames → (look, fix) → check → render → thumb (look) → meta
`;

async function doctor() {
  let bad = 0;
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 18) ok(`Node ${process.versions.node}`); else { fail(`Node ${process.versions.node} — need 18+`); bad++; }
  try { ok(`ffmpeg: ${await ffmpegPath()}`); } catch (e) { fail(e.message); bad++; }
  try {
    const { launchBrowser } = await import('./node/browser.mjs');
    const b = await launchBrowser();
    ok(`browser: ${b.browserType().name()} ${b.version()}`);
    await b.close();
  } catch (e) { fail(e.message); bad++; }
  for (const dep of ['gsap', 'roughjs', 'lucide-static', '@fontsource-variable/inter']) {
    if (fs.existsSync(path.join(ROOT, 'node_modules', dep))) ok(`dep: ${dep}`); else { fail(`missing dependency ${dep} — run \`npm install\``); bad++; }
  }
  if (fs.existsSync(path.join(ROOT, 'node_modules', 'kokoro-js'))) ok('voice: kokoro-js (local, free; model downloads once on first build, ~330 MB)');
  else { fail('missing kokoro-js — run `npm install`'); bad++; }
  if (process.env.ELEVENLABS_API_KEY) ok('voice: ELEVENLABS_API_KEY set (premium narration available)');
  if (process.env.OPENAI_API_KEY) ok('voice: OPENAI_API_KEY set');
  log(`videos: ${listVideos().join(', ') || '(none yet)'}`);
  if (bad) { fail(`${bad} problem(s)`); process.exitCode = 1; } else ok('Ready.');
}

function newVideo(slug, flags = {}) {
  if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new UserError('Usage: new <slug>   (lowercase letters, digits, dashes)');
  const dst = path.join(VIDEOS, slug);
  if (fs.existsSync(dst)) throw new UserError(`videos/${slug} already exists`);
  copyDir(path.join(ROOT, 'templates', flags.short ? 'short' : 'video'), dst);
  ok(`Created videos/${slug}. Edit script.js first, then scenes/*.js. Read AGENTS.md for the workflow.`);
}

async function dev(slug, flags) {
  const { build } = await import('./node/build.mjs');
  const { startServer } = await import('./node/server.mjs');
  try { await build(slug, {}); } catch (e) { warn(`build failed (${e.message}) — preview will use estimated timing and no audio`); }
  const server = await startServer(Number(flags.port) || 4173).catch(() => startServer(0));
  ok(`Preview: ${paint('bold', `${server.url}/engine/runtime/stage.html?video=${slug}`)}`);
  log('  space play/pause · ←/→ 1s (shift 5s) · , . frame step · re-run `build` after changing narration, then refresh');
  await new Promise(() => {});
}

function pack() {
  const dist = ensureDir(path.join(ROOT, 'dist'));
  const stage = path.join(dist, 'inkmotion');
  fs.rmSync(stage, { recursive: true, force: true });
  const skip = new Set(['node_modules', 'dist', '.cache', '.git', 'build', 'out']);
  copyDir(ROOT, stage, (p, e) => !skip.has(e.name));
  const zip = path.join(dist, 'inkmotion-kit.zip');
  fs.rmSync(zip, { force: true });
  const tries = process.platform === 'win32'
    ? [[path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, 'inkmotion']], ['powershell', ['-NoProfile', '-Command', `Compress-Archive -Path inkmotion -DestinationPath '${zip}'`]]]
    : [['zip', ['-qr', zip, 'inkmotion']], ['tar', ['-czf', zip.replace(/\.zip$/, '.tar.gz'), 'inkmotion']]];
  for (const [cmd, args] of tries) {
    const r = spawnSync(cmd, args, { cwd: dist, stdio: 'ignore' });
    const out = args.find((a) => typeof a === 'string' && /\.(zip|tar\.gz)$/.test(a)) || zip;
    if (r.status === 0 && fs.existsSync(out)) {
      fs.rmSync(stage, { recursive: true, force: true });
      ok(`${path.relative(process.cwd(), out)}  (${(fs.statSync(out).size / 1024).toFixed(0)} KB) — recipient runs: unzip → npm install → npm run doctor`);
      return;
    }
  }
  warn(`Could not create an archive automatically; share the folder ${path.relative(process.cwd(), stage)} instead.`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, flags } = parseArgs(rest);
  switch (cmd) {
    case 'doctor': return doctor();
    case 'new': return newVideo(pos[0], flags);
    case 'pack': return pack();
    case 'build': { const { build } = await import('./node/build.mjs'); await build(resolveSlug(pos[0]), {}); return; }
    case 'frames': { const { frames } = await import('./node/frames.mjs'); await frames(resolveSlug(pos[0]), flags); return; }
    case 'check': { const { check } = await import('./node/check.mjs'); const r = await check(resolveSlug(pos[0]), flags); if (r.errors) process.exitCode = 1; return; }
    case 'render': { const { render } = await import('./node/render.mjs'); await render(resolveSlug(pos[0]), flags); return; }
    case 'meta': { const { meta } = await import('./node/meta.mjs'); const r = await meta(resolveSlug(pos[0]), flags); if (r.errors) process.exitCode = 1; return; }
    case 'thumb': { const { thumbs } = await import('./node/thumbs.mjs'); await thumbs(resolveSlug(pos[0]), flags); return; }
    case 'topics': {
      const t = await import('./node/topics.mjs');
      if (pos[0] === 'expand') { await t.expand(pos.slice(1).join(' '), flags); return; }
      if (pos[0] === 'score') { await t.scoreTopics(pos[1], flags); return; }
      throw new UserError('Usage: topics expand "<seed>"  |  topics score <name>');
    }
    case 'dev': return dev(resolveSlug(pos[0]), flags);
    default: log(HELP); if (cmd && cmd !== 'help' && cmd !== '--help') process.exitCode = 1;
  }
}

main().then(() => { if (!['dev'].includes(process.argv[2])) setTimeout(() => process.exit(process.exitCode || 0), 50); }).catch((e) => {
  if (e instanceof UserError) fail(e.message); else { fail(e.message || String(e)); if (process.env.INK_DEBUG) console.error(e); else log(paint('dim', '  (set INK_DEBUG=1 for a stack trace)')); }
  process.exit(1);
});
