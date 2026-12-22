// build = narration (TTS, cached) → exact timeline → audio mix (voice + generated music + SFX) → captions.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { videoDir, UserError, loadScript, buildDir, step, ok, warn, log, paint, fmtTime, srtTime, sha1, readJSON } from './util.mjs';
import { computeTiming, beatKey, captionChunks, splitWords } from '../shared/timing.js';
import { synth, SR } from './tts.mjs';
import { readWav, writeWav, mixInto, voicedRms, peak, gain, envelope, softLimit, db } from './wav.mjs';
import { generateMusic, generateSfx, SFX_NAMES } from './music.mjs';
import { startServer } from './server.mjs';
import { launchBrowser, openStage } from './browser.mjs';

/** Narration + timing only. Fast when cached. */
function syntaxCheck(slug, script) {
  for (const sc of script.scenes) {
    const f = path.join(videoDir(slug), 'scenes', `${sc.id}.js`);
    if (!fs.existsSync(f)) throw new UserError(`Missing scene file videos/${slug}/scenes/${sc.id}.js (scene "${sc.id}" is listed in script.js)`);
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    if (r.status !== 0) throw new UserError(`Syntax error in scene "${sc.id}":\n${(r.stderr || '').split(/\r?\n/).slice(0, 6).join('\n')}`);
  }
}

export async function buildTiming(slug, { quiet = false } = {}) {
  const script = await loadScript(slug);
  syntaxCheck(slug, script);
  const bdir = buildDir(slug);
  const cacheDir = path.join(bdir, 'tts');
  const durs = {}, files = {}, segs = {};
  const beats = script.scenes.flatMap((sc) => sc.beats.filter((b) => b.say).map((b) => ({ sc, b })));
  let made = 0;
  const used = new Set();
  if (!quiet) step(`Narration: ${beats.length} beats · ${script.voice.provider}/${script.voice.voice || 'default'}`);
  for (let i = 0; i < beats.length; i++) {
    const { sc, b } = beats[i];
    const r = await synth(b.say, script.voice, script.lexicon, cacheDir, { sentencePause: script.pacing.sentence, phrasePause: script.pacing.phrase || 0, vary: !!script.pacing.vary, marks: b.marks || [] });
    const key = beatKey(sc.id, b.id);
    durs[key] = r.dur; files[key] = r.file; used.add(path.basename(r.file));
    if (r.segments) { segs[key] = r.segments; used.add(path.basename(r.file).replace(/\.wav$/, '.json')); for (const p of r.parts || []) used.add(p); }
    if (!r.cached) { made++; if (!quiet && process.stdout.isTTY) process.stdout.write(`\r  voiced ${i + 1}/${beats.length}   `); }
  }
  if (made && !quiet && process.stdout.isTTY) process.stdout.write('\r');
  if (fs.existsSync(cacheDir)) for (const f of fs.readdirSync(cacheDir)) if (!used.has(f)) fs.rmSync(path.join(cacheDir, f), { force: true });
  const aligned = readJSON(path.join(bdir, 'words.json'), {});
  const words = aligned.hash === undefined ? {} : (aligned.words || {});
  const timing = computeTiming(script, durs, words, segs);
  fs.writeFileSync(path.join(bdir, 'timing.json'), JSON.stringify(timing, null, 1));
  if (!quiet) ok(`Timeline: ${fmtTime(timing.duration)} (${timing.scenes.length} scenes, ${made} new narration clips, ${beats.length - made} cached)`);
  return { script, timing, files, bdir };
}

