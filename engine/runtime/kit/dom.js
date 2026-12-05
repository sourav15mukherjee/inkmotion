// DOM helpers shared by every kit module.
const SVGNS = 'http://www.w3.org/2000/svg';

const TOKENS = new Set(['ink', 'dim', 'mute', 'bg', 'bg2', 'line', 'card', 'a1', 'a2', 'a3', 'a4', 'a5']);
/** 'a1' → 'var(--a1)'; any other CSS colour passes through. */
export function col(c) {
  if (c == null) return undefined;
  return TOKENS.has(c) ? `var(--${c})` : c;
}

function apply(el, attrs, svg) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
    else if (k === 'style') { if (typeof v === 'string') el.style.cssText += ';' + v; else for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = typeof sv === 'number' && !UNITLESS.has(sk) ? sv + 'px' : sv; } }
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'parent') v.append(el);
    else if (k === 'on') continue;
    else el.setAttribute(k, v);
  }
  void svg;
  return el;
}
const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'flexGrow', 'flexShrink', 'order', 'scale', 'aspectRatio']);

function kids(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** h('div', { class, style: {..}, parent }, ...children) */
export function h(tag, attrs, ...children) {
  if (attrs instanceof Node || typeof attrs === 'string' || Array.isArray(attrs)) { children.unshift(attrs); attrs = null; }
  return kids(apply(document.createElement(tag), attrs), children);
}

/** s('circle', { cx, cy, r }) — SVG element */
export function s(tag, attrs, ...children) {
  if (attrs instanceof Node || Array.isArray(attrs)) { children.unshift(attrs); attrs = null; }
  return kids(apply(document.createElementNS(SVGNS, tag), attrs, true), children);
}

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Tiny inline markup for on-screen text:
 *   *accent*   **bold**   ~dim~   [text]{a3} (colour token)   \n (line break)
 */
export function fmt(str) {
  return esc(String(str))
    .replace(/\[([^\]]+)\]\{([a-z0-9#]+)\}/g, (m, t, c) => `<span class="tok" style="color:${col(c)}">${t}</span>`)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\*([^*]+)\*/g, '<span class="hl">$1</span>')
    .replace(/~([^~]+)~/g, '<span class="dimmed">$1</span>')
    .replace(/\n/g, '<br>');
}

/** Absolute placement inside the 1920×1080 scene. anchor: 'tl' (default) | 'center' | 'tc' | 'bc' | 'tr' | 'bl' | 'br' | 'cl' | 'cr' */
export function place(el, { x, y, w, h: hh, anchor, z } = {}) {
  if (x == null && y == null) return el;
  el.style.position = 'absolute';
  if (x != null) el.style.left = x + 'px';
  if (y != null) el.style.top = y + 'px';
  if (w != null) el.style.width = typeof w === 'number' ? w + 'px' : w;
  if (hh != null) el.style.height = typeof hh === 'number' ? hh + 'px' : hh;
  if (z != null) el.style.zIndex = z;
  const A = { center: '-50% -50%', tc: '-50% 0', bc: '-50% -100%', tr: '-100% 0', bl: '0 -100%', br: '-100% -100%', cl: '0 -50%', cr: '-100% -50%' };
  if (anchor && A[anchor]) el.style.translate = A[anchor];   // `translate` composes with GSAP's `transform`
  return el;
}

export function hashStr(str) {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  return x;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Layout box of `el` relative to `ancestor`, ignoring animation transforms. */
export function layoutBox(el, ancestor) {
  const stash = [];
  for (let n = el; n && n !== ancestor.parentNode; n = n.parentNode) {
    if (n.style && n.style.transform) { stash.push([n, n.style.transform]); n.style.transform = ''; }
  }
  const a = ancestor.getBoundingClientRect(), r = el.getBoundingClientRect();
  const k = ancestor.offsetWidth ? a.width / ancestor.offsetWidth : 1;
  for (const [n, t] of stash) n.style.transform = t;
  return { x: (r.left - a.left) / k, y: (r.top - a.top) / k, w: r.width / k, h: r.height / k, cx: (r.left - a.left + r.width / 2) / k, cy: (r.top - a.top + r.height / 2) / k };
}

/** Per-line layout rects of `el` relative to `host` (one rect per wrapped line), ignoring animation transforms. */
export function lineRects(el, host) {
  const stash = [];
  for (let n = el; n && n.style; n = n.parentNode) { if (n.style.transform) { stash.push([n, n.style.transform]); n.style.transform = ''; } }
  const hr = host.getBoundingClientRect();
  const k = host.offsetWidth ? hr.width / host.offsetWidth : 1;
  const inline = getComputedStyle(el).display === 'inline';
  const raw = [...(inline ? el.getClientRects() : [el.getBoundingClientRect()])].filter((r) => r.width > 0.5 && r.height > 0.5);
  for (const [n, t] of stash) n.style.transform = t;
  const lines = [];
  for (const r of raw) {
    const q = { x: (r.left - hr.left) / k, y: (r.top - hr.top) / k, w: r.width / k, h: r.height / k };
    const same = lines.find((l) => Math.abs(l.y + l.h / 2 - (q.y + q.h / 2)) < q.h * 0.5);
    if (same) { const x2 = Math.max(same.x + same.w, q.x + q.w); same.x = Math.min(same.x, q.x); same.w = x2 - same.x; same.y = Math.min(same.y, q.y); same.h = Math.max(same.h, q.h); }
    else lines.push(q);
  }
  return lines;
}
