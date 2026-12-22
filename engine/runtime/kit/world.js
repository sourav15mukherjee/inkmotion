// Illustrated worlds: full-bleed flat-vector scenes on one canvas, with parallax layers, a travelling camera, cel shading,
// light that can change with the story, and an original character (the explorer). Everything is a pure function of time.
import { h, rng, hashStr } from './dom.js';

const TAU = Math.PI * 2;
// ------------------------------------------------------------------ time helpers (pure)
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => { u = clamp01(u); return u * u * u * (u * (u * 6 - 15) + 10); };
/** 0→1 between a and b, eased. */
export const ramp = (t, a, b) => smooth((t - a) / (b - a));
/** Springy 0→1 starting at a (overshoots, settles in ~0.9 s). */
export const spring = (t, a, k = 1) => { const u = (t - a) / k; return u <= 0 ? 0 : 1 - Math.exp(-6.5 * u) * Math.cos(11 * u); };
/** 0→1→0 bump centred on a. */
export const bump = (t, a, w = 0.4) => { const u = (t - a) / w; return u < 0 || u > 1 ? 0 : Math.sin(u * Math.PI); };

const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Mix two #rrggbb colours; returns #rrggbb so mixes can be nested. */
export function mix(a, b, u) {
  const A = hex(a), B = hex(b); u = clamp01(u);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * u).toString(16).padStart(2, '0')).join('');
}
export const alpha = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`; };

// ------------------------------------------------------------------ drawing (g = CanvasRenderingContext2D)
export function vgrad(g, y0, y1, stops) { const l = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => l.addColorStop(o, c)); return l; }
export function glow(g, x, y, r, color, a = 0.6) {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, alpha(color, a)); q.addColorStop(0.35, alpha(color, a * 0.42)); q.addColorStop(1, alpha(color, 0));
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
/** Stepped halo: concentric translucent discs. */
export function halo(g, x, y, r, color, a = 0.12, n = 3, step = 0.34) {
  for (let i = n; i > 0; i--) { g.fillStyle = alpha(color, a * (1 - (i - 1) / (n + 0.6))); g.beginPath(); g.arc(x, y, r * (1 + i * step), 0, TAU); g.fill(); }
}
/** Cel shading for any shape: path(g) traces it; the lit copy is shifted by (dx, dy) towards the light. */
export function cel(g, path, base, shade, dx, dy, extra) {
  g.save(); g.beginPath(); path(g); g.clip(); g.fillStyle = shade; g.fill();
  g.translate(dx, dy); g.beginPath(); path(g); g.fillStyle = base; g.fill(); g.translate(-dx, -dy);
  if (extra) extra(g);
  g.restore();
}
export const blob = (pts) => (g) => { // smooth closed curve through points
  const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = m(pts[n - 1], pts[0]); g.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const e = m(pts[i], pts[(i + 1) % n]); g.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]); }
  g.closePath();
};
export function capsule(g, x, y, w, ht) { g.beginPath(); g.roundRect(x, y, w, ht, Math.min(w, ht) / 2); g.fill(); }
export function sparkle(g, x, y, r, color) {
  g.fillStyle = color; g.beginPath(); g.moveTo(x, y - r);
  for (let i = 1; i <= 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 2; g.quadraticCurveTo(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.fill();
}
export function makeStars(seed, n, w, ht) {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({ x: r() * w, y: r() * ht, s: 0.8 + r() * r() * 4.2, p: r() * TAU, v: 0.6 + r() * 1.6, big: r() > 0.955, c: ['#ffffff', '#ffe2b8', '#b9d6ff', '#f6c4ff'][Math.floor(r() * 4)] }));
}
export function stars(g, list, t, a = 1) {
  for (const s of list) {
    const k = a * (0.62 + 0.38 * Math.sin(t * s.v + s.p));
    if (s.big) sparkle(g, s.x, s.y, s.s * 4.4 + 5, alpha(s.c, k)); else { g.fillStyle = alpha(s.c, k * 0.9); g.beginPath(); g.arc(s.x, s.y, s.s, 0, TAU); g.fill(); }
  }
}
/** A ridge of land from x0 to x1: y = f(x), filled down to yb. */
export function ridge(g, f, x0, x1, yb, fill, step = 16) {
  g.beginPath(); g.moveTo(x0, yb); for (let x = x0; x <= x1; x += step) g.lineTo(x, f(x)); g.lineTo(x1, yb); g.closePath(); g.fillStyle = fill; g.fill();
}
/** Flat cloud: puffs on a flat base with a lit top. */
export function cloud(g, x, y, s, base, shade, seed = 1) {
  const r = rng(seed), n = 5 + Math.floor(r() * 3), P = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return [(u - 0.5) * 300, -Math.sin(u * Math.PI) * (46 + r() * 50), 46 + Math.sin(u * Math.PI) * 48]; });
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath(); g.rect(-400, -400, 800, 440); g.clip();
  const path = (q) => { for (const [a, b, c] of P) { q.moveTo(a + c, b); q.arc(a, b, c, 0, TAU); } };
  cel(g, path, base, shade, -14, -26);
  g.restore();
}
/** Planet or moon: banded shading towards the unlit side, optional surface painter and rim light. */
export function orb(g, x, y, r, o = {}) {
  const la = o.light ?? -2.3, lx = Math.cos(la), ly = Math.sin(la);
  g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
  g.fillStyle = o.base || '#e8dcc4'; g.fillRect(x - r, y - r, r * 2, r * 2);
  if (o.surface) { g.save(); g.translate(x, y); g.scale(r, r); o.surface(g); g.restore(); }
  for (const [d, a] of o.bands || [[0.22, 0.2], [0.5, 0.22], [0.82, 0.26]]) {
    g.fillStyle = alpha(o.shade || '#1b1446', a); g.beginPath(); g.rect(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4);
    g.arc(x + lx * r * d, y + ly * r * d, r * 1.04, 0, TAU, true); g.fill('evenodd');
  }
  if (o.rim) { g.strokeStyle = o.rim; g.lineWidth = r * 0.05; g.beginPath(); g.arc(x, y, r * 0.985, la - 1.05, la + 1.05); g.stroke(); }
  g.restore();
}
const CRATERS = [[-0.34, -0.3, 0.2], [0.3, 0.12, 0.27], [-0.18, 0.42, 0.15], [0.44, -0.46, 0.13], [-0.66, 0.12, 0.11], [0.02, -0.7, 0.09], [0.08, 0.74, 0.1], [-0.02, -0.06, 0.07], [0.7, -0.08, 0.08], [-0.5, 0.62, 0.08], [0.52, 0.56, 0.07]];
export function moonSurface(dark = '#cdb998', lit = '#fff6de') {
  return (g) => {
    for (const [x, y, r] of [[-0.5, -0.25, 0.5], [0.45, 0.45, 0.44], [0.2, -0.55, 0.3]]) { g.fillStyle = alpha(dark, 0.32); g.beginPath(); g.ellipse(x, y, r, r * 0.72, 0.5, 0, TAU); g.fill(); }
    for (const [x, y, r] of CRATERS) { g.fillStyle = lit; g.beginPath(); g.arc(x + r * 0.13, y + r * 0.15, r * 1.02, 0, TAU); g.fill(); cel(g, (q) => q.arc(x, y, r, 0, TAU), mix(dark, '#a98f78', 0.25), mix(dark, '#7b6470', 0.55), r * 0.2, r * 0.24); }
  };
}
const LAND = [[[-0.62, -0.5], [-0.3, -0.62], [-0.02, -0.42], [-0.16, -0.16], [-0.34, -0.02], [-0.42, 0.06], [-0.56, -0.14], [-0.8, -0.28]], [[-0.26, 0.1], [0.0, 0.14], [0.08, 0.34], [-0.06, 0.6], [-0.16, 0.8], [-0.26, 0.5], [-0.34, 0.26]], [[0.78, -0.62], [1.2, -0.66], [1.6, -0.5], [1.62, -0.16], [1.3, 0.04], [1.02, -0.14], [0.8, -0.26]], [[0.62, -0.1], [0.98, -0.06], [1.12, 0.14], [0.94, 0.5], [0.8, 0.62], [0.72, 0.3], [0.54, 0.12]], [[1.5, 0.36], [1.78, 0.32], [1.84, 0.52], [1.6, 0.6]]];
export function earthSurface(spin = 0, c = {}) {
  return (g) => {
    const W = 2.7;
    for (let k = -1; k <= 1; k++) for (const P of LAND) {
      const off = (((spin % W) + W) % W) + k * W - 1.1, pts = P.map(([x, y]) => [x + off, y]);
      if (pts.every((p) => p[0] > 1.2) || pts.every((p) => p[0] < -1.2)) continue;
      cel(g, blob(pts), c.land || '#5fd08a', c.landShade || '#2f9f83', -0.03, -0.045);
    }
    for (const [x, y, w, v] of [[-0.6, -0.28, 0.5, 0.05], [0.2, 0.12, 0.62, 0.04], [0.55, -0.55, 0.4, 0.06], [-0.3, 0.55, 0.5, 0.045]]) {
      const xx = (((x + spin * 1.5 + 1.6) % 3.2) + 3.2) % 3.2 - 1.6; g.fillStyle = 'rgba(255,255,255,.82)'; g.beginPath(); g.roundRect(xx - w / 2, y, w, v * 1.5, v); g.roundRect(xx - w / 5, y - v * 1.1, w * 0.55, v * 1.4, v); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(0, -1.02, 0.5, 0.17, 0, 0, TAU); g.ellipse(0, 1.03, 0.62, 0.17, 0, 0, TAU); g.fill();
  };
}

/** The explorer: a round-helmeted little character with glowing eyes. (x, y) = feet. o: scale rot look:[x,y] mood arms:[l,r] walk suit */
export function explorer(g, x, y, t, o = {}) {
  const s = o.scale ?? 1, L = o.look || [0, 0], arms = o.arms || [0.35, 0.35], mood = o.mood || 'calm', suit = o.suit || '#ff9d4d', dark = o.suitShade || '#d95b53', trim = '#fff3dc';
  const br = Math.sin(t * 2.2) * 2.4, wk = o.walk ? Math.sin(t * 9) : 0;
  g.save(); g.translate(x, y); g.rotate(o.rot || 0); g.scale(s * (o.flip ? -1 : 1), s); g.lineCap = 'round'; g.lineJoin = 'round';
  if (o.shadow !== false) { g.fillStyle = 'rgba(16,8,48,.32)'; g.beginPath(); g.ellipse(0, 2, 66, 11, 0, 0, TAU); g.fill(); }
  const legs = (dx, k) => { g.strokeStyle = dark; g.lineWidth = 27; g.beginPath(); g.moveTo(dx, -52); g.lineTo(dx + k * 15, -16); g.stroke(); g.fillStyle = trim; g.beginPath(); g.roundRect(dx + k * 15 - 17, -18, 38, 19, 9); g.fill(); };
  legs(-19, wk); legs(19, -wk);
  g.fillStyle = '#7f3f86'; g.beginPath(); g.roundRect(-58, -146 + br, 116, 78, 24); g.fill();                         // pack
  const arm = (sd, a) => { // a: 0 = down, 1 = straight out, 2 = up
    const an = Math.PI / 2 - a * (Math.PI / 2), ex = sd * (44 + Math.cos(an) * 50), ey = -112 + br + Math.sin(an) * 50, mx = sd * (52 + Math.cos(an) * 22), my = -112 + br + Math.sin(an) * 30;
    g.strokeStyle = sd < 0 ? suit : dark; g.lineWidth = 23; g.beginPath(); g.moveTo(sd * 36, -112 + br); g.quadraticCurveTo(mx, my, ex, ey); g.stroke(); g.fillStyle = trim; g.beginPath(); g.arc(ex, ey, 15, 0, TAU); g.fill();
  };
  arm(1, arms[1]);
  cel(g, (q) => q.roundRect(-46, -138 + br, 92, 98, 38), suit, dark, -13, -9);
  g.fillStyle = trim; g.beginPath(); g.roundRect(-18, -104 + br, 36, 24, 8); g.fill(); g.fillStyle = '#35d0ba'; g.beginPath(); g.arc(-7, -92 + br, 5, 0, TAU); g.fill(); g.fillStyle = '#ff5d73'; g.beginPath(); g.arc(8, -92 + br, 5, 0, TAU); g.fill();
  arm(-1, arms[0]);
  g.save(); g.translate(0, -190 + br * 1.5); g.rotate((o.tilt || 0) + L[0] * 0.05);                                      // head
  g.strokeStyle = trim; g.lineWidth = 6; g.beginPath(); g.moveTo(34, -58); g.quadraticCurveTo(46, -84, 56 + Math.sin(t * 3) * 4, -96); g.stroke();
  g.fillStyle = '#ffd84d'; g.beginPath(); g.arc(56 + Math.sin(t * 3) * 4, -98, 10, 0, TAU); g.fill(); glow(g, 56, -98, 50, '#ffd84d', 0.5);
  cel(g, (q) => q.ellipse(0, 0, 77, 71, 0, 0, TAU), trim, '#d9b7c6', -12, -10);
  const vx = L[0] * 6, vy = L[1] * 5;
  cel(g, (q) => q.roundRect(-57 + vx, -43 + vy, 114, 88, 42), '#2b1c63', '#1a1046', -8, 10);
  const bl = (t * 0.31 + (o.blink || 0)) % 1 > 0.965 ? 0.12 : 1, eh = (mood === 'wow' ? 20 : mood === 'worried' ? 14 : 16) * bl, ew = mood === 'wow' ? 13 : 11, ex = L[0] * 15, ey = L[1] * 12 + vy;
  for (const sd of [-1, 1]) {
    glow(g, sd * 22 + ex, ey, 40, '#7ff5ff', 0.4); g.fillStyle = '#c9fdff'; g.beginPath(); g.ellipse(sd * 22 + ex, ey, ew, eh, 0, 0, TAU); g.fill();
    if (mood === 'worried') { g.strokeStyle = '#c9fdff'; g.lineWidth = 5; g.beginPath(); g.moveTo(sd * 11 + ex, ey - 27); g.lineTo(sd * 32 + ex, ey - 20); g.stroke(); }
  }
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 7; g.beginPath(); g.arc(vx - 8, vy + 2, 38, -2.75, -2.0); g.stroke();
  g.restore(); g.restore();
}

// ------------------------------------------------------------------ the world object
export function createWorld(ctx) {
  const { root, tl, W, H } = ctx;
  /** One full-bleed canvas. Returns { cam, layer(depth, fn), to(at, cam, dur), screen(fn) }.
   *  layer: fn(g, t) draws in world px (origin top-left of the stage at cam {x: W/2, y: H/2, z: 1}); depth 0 = far, 1 = focus plane, >1 = near.
   *  screen: fn(g, t) draws in stage px on top (vignettes, light changes). */
  function world(o = {}) {
    const cv = h('canvas', { width: W, height: H, style: 'position:absolute;inset:0' }); (o.parent || root).append(cv);
    const g = cv.getContext('2d'), items = [], cam = { x: W / 2, y: H / 2, z: 1, r: 0, ...(o.cam || {}) };
    ctx.onFrame((t) => {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
      for (const it of items) {
        g.save();
        if (it.d != null) { const z = 1 + (cam.z - 1) * it.d; g.translate(W / 2, H / 2); g.rotate(cam.r); g.scale(z, z); g.translate(-W / 2 - (cam.x - W / 2) * it.d, -H / 2 - (cam.y - H / 2) * it.d); }
        it.fn(g, t); g.restore();
      }
    });
    return {
      cv, cam,
      layer(d, fn) { items.push({ d, fn }); return this; },
      screen(fn) { items.push({ fn }); return this; },
      /** Tell `check` that the drawing visibly changes at these times (canvas motion is invisible to it otherwise). */
      event(...ats) { ats.forEach((at) => tl.to({ v: 0 }, { v: 1, duration: 0.5 }, at)); return this; },
      to(at, c, dur = 2, ease = 'sine.inOut') { tl.to(cam, { ...c, duration: dur, ease }, at); return this; },
    };
  }
  /** Big rounded display word(s) for illustrated scenes. */
  function shout(str, o = {}) {
    return ctx.kit.text(str, { size: 150, color: '#ffffff', weight: 800, lh: 0.98, align: 'center', nowrap: true, ...o, style: { fontFamily: "'Rubik Variable', sans-serif", letterSpacing: '-.02em', textShadow: '0 .06em 0 rgba(20,8,60,.55)', ...(o.style || {}) } });
  }
  const stars_ = (seed, n, w = W, ht = H) => makeStars(hashStr(String(seed)), n, w, ht);
  return { world, shout, starfield: stars_ };
}
export const art = { clamp01, lerp, smooth, ramp, spring, bump, mix, alpha, vgrad, glow, halo, cel, blob, capsule, sparkle, stars, ridge, cloud, orb, moonSurface, earthSurface, explorer };
