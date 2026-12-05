// Music and sound effects, synthesized from code. No samples, no downloads, no licensing questions.
import { mulberry32, onePoleLP, onePoleHP, db } from './wav.mjs';

const TAU = Math.PI * 2;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));

export const MUSIC_PRESETS = {
  // chordLen seconds per chord; notes are MIDI numbers
  warm: { chordLen: 6.4, step: 0.8, chords: [
    { bass: 38, notes: [57, 62, 66, 69] }, { bass: 35, notes: [54, 59, 62, 66] },
    { bass: 43, notes: [55, 59, 62, 66] }, { bass: 45, notes: [57, 61, 64, 69] } ] },
  focus: { chordLen: 7.2, step: 0.9, chords: [
    { bass: 45, notes: [57, 60, 64, 67] }, { bass: 41, notes: [57, 60, 65, 69] },
    { bass: 36, notes: [55, 60, 64, 67] }, { bass: 43, notes: [55, 59, 62, 67] } ] },
  bright: { chordLen: 5.6, step: 0.7, chords: [
    { bass: 36, notes: [55, 60, 64, 67] }, { bass: 45, notes: [57, 60, 64, 69] },
    { bass: 41, notes: [57, 60, 65, 67] }, { bass: 43, notes: [55, 59, 62, 69] } ] },
  deep: { chordLen: 8, step: 1, chords: [
    { bass: 33, notes: [52, 57, 60, 64] }, { bass: 29, notes: [53, 57, 60, 64] },
    { bass: 36, notes: [52, 55, 60, 64] }, { bass: 31, notes: [50, 55, 59, 62] } ] },
};

function reverb(L, R, sr, { wet = 0.3, feedback = 0.83, damp = 0.35 } = {}) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => Math.round((d * sr) / 44100));
  const aps = [225, 556, 441].map((d) => Math.round((d * sr) / 44100));
  for (const [ch, spread] of [[L, 0], [R, 23]]) {
    const n = ch.length;
    const acc = new Float32Array(n);
    for (const d0 of combs) {
      const d = d0 + spread;
      const buf = new Float32Array(d);
      let idx = 0, lp = 0;
      for (let i = 0; i < n; i++) {
        const y = buf[idx];
        lp = y * (1 - damp) + lp * damp;
        buf[idx] = ch[i] + lp * feedback;
        acc[i] += y;
        if (++idx >= d) idx = 0;
      }
    }
    for (const d0 of aps) {
      const d = d0 + spread;
      const buf = new Float32Array(d);
      let idx = 0;
      for (let i = 0; i < n; i++) {
        const bo = buf[idx];
        const inp = acc[i];
        buf[idx] = inp + bo * 0.5;
        acc[i] = bo - inp * 0.5;
        if (++idx >= d) idx = 0;
      }
    }
    const g = wet / combs.length;
    for (let i = 0; i < n; i++) ch[i] = ch[i] * (1 - wet * 0.4) + acc[i] * g;
  }
}

