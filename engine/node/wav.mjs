// Minimal WAV I/O + a few DSP helpers. Everything is Float32, [-1, 1].
import fs from 'node:fs';

export function readWav(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`not a WAV file: ${file}`);
  let off = 12, fmt = null, data = null;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ') {
      fmt = { format: buf.readUInt16LE(body), channels: buf.readUInt16LE(body + 2), sr: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
      if (fmt.format === 0xfffe && size >= 26) fmt.format = buf.readUInt16LE(body + 24);
    } else if (id === 'data') {
      data = buf.subarray(body, Math.min(buf.length, body + size));
    }
    off = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`malformed WAV: ${file}`);
  const bps = fmt.bits / 8;
  const n = Math.floor(data.length / (bps * fmt.channels));
  const ch = Array.from({ length: fmt.channels }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < fmt.channels; c++) {
      const p = (i * fmt.channels + c) * bps;
      let v;
      if (fmt.format === 3) v = bps === 8 ? data.readDoubleLE(p) : data.readFloatLE(p);
      else if (bps === 2) v = data.readInt16LE(p) / 32768;
      else if (bps === 3) v = data.readIntLE(p, 3) / 8388608;
      else if (bps === 4) v = data.readInt32LE(p) / 2147483648;
      else v = (data.readUInt8(p) - 128) / 128;
      ch[c][i] = v;
    }
  }
  return { sr: fmt.sr, channels: ch };
}

export function writeWav(file, channels, sr) {
  const nch = channels.length, n = channels[0].length;
  const buf = Buffer.alloc(44 + n * nch * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * nch * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(nch, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * nch * 2, 28); buf.writeUInt16LE(nch * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * nch * 2, 40);
  let p = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nch; c++) {
      let v = channels[c][i];
      v = v > 1 ? 1 : v < -1 ? -1 : v;
      buf.writeInt16LE(Math.round(v * 32767), p);
      p += 2;
    }
  }
  fs.writeFileSync(file, buf);
}

export const db = (x) => Math.pow(10, x / 20);

/** Trim leading/trailing silence, keeping a small natural margin. */
export function trimSilence(x, sr, { thresholdDb = -46, lead = 0.015, tail = 0.07 } = {}) {
  const thr = db(thresholdDb);
  const win = Math.max(1, Math.floor(sr * 0.01));
  let first = 0, last = x.length - 1;
  outer1: for (let i = 0; i < x.length; i += win) {
    for (let j = i; j < Math.min(x.length, i + win); j++) if (Math.abs(x[j]) > thr) { first = i; break outer1; }
  }
  outer2: for (let i = x.length - 1; i >= 0; i -= win) {
    for (let j = i; j > Math.max(-1, i - win); j--) if (Math.abs(x[j]) > thr) { last = i; break outer2; }
  }
  const a = Math.max(0, first - Math.floor(lead * sr));
  const b = Math.min(x.length, last + Math.floor(tail * sr));
  const out = x.slice(a, Math.max(b, a + 1));
  fadeEdges(out, sr, 0.008, 0.03);
  return out;
}

export function fadeEdges(x, sr, fin = 0.01, fout = 0.02) {
  const a = Math.min(x.length, Math.floor(fin * sr)), b = Math.min(x.length, Math.floor(fout * sr));
  for (let i = 0; i < a; i++) x[i] *= i / a;
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b;
  return x;
}

/** RMS of the loud (voiced) part of a signal — ignores silence so pauses don't skew loudness. */
export function voicedRms(x, sr) {
  const win = Math.floor(sr * 0.05);
  const vals = [];
  for (let i = 0; i + win <= x.length; i += win) {
    let s = 0;
    for (let j = i; j < i + win; j++) s += x[j] * x[j];
    vals.push(Math.sqrt(s / win));
  }
  if (!vals.length) return 0;
  const peak = Math.max(...vals);
  const loud = vals.filter((v) => v > peak * 0.1);
  return Math.sqrt(loud.reduce((a, v) => a + v * v, 0) / Math.max(1, loud.length));
}

export function peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; }

export function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }

/** Add `src` into `dst` at sample offset `at` (clipped to dst). */
export function mixInto(dst, src, at, g = 1) {
  const start = Math.max(0, at), end = Math.min(dst.length, at + src.length);
  for (let i = start; i < end; i++) dst[i] += src[i - at] * g;
}

/** Smoothed amplitude envelope (0..1-ish) for ducking. */
export function envelope(x, sr, { attack = 0.08, release = 0.45 } = {}) {
  const out = new Float32Array(x.length);
  const a = Math.exp(-1 / (attack * sr)), r = Math.exp(-1 / (release * sr));
  let e = 0;
  for (let i = 0; i < x.length; i++) {
    const v = Math.abs(x[i]);
    e = v > e ? a * e + (1 - a) * v : r * e + (1 - r) * v;
    out[i] = e;
  }
  return out;
}

/** Soft limiter: transparent below the knee, smoothly saturating above. */
export function softLimit(x, ceiling = 0.97, knee = 0.8) {
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > knee) {
      const over = (a - knee) / (1 - knee);
      const y = knee + (ceiling - knee) * Math.tanh(over);
      x[i] = Math.sign(x[i]) * y;
    }
  }
  return x;
}

export function onePoleLP(x, sr, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / sr);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += k * (x[i] - y); x[i] = y; }
  return x;
}

export function onePoleHP(x, sr, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / sr);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += k * (x[i] - y); x[i] = x[i] - y; }
  return x;
}

/** Deterministic PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
