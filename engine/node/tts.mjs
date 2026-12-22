// Narration. One function: text → 48 kHz mono WAV, cached by content hash.
// Providers: kokoro (local, free, default) · elevenlabs · openai · command (any CLI TTS).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { ffmpeg, sha1, ensureDir, UserError } from './util.mjs';
import { readWav, writeWav, trimSilence } from './wav.mjs';
import { estimateWords, splitWords } from '../shared/timing.js';

export const SR = 48000;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What the voice actually reads: lexicon swaps + light cleanup. On-screen/caption text is untouched. */
export function spokenText(text, lexicon = {}) {
  let t = text;
  for (const k of Object.keys(lexicon).sort((a, b) => b.length - a.length)) {
    t = t.replace(new RegExp(`(?<![A-Za-z0-9])${escapeRe(k)}(?![A-Za-z0-9])`, 'g'), lexicon[k]);
  }
  return t.replace(/\s*[—–]\s*/g, ', ').replace(/[*_`]/g, '').replace(/\s&\s/g, ' and ').replace(/\s+/g, ' ').trim();
}

export function cacheKey(text, voice) {
  const { provider, voice: v, speed, dtype, model, instructions, command } = voice;
  return sha1(JSON.stringify([provider, v, speed, dtype, model, instructions, command, text])).slice(0, 16);
}

function splitLong(text, max = 380) {
  if (text.length <= max) return [text];
  const sentences = text.match(/[^.!?]+[.!?]+["')]?\s*|[^.!?]+$/g) || [text];
  const out = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && (cur + s).length > max) { out.push(cur.trim()); cur = ''; }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// ---------- providers ----------
let _kokoro;
async function kokoro(text, voice, tmp) {
  if (!_kokoro) {
    let KokoroTTS;
    try { ({ KokoroTTS } = await import('kokoro-js')); } catch { throw new UserError('kokoro-js is not installed. Run `npm install`.'); }
    _kokoro = KokoroTTS.from_pretrained(voice.model || 'onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: voice.dtype || 'fp32', device: 'cpu' });
  }
  const tts = await _kokoro;
  const parts = [];
  let sr = 24000;
  for (const chunk of splitLong(text)) {
    const audio = await tts.generate(chunk, { voice: voice.voice || 'af_heart', speed: voice.speed || 1 });
    sr = audio.sampling_rate;
    parts.push(trimSilence(Float32Array.from(audio.audio), sr));
  }
  const gapN = Math.floor(sr * 0.22);
  const total = parts.reduce((a, p) => a + p.length, 0) + gapN * (parts.length - 1);
  const out = new Float32Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length + gapN; }
  writeWav(tmp, [out], sr);
  return tmp;
}

async function elevenlabs(text, voice, tmp) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new UserError('voice.provider is "elevenlabs" but ELEVENLABS_API_KEY is not set.');
  if (!voice.voice) throw new UserError('elevenlabs needs voice.voice = "<voice id>"');
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice.voice}?output_format=mp3_44100_192`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: voice.model || 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, speed: voice.speed || 1, ...(voice.settings || {}) } }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const f = tmp.replace(/\.wav$/, '.mp3');
  fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  return f;
}