/** Ambient bed: slow pad chords + sparse plucks + reverb. Returns [L, R] at -24 dBFS-ish RMS. */
export function generateMusic(duration, sr, { preset = 'warm', seed = 7 } = {}) {
  const P = MUSIC_PRESETS[preset] || MUSIC_PRESETS.warm;
  const n = Math.ceil(duration * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const pl = new Float32Array(n), pr = new Float32Array(n);   // pluck bus
  const rng = mulberry32(seed);
  const attack = 2.2, release = 3.0;
  const nChords = Math.ceil(duration / P.chordLen) + 1;

  for (let k = 0; k < nChords; k++) {
    const chord = P.chords[k % P.chords.length];
    const t0 = k * P.chordLen;
    const i0 = Math.max(0, Math.floor((t0 - 0.2) * sr));
    const i1 = Math.min(n, Math.ceil((t0 + P.chordLen + release) * sr));
    const voices = [{ note: chord.bass, g: 0.5, pan: 0 }, ...chord.notes.map((note, j) => ({ note, g: 0.22, pan: (j / (chord.notes.length - 1)) * 1.2 - 0.6 }))];
    for (const v of voices) {
      const f = midi(v.note);
      const det = 1 + 0.0028 * (rng() * 2 - 1 + 1.2);
      const ph1 = rng() * TAU, ph2 = rng() * TAU, lfoPh = rng() * TAU, lfoHz = 0.07 + rng() * 0.09;
      const gl = v.g * Math.cos(((v.pan + 1) * Math.PI) / 4), gr = v.g * Math.sin(((v.pan + 1) * Math.PI) / 4);
      const w1 = (TAU * f) / sr, w2 = (TAU * f * det) / sr;
      for (let i = i0; i < i1; i++) {
        const t = i / sr - t0;
        const env = t < 0 ? 0 : t < attack ? smooth(t / attack) : t < P.chordLen ? 1 : 1 - smooth((t - P.chordLen) / release);
        if (env <= 0) continue;
        const trem = 0.82 + 0.18 * Math.sin(TAU * lfoHz * t + lfoPh);
        const a = Math.sin(w1 * i + ph1), b = Math.sin(w2 * i + ph2);
        const h2 = 0.2 * Math.sin(2 * w1 * i + ph2) + 0.06 * Math.sin(3 * w2 * i + ph1);
        const e = env * trem;
        L[i] += (a + 0.6 * b + h2) * e * gl;
        R[i] += (0.6 * a + b + h2) * e * gr;
      }
    }
    // sparse plucks from the chord tones
    for (let s = 0; s * P.step < P.chordLen; s++) {
      if (rng() > 0.55) continue;
      const t = t0 + s * P.step;
      const note = chord.notes[Math.floor(rng() * chord.notes.length)] + (rng() > 0.7 ? 24 : 12);
      const f = midi(note);
      const g = 0.1 + rng() * 0.07, pan = rng() * 1.4 - 0.7;
      const a0 = Math.floor(t * sr), a1 = Math.min(n, a0 + Math.floor(2.4 * sr));
      for (let i = Math.max(0, a0); i < a1; i++) {
        const tt = (i - a0) / sr;
        const e = Math.min(1, tt / 0.006) * Math.exp(-tt / 0.42);
        const v = (Math.sin(TAU * f * tt) + 0.3 * Math.sin(TAU * 2 * f * tt) * Math.exp(-tt / 0.15)) * e * g;
        pl[i] += v * (1 - pan) * 0.5;
        pr[i] += v * (1 + pan) * 0.5;
      }
    }
  }
  // ping-pong delay on plucks
  const d = Math.floor(P.step * 0.75 * sr);
  for (let i = d; i < n; i++) { pl[i] += pr[i - d] * 0.36; pr[i] += pl[i - d] * 0.36; }
  for (let i = 0; i < n; i++) { L[i] += pl[i]; R[i] += pr[i]; }
  reverb(L, R, sr, { wet: 0.34 });
  for (const ch of [L, R]) { onePoleLP(ch, sr, 5200); onePoleHP(ch, sr, 45); }
  // fades + level
  const fin = Math.floor(1.5 * sr), fout = Math.floor(Math.min(4, duration / 4) * sr);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += L[i] * L[i] + R[i] * R[i];
  const g = db(-24) / (Math.sqrt(sum / (2 * n)) || 1);
  for (let i = 0; i < n; i++) {
    const f = Math.min(1, i / fin) * Math.min(1, (n - 1 - i) / fout);
    L[i] *= g * f; R[i] *= g * f;
  }
  return [L, R];
}

// ---------------------------------------------------------------- SFX
function noiseBand(n, sr, rng, f0, f1, q = 1.2) {
  const out = new Float32Array(n);
  let low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const fc = f0 * Math.pow(f1 / f0, p);
    const f = 2 * Math.sin((Math.PI * Math.min(fc, sr / 7)) / sr);
    const x = rng() * 2 - 1;
    low += f * band;
    const high = x - low - (1 / q) * band;
    band += f * high;
    out[i] = band;
  }
  return out;
}

