// Animation verbs. Every function takes `at` (seconds, scene-local) and adds seek-safe tweens to the scene timeline.
import { h, s, col, hashStr, lineRects } from './dom.js';

// ---------------------------------------------------------------- text splitting
export function split(el, by = 'words') {
  const st = (el._ink ||= {});
  if (!st.words) {
    const words = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (node.parentNode.closest && node.parentNode.closest('svg')) continue;
      const frag = document.createDocumentFragment();
      for (const p of node.textContent.split(/(\s+)/)) {
        if (!p) continue;
        if (/^\s+$/.test(p)) frag.append(document.createTextNode(' '));
        else { const w = h('span', { class: 'w' }); w.textContent = p; words.push(w); frag.append(w); }
      }
      node.replaceWith(frag);
    }
    st.words = words;
  }
  if (by === 'words') return st.words;
  if (by === 'chars') {
    if (!st.chars) {
      st.chars = [];
      for (const w of st.words) {
        const text = w.textContent; w.textContent = '';
        for (const ch of Array.from(text)) { const c = h('span', { class: 'c' }); c.textContent = ch; w.append(c); st.chars.push(c); }
      }
    }
    return st.chars;
  }
  if (by === 'lines') {
    const lines = [];
    let top = null;
    for (const w of st.words) {
      if (top === null || Math.abs(w.offsetTop - top) > w.offsetHeight * 0.5) { lines.push([]); top = w.offsetTop; }
      lines[lines.length - 1].push(w);
    }
    return lines;
  }
  throw new Error(`split(): unknown mode "${by}" (use words | chars | lines)`);
}

const FROM = {
  up: (d) => ({ y: d }), down: (d) => ({ y: -d }), left: (d) => ({ x: d }), right: (d) => ({ x: -d }),
  scale: () => ({ scale: 0.82 }), pop: () => ({ scale: 0.4 }), fade: () => ({}), blur: () => ({ filter: 'blur(14px)', y: 12 }),
  rotate: () => ({ rotation: -8, y: 30, transformOrigin: '0% 100%' }),
};