function writeCaptions(timing, bdir) {
  const chunks = captionChunks(timing);
  fs.writeFileSync(path.join(bdir, 'captions.srt'), chunks.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n'));
  fs.writeFileSync(path.join(bdir, 'captions.vtt'), 'WEBVTT\n\n' + chunks.map((c) => `${srtTime(c.start, '.')} --> ${srtTime(c.end, '.')}\n${c.text}\n`).join('\n'));
}

/** Full build. `env` may carry a running { server, browser } to reuse. */
export async function build(slug, { env = null, quiet = false } = {}) {
  const { script, timing, files, bdir } = await buildTiming(slug, { quiet });
  writeCaptions(timing, bdir);

  // --- sound cues declared by scenes (kit.sfx) + automatic transition whooshes
  let cues = [];
  let sceneErrors = [];
  if (script.sfx.enabled) {
    const own = !env;
    const server = env?.server || (await startServer());
    const browser = env?.browser || (await launchBrowser());
    try {
      const st = await openStage(browser, server.url, slug, { mode: 'render', w: script.size.w, h: script.size.h });
      cues = st.info.sfx || [];
      sceneErrors = st.info.errors || [];
      await st.close();
    } finally {
      if (own) { await browser.close(); await server.close(); }
    }
  }

  const mixKey = sha1(JSON.stringify([timing.hash, timing.duration, script.music, script.sfx, cues, 3]));
  const audioFile = path.join(bdir, 'audio.wav');
  const meta = readJSON(path.join(bdir, 'audio.json'), {});
  if (meta.key === mixKey && fs.existsSync(audioFile)) {
    if (!quiet) ok('Audio mix up to date');
  } else {
    if (!quiet) step('Mixing audio (voice + generated music + sfx)');
    const N = Math.ceil(timing.duration * SR);
    const voice = new Float32Array(N);
    for (const sc of timing.scenes) for (const b of sc.beats) {
      const f = files[beatKey(sc.id, b.id)];
      if (!f) continue;
      mixInto(voice, readWav(f).channels[0], Math.round(b.abs * SR));
    }
    const vr = voicedRms(voice, SR);
    if (vr > 0) gain(voice, Math.min(db(-19) / vr, 0.92 / (peak(voice) || 1)));
    const L = Float32Array.from(voice), R = Float32Array.from(voice);

    if (script.music.enabled) {
      const [mL, mR] = generateMusic(timing.duration, SR, { preset: script.music.preset, seed: script.music.seed || 7 });
      const env2 = envelope(voice, SR, { attack: 0.06, release: 0.55 });
      const g = db(-3) * (script.music.gain ?? 1);
      for (let i = 0; i < N; i++) {
        const duck = 1 - 0.5 * Math.min(1, env2[i] / 0.04);
        L[i] += mL[i] * g * duck; R[i] += mR[i] * g * duck;
      }
    }
    let nSfx = 0;
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (!SFX_NAMES.includes(c.name)) { warn(`unknown sfx "${c.name}" (have: ${SFX_NAMES.join(', ')})`); continue; }
      const s = generateSfx(c.name, SR, c.opts || {}, 100 + i);
      const g = db(-13) * (c.gain ?? 1) * (script.sfx.gain ?? 1);
      const at = Math.round(c.t * SR);
      mixInto(L, s[0], at, g); mixInto(R, s[1], at, g);
      nSfx++;
    }
    softLimit(L); softLimit(R);
    writeWav(audioFile, [L, R], SR);
    fs.writeFileSync(path.join(bdir, 'audio.json'), JSON.stringify({ key: mixKey, sfx: nSfx, music: script.music }));
    if (!quiet) ok(`Audio: voice + ${script.music.enabled ? `music (${script.music.preset})` : 'no music'} + ${nSfx} sfx → build/audio.wav`);
  }
  if (!quiet) summary(script, timing);
  for (const e of sceneErrors) warn(`scene "${e.scene}": ${e.message}`);
  return { script, timing, bdir, audioFile, sceneErrors };
}

export function summary(script, timing) {
  let total = 0;
  log(paint('dim', '\n  #  scene                 start     dur   words  chapter'));
  timing.scenes.forEach((sc, i) => {
    const words = sc.beats.reduce((a, b) => a + splitWords(b.text || '').length, 0);
    total += words;
    log(`  ${String(i + 1).padStart(2)} ${sc.id.padEnd(20)} ${fmtTime(sc.start).padStart(7)} ${sc.dur.toFixed(1).padStart(6)}s ${String(words).padStart(6)}  ${paint('dim', sc.chapter || '')}`);
  });
  const mins = timing.duration / 60;
  log(paint('bold', `\n  Total ${fmtTime(timing.duration)} · ${total} words · ${Math.round(total / mins)} wpm overall\n`));
}