const SFX = {
  whoosh(sr, rng, { dur = 0.55 } = {}) {
    const n = Math.floor(dur * sr);
    const x = noiseBand(n, sr, rng, 350, 2600, 1.4);
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i / n, e = Math.pow(Math.sin(Math.PI * p), 2.2) * 0.5;
      L[i] = x[i] * e * (1 - p * 0.7); R[i] = x[i] * e * (0.3 + p * 0.7);
    }
    return [L, R];
  },
  pop(sr) {
    const n = Math.floor(0.12 * sr);
    const L = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = 300 + 380 * Math.exp(-t / 0.018);
      ph += (TAU * f) / sr;
      L[i] = Math.sin(ph) * Math.min(1, t / 0.002) * Math.exp(-t / 0.03) * 0.5;
    }
    return [L, Float32Array.from(L)];
  },
  tick(sr) {
    const n = Math.floor(0.04 * sr);
    const L = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / sr; L[i] = Math.sin(TAU * 2100 * t) * Math.exp(-t / 0.006) * 0.25; }
    return [L, Float32Array.from(L)];
  },
  chime(sr, rng, { note = 81 } = {}) {
    const n = Math.floor(1.6 * sr);
    const f = midi(note);
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr, a = Math.min(1, t / 0.004);
      const v = (Math.sin(TAU * f * t) * Math.exp(-t / 0.5) + 0.35 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t / 0.28) + 0.12 * Math.sin(TAU * f * 3.02 * t) * Math.exp(-t / 0.14)) * a * 0.3;
      L[i] = v; R[i] = v * 0.9;
    }
    return [L, R];
  },
  success(sr, rng) {
    const a = SFX.chime(sr, rng, { note: 79 }), b = SFX.chime(sr, rng, { note: 86 });
    const off = Math.floor(0.11 * sr), n = b[0].length + off;
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < a[0].length; i++) { L[i] += a[0][i] * 0.8; R[i] += a[1][i] * 0.8; }
    for (let i = 0; i < b[0].length; i++) { L[i + off] += b[0][i] * 0.8; R[i + off] += b[1][i] * 0.8; }
    return [L, R];
  },
  thud(sr, rng) {
    const n = Math.floor(0.5 * sr);
    const nz = onePoleLP(noiseBand(n, sr, rng, 200, 120, 0.8), sr, 400);
    const L = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (TAU * (48 + 60 * Math.exp(-t / 0.05))) / sr;
      L[i] = (Math.sin(ph) * Math.exp(-t / 0.14) + nz[i] * Math.exp(-t / 0.05) * 0.5) * Math.min(1, t / 0.003) * 0.7;
    }
    return [L, Float32Array.from(L)];
  },
  rise(sr, rng, { dur = 1.1 } = {}) {
    const n = Math.floor(dur * sr);
    const x = noiseBand(n, sr, rng, 500, 5000, 2);
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i / n, e = Math.pow(p, 2.4) * Math.min(1, (1 - p) / 0.03) * 0.4;
      L[i] = x[i] * e; R[i] = x[i] * e;
    }
    return [L, R];
  },
  // pencil / marker scratch — pair with kit.draw()
  draw(sr, rng, { dur = 0.6 } = {}) {
    const n = Math.floor(dur * sr);
    const x = noiseBand(n, sr, rng, 2400, 3600, 0.9);
    const L = new Float32Array(n);
    let m = 0, target = 1, next = 0;
    for (let i = 0; i < n; i++) {
      if (i >= next) { target = 0.35 + rng() * 0.65; next = i + Math.floor((0.03 + rng() * 0.06) * sr); }
      m += (target - m) * 0.002;
      const p = i / n;
      L[i] = x[i] * m * Math.min(1, p / 0.05) * Math.min(1, (1 - p) / 0.12) * 0.16;
    }
    return [L, Float32Array.from(L)];
  },
};

export const SFX_NAMES = Object.keys(SFX);

export function generateSfx(name, sr, opts = {}, seed = 1) {
  const fn = SFX[name];
  if (!fn) return null;
  return fn(sr, mulberry32(seed), opts);
}