export function createAnim(ctx) {
  const { tl, root } = ctx;
  const T = (at) => { if (typeof at !== 'number' || Number.isNaN(at)) throw new Error(`animation time must be a number of seconds, got ${at}`); return Math.max(0, at); };
  const list = (x) => (x == null ? [] : Array.isArray(x) || x instanceof NodeList ? [...x] : [x]);

  /** Bring something in. by: block | words | chars | lines.  from: up | down | left | right | scale | pop | fade | blur | rotate */
  function reveal(el, at = 0, o = {}) {
    const els = list(el);
    if (els.length > 1 && !o.by) return stagger(els, at, o);
    el = els[0];
    if (!el) throw new Error('reveal(): element is missing');
    const by = o.by || 'block', from = o.from || (by === 'block' ? 'up' : 'up');
    if (!FROM[from]) throw new Error(`reveal(): unknown from "${from}" (${Object.keys(FROM).join(' | ')})`);
    let targets, n, dur, stg;
    if (by === 'block') { targets = el; n = 1; dur = o.dur ?? 0.7; stg = 0; }
    else if (by === 'lines') { const lines = split(el, 'lines'); n = lines.length; dur = o.dur ?? 0.7; stg = o.stagger ?? 0.11; const sub = gsap.timeline(); lines.forEach((ws, i) => sub.fromTo(ws, { opacity: 0, ...FROM[from](o.dist ?? 28) }, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, filter: from === 'blur' ? 'blur(0px)' : undefined, duration: dur, ease: o.ease || 'ink.out' }, i * stg)); tl.add(sub, T(at)); return sub; }
    else { targets = split(el, by); n = targets.length; dur = o.dur ?? (by === 'chars' ? 0.5 : 0.62); stg = o.stagger ?? Math.min(by === 'chars' ? 0.028 : 0.055, (by === 'chars' ? 0.9 : 1.0) / Math.max(1, n)); }
    const fem = parseFloat(getComputedStyle(el).fontSize) || 40;
    const dist = o.dist ?? (by === 'block' ? 36 : fem * 0.55);
    const to = { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: dur, ease: o.ease || (from === 'pop' ? 'back.out(1.7)' : 'ink.out'), stagger: stg || undefined };
    if (from === 'blur') to.filter = 'blur(0px)';
    return tl.fromTo(targets, { opacity: 0, ...FROM[from](dist) }, to, T(at));
  }

  /** Reveal several elements one after another. */
  function stagger(els, at = 0, o = {}) {
    const each = o.each ?? 0.12;
    const sub = [];
    list(els).forEach((el, i) => sub.push(reveal(el, T(at) + i * each, { ...o, by: o.by || 'block' })));
    return sub;
  }

  /** Take something out. to: up | down | left | right | fade | scale | blur */
  function exit(el, at, o = {}) {
    const to = o.to || 'fade';
    const v = { opacity: 0, duration: o.dur ?? 0.45, ease: o.ease || 'power2.in', stagger: o.stagger };
    const d = o.dist ?? 30;
    if (to === 'up') v.y = -d; else if (to === 'down') v.y = d; else if (to === 'left') v.x = -d; else if (to === 'right') v.x = d;
    else if (to === 'scale') v.scale = 0.9; else if (to === 'blur') v.filter = 'blur(12px)';
    return tl.to(list(el), v, T(at));
  }

  /** Springy scale-in for icons, chips, badges. */
  function pop(el, at = 0, o = {}) {
    return tl.fromTo(list(el), { opacity: 0, scale: o.from ?? 0.3 }, { opacity: 1, scale: 1, duration: o.dur ?? 0.55, ease: o.ease || 'back.out(2)', stagger: o.stagger ?? 0.07 }, T(at));
  }

  /** Generic property tween: move(el, at, { x, y, scale, rotation, opacity, dur, ease }) */
  function move(el, at, vars = {}) {
    const { dur, ...rest } = vars;
    return tl.to(list(el), { duration: dur ?? 0.8, ease: 'ink.inOut', ...rest }, T(at));
  }

  function fromTo(el, at, a, b) {
    const { dur, ...rest } = b;
    return tl.fromTo(list(el), a, { duration: dur ?? 0.8, ...rest }, T(at));
  }

  /** Brief emphasis. */
  function pulse(el, at, o = {}) {
    return tl.to(list(el), { scale: o.scale ?? 1.08, duration: o.dur ?? 0.22, ease: 'power2.out', yoyo: true, repeat: (o.times ?? 1) * 2 - 1, stagger: o.stagger }, T(at));
  }
  function shake(el, at, o = {}) {
    const a = o.amp ?? 10;
    return tl.to(list(el), { keyframes: { x: [0, -a, a, -a * 0.6, a * 0.6, 0] }, duration: o.dur ?? 0.45, ease: 'none' }, T(at));
  }

  /** Idle motion (deterministic function of time, runs for the whole scene): float(el, { amp, period, phase, rot }) */
  function float(el, o = {}) {
    list(el).forEach((e, i) => {
      const amp = o.amp ?? 10, period = o.period ?? 5, phase = (o.phase ?? 0) + i * 0.9, rot = o.rot ?? 0, ax = o.ampX ?? 0;
      const wrap = e;
      const [bx, by] = (wrap.style.translate || '0px 0px').split(' ');   // keep any anchor offset from place()
      ctx.onFrame((t) => {
        const a = (t / period) * Math.PI * 2 + phase;
        wrap.style.translate = `calc(${bx} + ${(Math.cos(a * 0.7) * ax).toFixed(2)}px) calc(${by || '0px'} + ${(Math.sin(a) * amp).toFixed(2)}px)`;
        if (rot) wrap.style.rotate = `${(Math.sin(a * 0.8) * rot).toFixed(2)}deg`;
      });
    });
  }
  function spin(el, o = {}) {
    const period = o.period ?? 20, dir = o.dir ?? 1;
    list(el).forEach((e) => ctx.onFrame((t) => { e.style.rotate = `${((t / period) * 360 * dir).toFixed(2)}deg`; }));
  }

  /** Typewriter. Types the element's existing text (or o.text). */
  function type(el, at = 0, o = {}) {
    const full = o.text ?? el.textContent;
    el.textContent = '';
    const span = h('span', { parent: el });
    const caret = o.caret === false ? null : h('span', { class: 'caret', parent: el });
    const st = { n: 0 };
    const dur = o.dur ?? Math.max(0.3, full.length / (o.cps ?? 30));
    const start = T(at);
    tl.to(st, { n: full.length, duration: dur, ease: 'none' }, start);
    if (o.sfx) for (let i = 0; i < dur; i += 0.09) ctx.sfx('tick', start + i, { gain: 0.35 });
    let last = -1;
    ctx.onFrame((t) => {
      const n = Math.round(st.n);
      if (n !== last) { span.textContent = full.slice(0, n); last = n; }
      if (caret) caret.style.opacity = t < start - 0.05 ? 0 : (t < start + dur + 0.05 || Math.floor(t * 2.2) % 2 === 0) && (o.caretStay !== false || t < start + dur + 1.2) ? 1 : 0;
    });
    return { start, end: start + dur, dur };
  }

  /** Count a number: count(el, at, { from, to, dur, decimals, prefix, suffix }) */
  function count(el, at = 0, o = {}) {
    const st = { v: o.from ?? 0 };
    const fmtN = (v) => (o.prefix || '') + v.toLocaleString('en-US', { minimumFractionDigits: o.decimals ?? 0, maximumFractionDigits: o.decimals ?? 0 }) + (o.suffix || '');
    el.textContent = fmtN(st.v);
    tl.to(st, { v: o.to ?? 100, duration: o.dur ?? 1.4, ease: o.ease || 'power2.out' }, T(at));
    let last = null;
    ctx.onFrame(() => { const txt = fmtN(st.v); if (txt !== last) { el.textContent = txt; last = txt; } });
  }

  // ---------------------------------------------------------------- stroke drawing
  function strokes(target) {
    if (target._inkStrokes) return target._inkStrokes;
    const geo = target.matches?.('path,line,polyline,polygon,circle,ellipse,rect') ? [target] : [...target.querySelectorAll('path,line,polyline,polygon,circle,ellipse,rect')];
    const out = [];
    for (const g of geo) {
      const cs = getComputedStyle(g);
      const hasStroke = cs.stroke && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0;
      if (!hasStroke) { out.push({ el: g, fill: true }); continue; }
      const d = g.tagName === 'path' ? g.getAttribute('d') || '' : '';
      const subs = d.match(/M[^M]+/g);
      if (subs && subs.length > 1 && !/m/.test(d)) {   // rough.js multi-stroke path → separate pen strokes
        for (const sd of subs) {
          const p = g.cloneNode(false);
          p.setAttribute('d', sd.trim());
          g.parentNode.insertBefore(p, g);
          out.push({ el: p, len: p.getTotalLength() });
        }
        g.remove();
      } else out.push({ el: g, len: g.getTotalLength() });
    }
    for (const o of out) if (!o.fill) { o.el.style.strokeDasharray = `${o.len + 2} ${o.len + 2}`; }
    target._inkStrokes = out;
    return out;
  }

  /**
   * Draw strokes like a pen. Works on anything SVG: kit.sketch shapes, icons, your own paths.
   * o.dur total seconds · o.together draw all strokes at once · o.sfx add pencil sound
   */
  function draw(target, at = 0, o = {}) {
    const start = T(at);
    for (const t of list(target)) if (!t || !t.isConnected) throw new Error('draw(): the SVG must be added to the scene before it can be drawn (pass { parent } or kit.add() it first)');
    const all = list(target).flatMap((t) => strokes(t));
    const lines = all.filter((x) => !x.fill);
    const total = lines.reduce((a, x) => a + x.len, 0) || 1;
    const dur = o.dur ?? Math.max(0.35, Math.min(1.6, total / 1400));
    let t = start;
    for (const x of lines) {
      const d = o.together ? dur : Math.max(0.03, dur * (x.len / total));
      tl.fromTo(x.el, { strokeDashoffset: x.len + 2 }, { strokeDashoffset: 0, duration: d, ease: o.together ? (o.ease || 'power2.inOut') : 'none' }, t);
      tl.fromTo(x.el, { opacity: 0 }, { opacity: 1, duration: 0.02, ease: 'none' }, t);
      if (!o.together) t += d;
    }
    const fills = all.filter((x) => x.fill).map((x) => x.el);
    if (fills.length) tl.fromTo(fills, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' }, start + dur * 0.6);
    if (o.sfx) ctx.sfx('draw', start, { gain: o.sfx === true ? 0.8 : o.sfx, opts: { dur: Math.max(0.25, dur) } });
    return { start, end: start + dur, dur };
  }

  /** Reverse of draw. */
  function erase(target, at, o = {}) {
    const all = list(target).flatMap((t) => strokes(t));
    return tl.to(all.map((x) => x.el), { opacity: 0, duration: o.dur ?? 0.35, ease: 'power1.in' }, T(at));
  }

  // ---------------------------------------------------------------- hand-drawn annotations
  /**
   * Annotate an element with a hand-drawn mark that follows it.
   * type: underline | highlight | circle | box | strike | bracket     (underline/highlight/strike follow wrapped lines)
   */
  function mark(el, at = 0, o = {}) {
    if (!el) throw new Error('mark(): element is missing (did the selector match?)');
    const type = o.type || 'underline';
    let host = el;
    if (getComputedStyle(el).display === 'inline') { host = el.parentElement; while (host !== root && getComputedStyle(host).display === 'inline') host = host.parentElement; }
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const lines = lineRects(el, host);
    if (!lines.length) throw new Error('mark(): target has no size — is it inside the scene and not display:none?');
    const x0 = Math.min(...lines.map((l) => l.x)), y0 = Math.min(...lines.map((l) => l.y));
    const x1 = Math.max(...lines.map((l) => l.x + l.w)), y1 = Math.max(...lines.map((l) => l.y + l.h));
    const w = x1 - x0, hh = y1 - y0, lh = lines[0].h;
    const svg = s('svg', { class: `mark mark-${type}`, style: 'position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none' });
    const rc = rough.svg(svg);
    const seed = (hashStr(ctx.id + (el.textContent || '') + type) % 9000) + 7;
    const color = col(o.color || 'a1');
    const sw = o.width ?? Math.max(4, Math.min(12, lh * 0.075));
    const pad = o.pad ?? Math.max(8, lh * 0.14);
    const R = { roughness: o.rough ?? 1.5, bowing: 1.2, seed, stroke: '#010101', strokeWidth: sw, disableMultiStroke: false };
    const g = s('g');
    if (type === 'underline') lines.forEach((l, i) => g.append(rc.line(l.x - 2, l.y + l.h * 0.95, l.x + l.w + 2, l.y + l.h * 0.95 - 2, { ...R, roughness: 1.8, seed: seed + i })));
    else if (type === 'strike') lines.forEach((l, i) => g.append(rc.line(l.x - 6, l.y + l.h * 0.56, l.x + l.w + 6, l.y + l.h * 0.52, { ...R, seed: seed + i })));
    else if (type === 'highlight') {
      lines.forEach((l, i) => g.append(rc.line(l.x + 4, l.y + l.h * 0.56, l.x + l.w - 4, l.y + l.h * 0.56, { ...R, strokeWidth: l.h * 0.7, roughness: 0.9, disableMultiStroke: true, seed: seed + i })));
      svg.style.zIndex = -1; host.style.isolation = 'isolate'; svg.style.opacity = o.opacity ?? 0.38;
    }
    else if (type === 'circle') g.append(rc.ellipse(x0 + w / 2, y0 + hh / 2, w + pad * 3.4, hh + pad * 2.6, { ...R, roughness: 1.1, curveFitting: 0.85 }));
    else if (type === 'box') g.append(rc.rectangle(x0 - pad, y0 - pad * 0.7, w + pad * 2, hh + pad * 1.4, { ...R, roughness: 1.4 }));
    else if (type === 'bracket') {
      g.append(rc.linearPath([[x0 - pad + 12, y0 - pad], [x0 - pad, y0 - pad], [x0 - pad, y1 + pad], [x0 - pad + 12, y1 + pad]], R), rc.linearPath([[x1 + pad - 12, y0 - pad], [x1 + pad, y0 - pad], [x1 + pad, y1 + pad], [x1 + pad - 12, y1 + pad]], R));
    } else throw new Error(`mark(): unknown type "${type}" (underline | highlight | circle | box | strike | bracket)`);
    for (const p of g.querySelectorAll('path')) { p.style.stroke = color; p.style.fill = 'none'; p.style.strokeLinecap = type === 'highlight' ? 'butt' : 'round'; }
    svg.append(g);
    host.append(svg);
    return draw(svg, at, { dur: o.dur ?? (type === 'circle' || type === 'box' ? 0.6 : 0.4 + 0.15 * (lines.length - 1)), sfx: o.sfx });
  }

  /** Move an element along an SVG path: follow(el, pathEl, at, { dur, rotate }) */
  function follow(el, path, at, o = {}) {
    return tl.to(el, { motionPath: { path, align: path, alignOrigin: [0.5, 0.5], autoRotate: !!o.rotate, start: o.start ?? 0, end: o.end ?? 1 }, duration: o.dur ?? 2, ease: o.ease || 'power1.inOut' }, T(at));
  }

  /** Crossfade one element for another in place. */
  function swap(a, b, at, o = {}) {
    exit(a, at, { to: o.to || 'up', dur: 0.35 });
    return reveal(b, T(at) + 0.25, { from: o.from || 'up', ...o });
  }

  void root;
  return { split, reveal, stagger, exit, pop, move, fromTo, pulse, shake, float, spin, type, count, draw, erase, mark, follow, swap };
}