async function openai(text, voice, tmp) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new UserError('voice.provider is "openai" but OPENAI_API_KEY is not set.');
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: voice.model || 'gpt-4o-mini-tts', voice: voice.voice || 'alloy', input: text, response_format: 'wav', speed: voice.speed || 1, ...(voice.instructions ? { instructions: voice.instructions } : {}) }),
  });
  if (!res.ok) throw new Error(`OpenAI TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  return tmp;
}

// voice.command is a shell template. Placeholders: {textfile} {text} {out} {voice} {speed}
// e.g. "edge-tts --voice {voice} --file {textfile} --write-media {out}"  (out is .mp3)
async function command(text, voice, tmp) {
  if (!voice.command) throw new UserError('voice.provider is "command" but voice.command is missing.');
  const ext = voice.ext || 'mp3';
  const out = tmp.replace(/\.wav$/, `.cmd.${ext}`);
  const textfile = tmp.replace(/\.wav$/, '.txt');
  fs.writeFileSync(textfile, text, 'utf8');
  const cmd = voice.command
    .replaceAll('{textfile}', `"${textfile}"`).replaceAll('{out}', `"${out}"`)
    .replaceAll('{voice}', voice.voice || '').replaceAll('{speed}', String(voice.speed || 1))
    .replaceAll('{text}', JSON.stringify(text));
  await new Promise((resolve, reject) => {
    const p = spawn(cmd, { shell: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (c) => (c === 0 && fs.existsSync(out) ? resolve() : reject(new Error(`TTS command failed (${c}): ${err.slice(-600)}`))));
  });
  return out;
}

const PROVIDERS = { kokoro, elevenlabs, openai, command };

/** Split display text into sentences (keeps every word; never splits inside "e.g." style abbreviations followed by lower case). */
export function splitSentences(text) {
  const parts = text.split(/(?<=[.!?]["')\]]?)\s+(?=["'(\[]?[A-Z0-9])/);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/**
 * Synthesize a beat. With `sentencePause` > 0 and more than one sentence, every sentence is voiced (and cached) on its
 * own and joined with exactly that much silence — a natural breath between sentences — and the measured sentence
 * boundaries come back as `segments` ([{ text, s, e }], seconds from the beat start) so word timing stays exact.
 * Returns { file, dur, cached, segments? }.
 */
export async function synth(displayText, voice, lexicon, cacheDir, { sentencePause = 0, phrasePause = 0, vary = false, marks = [] } = {}) {
  if (phrasePause > 0 || vary || marks.length) return synthPaced(displayText, voice, lexicon, cacheDir, { sentencePause, phrasePause, vary, marks });
  const sentences = sentencePause > 0 ? splitSentences(displayText) : [displayText];
  if (sentences.length < 2) return synthOne(displayText, voice, lexicon, cacheDir);
  const key = cacheKey(spokenText(displayText, lexicon) + `|sentences|${sentencePause}`, voice);
  const file = path.join(ensureDir(cacheDir), `${key}.wav`);
  const metaFile = path.join(cacheDir, `${key}.json`);
  if (fs.existsSync(file) && fs.existsSync(metaFile)) {
    const m = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    return { file, dur: m.dur, cached: true, segments: m.segments, parts: m.parts };
  }
  const clips = [];
  let made = false;
  for (const sent of sentences) {
    const r = await synthOne(sent, voice, lexicon, cacheDir);
    made = made || !r.cached;
    clips.push({ text: sent, x: readWav(r.file).channels[0], file: r.file });
  }
  const gapN = Math.round(sentencePause * SR);
  const total = clips.reduce((a, c) => a + c.x.length, 0) + gapN * (clips.length - 1);
  const out = new Float32Array(total);
  const segments = [];
  let o = 0;
  for (const c of clips) {
    out.set(c.x, o);
    segments.push({ text: c.text, s: o / SR, e: (o + c.x.length) / SR });
    o += c.x.length + gapN;
  }
  writeWav(file, [out], SR);
  const dur = total / SR;
  const parts = clips.map((c) => path.basename(c.file));
  fs.writeFileSync(metaFile, JSON.stringify({ dur, segments, parts }));
  return { file, dur, cached: !made, segments, parts };
}

/** Quiet stretches inside a clip (not at its edges): [{ a, b }] in seconds. */
function quietRuns(x, minLen = 0.045) {
  const win = Math.round(SR * 0.01), n = Math.floor(x.length / win), e = new Float32Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * win; j < (i + 1) * win; j++) s += x[j] * x[j]; e[i] = Math.sqrt(s / win); if (e[i] > top) top = e[i]; }
  const thr = top * 0.022, runs = [];
  for (let i = 0, a = -1; i <= n; i++) {
    if (i < n && e[i] < thr) { if (a < 0) a = i; } else if (a >= 0) { if (a > 5 && i < n - 5 && (i - a) * 0.01 >= minLen) runs.push({ a: a * 0.01, b: i * 0.01 }); a = -1; }
  }
  return runs;
}

/**
 * Conversational pacing. Each sentence is voiced whole, so its intonation is untouched (split only at a mark where the voice makes no break); the pause the voice already makes at a
 * comma (or at a [0.6] mark) is then stretched to the length asked for. With `vary`, longer sentences get a longer breath after them.
 */
async function synthPaced(displayText, voice, lexicon, cacheDir, { sentencePause, phrasePause, vary, marks }) {
  const queue = splitSentences(displayText).map((text) => ({ text })), pieces = [], parts = [];
  let word0 = 0, made = false;
  for (let k = 0; k < queue.length; k++) {
    const sent = queue[k].text, ws = splitWords(sent), r = await synthOne(sent, voice, lexicon, cacheDir);
    made = made || !r.cached; parts.push(path.basename(r.file));
    const x = readWav(r.file).channels[0], runs = quietRuns(x), est = estimateWords(sent, x.length / SR);
    let from = 0, w0 = 0, lastRun = -1, split = null;
    const mine = [];
    ws.forEach((w, i) => {
      if (split || i === ws.length - 1) return;
      const mark = marks.find((m) => m.after === word0 + i), want = mark ? mark.s : /[,;:—–]["')]?$/.test(w) ? phrasePause : 0;
      if (!want) return;
      let best = -1, score = 0.55;
      runs.forEach((q, j) => { if (j <= lastRun) return; const s = Math.abs((q.a + q.b) / 2 - est[i].e) - Math.min(0.25, q.b - q.a); if (s < score) { score = s; best = j; } });
      if (best < 0) { if (mark) split = { at: i + 1, s: mark.s }; return; }
      lastRun = best;
      const q = runs[best], cut = Math.round((q.a + q.b) / 2 * SR);
      mine.push({ text: ws.slice(w0, i + 1).join(' '), x: x.slice(from, cut), tail: (q.b - q.a) / 2, gap: Math.max(0, want - (q.b - q.a)) });
      from = cut; w0 = i + 1;
    });
    if (split) {                                     // the voice runs straight through a [mark]: voice the two halves on their own
      queue.splice(k, 1, { text: ws.slice(0, split.at).join(' '), gap: split.s }, { text: ws.slice(split.at).join(' '), gap: queue[k].gap });
      k--; continue;                                 // the unsplit clip stays listed in `parts`, so the cache keeps it
    }
    pieces.push(...mine);
    const mark = queue[k].gap != null ? { s: queue[k].gap } : marks.find((m) => m.after === word0 + ws.length - 1);
    const breath = mark ? mark.s : sentencePause * (vary ? 0.75 + 0.5 * Math.min(1, ws.length / 16) : 1);
    pieces.push({ text: ws.slice(w0).join(' '), x: x.slice(from), tail: 0, gap: k < queue.length - 1 ? breath : 0 });
    word0 += ws.length;
  }
  const key = cacheKey(spokenText(displayText, lexicon) + '|paced|' + JSON.stringify([sentencePause, phrasePause, vary, marks]), voice);
  const file = path.join(ensureDir(cacheDir), `${key}.wav`), out = [], segments = [];
  let o = 0, lead = 0;
  for (const p of pieces) {
    const gapN = Math.round(p.gap * SR);
    segments.push({ text: p.text, s: o / SR + lead, e: (o + p.x.length) / SR - p.tail });
    out.push([p.x, o]); o += p.x.length + gapN; lead = p.tail;
  }
  const y = new Float32Array(o); for (const [c, at] of out) y.set(c, at);
  if (!fs.existsSync(file)) writeWav(file, [y], SR);
  const dur = o / SR;
  fs.writeFileSync(path.join(cacheDir, `${key}.json`), JSON.stringify({ dur, segments, parts }));
  return { file, dur, cached: !made, segments, parts };
}

async function synthOne(displayText, voice, lexicon, cacheDir) {
  const text = spokenText(displayText, lexicon);
  const key = cacheKey(text, voice);
  const file = path.join(ensureDir(cacheDir), `${key}.wav`);
  if (fs.existsSync(file)) {
    const w = readWav(file);
    return { file, dur: w.channels[0].length / w.sr, cached: true, spoken: text };
  }
  const fn = PROVIDERS[voice.provider];
  if (!fn) throw new UserError(`Unknown voice.provider "${voice.provider}". Use one of: ${Object.keys(PROVIDERS).join(', ')}`);
  const tmpBase = path.join(os.tmpdir(), `ink-${process.pid}-${key}`);
  const raw = await fn(text, voice, `${tmpBase}.wav`);
  const std = `${tmpBase}.std.wav`;
  await ffmpeg(['-i', raw, '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', std]);
  const w = readWav(std);
  const x = trimSilence(w.channels[0], w.sr);
  writeWav(file, [x], SR);
  for (const f of [raw, std, `${tmpBase}.wav`, `${tmpBase}.txt`]) fs.rmSync(f, { force: true });
  return { file, dur: x.length / SR, cached: false, spoken: text };
}
