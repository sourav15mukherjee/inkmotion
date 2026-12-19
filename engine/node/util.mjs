import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { normalizeScript } from '../shared/timing.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const VIDEOS = path.join(ROOT, 'videos');

const C = { dim: '\x1b[2m', red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m', bold: '\x1b[1m', off: '\x1b[0m' };
const tty = process.stdout.isTTY;
export const paint = (c, s) => (tty ? C[c] + s + C.off : s);
export const log = (...a) => console.log(...a);
export const step = (s) => console.log(paint('cyan', '› ') + s);
export const ok = (s) => console.log(paint('green', '✓ ') + s);
export const warn = (s) => console.log(paint('yellow', '! ') + s);
export const fail = (s) => console.log(paint('red', '✗ ') + s);

export class UserError extends Error {}

export function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (a.startsWith('--no-')) flags[a.slice(5)] = false;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[a.slice(2)] = argv[++i];
      else flags[a.slice(2)] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}

export function listVideos() {
  if (!fs.existsSync(VIDEOS)) return [];
  return fs.readdirSync(VIDEOS).filter((d) => fs.existsSync(path.join(VIDEOS, d, 'script.js')));
}

export function resolveSlug(slug) {
  const all = listVideos();
  if (!slug) {
    if (all.length === 1) return all[0];
    throw new UserError(`Which video? Pass its folder name. Available: ${all.join(', ') || '(none — run `npm run new -- my-video`)'}`);
  }
  slug = slug.replace(/^videos[\\/]/, '').replace(/[\\/]$/, '');
  if (!all.includes(slug)) throw new UserError(`No video "${slug}". Available: ${all.join(', ') || '(none)'}`);
  return slug;
}

export const videoDir = (slug) => path.join(VIDEOS, slug);
export const buildDir = (slug) => ensureDir(path.join(VIDEOS, slug, 'build'));
export const outDir = (slug) => ensureDir(path.join(VIDEOS, slug, 'out'));
export function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); return d; }

export async function loadScript(slug) {
  const p = path.join(videoDir(slug), 'script.js');
  const mod = await import(pathToFileURL(p).href + '?t=' + Date.now());
  try { return normalizeScript(mod.default); } catch (e) { throw new UserError(`videos/${slug}/script.js: ${e.message}`); }
}

export function readJSON(p, fallback = null) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}

export const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');

// ---------- ffmpeg ----------
let _ffmpeg;
export async function ffmpegPath() {
  if (_ffmpeg) return _ffmpeg;
  const cands = [process.env.INK_FFMPEG, 'ffmpeg'].filter(Boolean);
  for (const c of cands) {
    const r = spawnSync(c, ['-version'], { encoding: 'utf8' });
    if (r.status === 0) return (_ffmpeg = c);
  }
  try {
    const m = await import('ffmpeg-static');
    const p = m.default;
    if (p && fs.existsSync(p)) return (_ffmpeg = p);
  } catch { /* optional dep */ }
  throw new UserError('ffmpeg not found. Install ffmpeg, or run `npm install ffmpeg-static`, or set INK_FFMPEG=/path/to/ffmpeg');
}

export async function ffmpeg(args, { quiet = true } = {}) {
  const bin = await ffmpegPath();
  return new Promise((resolve, reject) => {
    const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; if (!quiet) process.stderr.write(d); });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg failed (${code}): ${err.slice(-1500)}`))));
  });
}

export function cpuCount() { return os.cpus()?.length || 4; }

export function fmtTime(s) {
  const t = Math.round(s * 10);              // round first, so 179.97 s reads 3:00.0, not 2:60.0
  const m = Math.floor(t / 600);
  return `${m}:${((t - m * 600) / 10).toFixed(1).padStart(4, '0')}`;
}

export function srtTime(s, sep = ',') {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}${sep}${String(r).padStart(3, '0')}`;
}

export function copyDir(src, dst, filter = () => true) {
  ensureDir(dst);
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (!filter(s, e)) continue;
    if (e.isDirectory()) copyDir(s, d, filter);
    else fs.copyFileSync(s, d);
  }
}
