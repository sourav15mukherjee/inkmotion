// Hand-drawn vector layer built on rough.js. Every shape is deterministic (seeded) and can be animated with kit.draw().
import { s, col, hashStr } from './dom.js';

const STROKE = '#010101', FILL = '#020202';   // sentinels swapped for theme colours after rough generates paths

export function createSketch(ctx, o = {}) {
  const parent = o.parent || ctx.root;
  const w = o.w ?? ctx.W, hgt = o.h ?? ctx.H;
  const svg = s('svg', { class: 'sketch', width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}`, style: `position:absolute;left:${o.x ?? 0}px;top:${o.y ?? 0}px;overflow:visible;pointer-events:none;${o.z != null ? `z-index:${o.z};` : ''}` });
  parent.append(svg);
  const rc = rough.svg(svg);
  const base = { stroke: 'ink', width: 4, rough: 1.3, bow: 1, ...o };
  let n = 0;
  const seed0 = (hashStr(ctx.id + ':' + (o.seed ?? parent.childElementCount)) % 50000) + 11;

  function ro(opt = {}) {
    const m = { ...base, ...opt };
    const r = { stroke: m.stroke === 'none' ? 'none' : STROKE, strokeWidth: m.width, roughness: m.rough, bowing: m.bow, seed: seed0 + ++n * 13, disableMultiStroke: !!m.single, preserveVertices: !!m.tight };
    if (m.fill) {
      r.fill = FILL; r.fillStyle = m.fillStyle || 'hachure';
      r.fillWeight = m.fillWeight ?? Math.max(1.5, m.width * 0.55);
      r.hachureGap = m.gap ?? Math.max(8, m.width * 2.6);
      r.hachureAngle = m.angle ?? -41;
    }
    if (m.dash) { r.strokeLineDash = m.dash; }
    return { r, m };
  }
  function finish(g, m, into) {
    const sc = col(m.stroke), fc = col(m.fill);
    for (const p of g.querySelectorAll('path')) {
      const st = p.getAttribute('stroke'), fl = p.getAttribute('fill');
      if (st === STROKE) p.style.stroke = sc; else if (st === FILL) p.style.stroke = fc;
      if (fl === FILL) p.style.fill = fc; else if (fl === STROKE) p.style.fill = sc;
      p.style.strokeLinecap = 'round'; p.style.strokeLinejoin = 'round';
    }
    g.classList.add('sk');
    if (m.opacity != null) g.style.opacity = m.opacity;
    if (m.boil) g.setAttribute('filter', `url(#${m.boil === 'lg' ? 'ink-boil-lg' : 'ink-boil'})`);
    (into || svg).append(g);
    return g;
  }
  const mk = (fn) => (...args) => {
    const last = args[args.length - 1];
    const opt = last && typeof last === 'object' && !Array.isArray(last) ? args.pop() : {};
    const { r, m } = ro(opt);
    return finish(fn(r, m, ...args), m);
  };
  const group = (...parts) => { const g = s('g', { class: 'sk-group' }); svg.append(g); for (const p of parts.flat()) g.append(p); return g; };

  const api = {
    svg, group,
    line: mk((r, m, x1, y1, x2, y2) => rc.line(x1, y1, x2, y2, r)),
    rect: mk((r, m, x, y, w2, h2) => (m.r ? rc.path(roundRect(x, y, w2, h2, m.r), r) : rc.rectangle(x, y, w2, h2, r))),
    circle: mk((r, m, cx, cy, d) => rc.circle(cx, cy, d, r)),
    ellipse: mk((r, m, cx, cy, w2, h2) => rc.ellipse(cx, cy, w2, h2, r)),
    path: mk((r, m, d) => rc.path(d, r)),
    poly: mk((r, m, pts) => rc.polygon(pts, r)),
    polyline: mk((r, m, pts) => rc.linearPath(pts, r)),
    curve: mk((r, m, pts) => rc.curve(pts, r)),
    arc: mk((r, m, cx, cy, w2, h2, a0, a1) => rc.arc(cx, cy, w2, h2, a0, a1, false, r)),

    /** Arrow from (x1,y1) to (x2,y2). bend: -1..1 curvature · head: arrowhead size · both: heads on both ends */
    arrow(x1, y1, x2, y2, opt = {}) {
      const bend = opt.bend ?? 0.18, head = opt.head ?? 26;
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const cx = (x1 + x2) / 2 - (dy / len) * len * bend, cy = (y1 + y2) / 2 + (dx / len) * len * bend;
      const shaft = api.path(`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`, { ...opt, fill: null });
      const heads = [];
      const mkHead = (px, py, tx, ty) => {
        const a = Math.atan2(ty, tx), sp = 0.48;
        heads.push(api.polyline([[px - head * Math.cos(a - sp), py - head * Math.sin(a - sp)], [px, py], [px - head * Math.cos(a + sp), py - head * Math.sin(a + sp)]], { ...opt, fill: null, rough: Math.min(0.8, opt.rough ?? 0.8) }));
      };
      mkHead(x2, y2, x2 - cx, y2 - cy);
      if (opt.both) mkHead(x1, y1, x1 - cx, y1 - cy);
      return group(shaft, heads);
    },
    /** Wavy line from x1 to x2 at height y. */
    squiggle(x1, y, x2, opt = {}) {
      const waves = opt.waves ?? Math.max(2, Math.round(Math.abs(x2 - x1) / 60)), amp = opt.amp ?? 10;
      const pts = [];
      for (let i = 0; i <= waves * 2; i++) pts.push([x1 + ((x2 - x1) * i) / (waves * 2), y + (i % 2 ? -amp : amp)]);
      return api.curve(pts, { single: true, ...opt });
    },
    star(cx, cy, r, opt = {}) {
      const pts = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
      return api.poly(pts, opt);
    },
    /** Radiating "ta-da" lines around a point. */
    spark(cx, cy, r, opt = {}) {
      const rays = opt.rays ?? 8, inner = opt.inner ?? 0.45, a0 = opt.a0 ?? 0, sweep = opt.sweep ?? Math.PI * 2;
      const parts = [];
      for (let i = 0; i < rays; i++) {
        const a = a0 + (sweep * i) / (sweep >= Math.PI * 2 ? rays : rays - 1);
        parts.push(api.line(cx + Math.cos(a) * r * inner, cy + Math.sin(a) * r * inner, cx + Math.cos(a) * r, cy + Math.sin(a) * r, { single: true, ...opt }));
      }
      return group(parts);
    },
    check(x, y, size, opt = {}) { return api.polyline([[x, y + size * 0.55], [x + size * 0.36, y + size * 0.9], [x + size, y + size * 0.1]], { rough: 0.9, ...opt }); },
    cross(x, y, size, opt = {}) { return group(api.line(x, y, x + size, y + size, opt), api.line(x + size, y, x, y + size, opt)); },
    cloud(x, y, w2, opt = {}) {
      const h2 = w2 * 0.5;
      return api.path(`M ${x + w2 * 0.2} ${y + h2} C ${x - w2 * 0.05} ${y + h2}, ${x - w2 * 0.02} ${y + h2 * 0.45}, ${x + w2 * 0.22} ${y + h2 * 0.5} C ${x + w2 * 0.22} ${y + h2 * 0.05}, ${x + w2 * 0.62} ${y}, ${x + w2 * 0.68} ${y + h2 * 0.42} C ${x + w2 * 1.02} ${y + h2 * 0.35}, ${x + w2 * 1.05} ${y + h2}, ${x + w2 * 0.8} ${y + h2} Z`, opt);
    },
    /** Speech bubble. tail: 'bl' | 'br' | 'tl' | 'tr' | null */
    bubble(x, y, w2, h2, opt = {}) {
      const r = opt.r ?? Math.min(36, h2 / 3), t = opt.tail === undefined ? 'bl' : opt.tail, ts = opt.tailSize ?? 34;
      let d = `M ${x + r} ${y} H ${x + w2 - r} Q ${x + w2} ${y} ${x + w2} ${y + r} V ${y + h2 - r} Q ${x + w2} ${y + h2} ${x + w2 - r} ${y + h2}`;
      if (t === 'br') d += ` H ${x + w2 * 0.8} L ${x + w2 * 0.86} ${y + h2 + ts} L ${x + w2 * 0.68} ${y + h2}`;
      if (t === 'bl') d += ` H ${x + w2 * 0.32} L ${x + w2 * 0.14} ${y + h2 + ts} L ${x + w2 * 0.2} ${y + h2}`;
      d += ` H ${x + r} Q ${x} ${y + h2} ${x} ${y + h2 - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
      return api.path(d, opt);
    },
    /** Little person. (x, y) is the feet/base centre. kind: 'stick' | 'bust' · face: 'smile' | 'flat' | 'sad' | null */
    person(x, y, opt = {}) {
      const k = opt.scale ?? 1, kind = opt.kind || 'stick', parts = [];
      const o2 = { rough: 1, ...opt, fill: null };
      if (kind === 'bust') {
        const hy = y - 150 * k;
        parts.push(api.circle(x, hy, 84 * k, { ...o2, fill: opt.fill, fillStyle: opt.fillStyle || 'solid' }));
        parts.push(api.path(`M ${x - 82 * k} ${y} C ${x - 80 * k} ${y - 118 * k}, ${x + 80 * k} ${y - 118 * k}, ${x + 82 * k} ${y}`, o2));
        if (opt.face !== null) parts.push(face(x, hy, 84 * k, opt.face, o2));
      } else {
        const hy = y - 205 * k, hip = y - 86 * k, sh = y - 150 * k;
        parts.push(api.circle(x, hy, 62 * k, { ...o2, fill: opt.fill, fillStyle: opt.fillStyle || 'solid' }));
        parts.push(api.line(x, hy + 31 * k, x, hip, o2));
        const arms = opt.arms || 'down';
        if (arms === 'up') parts.push(api.polyline([[x - 58 * k, sh - 58 * k], [x, sh], [x + 58 * k, sh - 58 * k]], o2));
        else if (arms === 'wave') parts.push(api.polyline([[x - 54 * k, sh + 48 * k], [x, sh], [x + 60 * k, sh - 52 * k]], o2));
        else parts.push(api.polyline([[x - 54 * k, sh + 52 * k], [x, sh], [x + 54 * k, sh + 52 * k]], o2));
        parts.push(api.polyline([[x - 42 * k, y], [x, hip], [x + 42 * k, y]], o2));
        if (opt.face !== null) parts.push(face(x, hy, 62 * k, opt.face, o2));
      }
      return group(parts);
    },
  };

  function face(cx, cy, d, kind = 'smile', o2) {
    const e = d * 0.16, parts = [];
    const fo = { ...o2, width: Math.max(2.5, (o2.width ?? base.width) * 0.8), rough: 0.6, single: true };
    parts.push(api.line(cx - e, cy - d * 0.1, cx - e, cy - d * 0.02, fo), api.line(cx + e, cy - d * 0.1, cx + e, cy - d * 0.02, fo));
    const my = cy + d * 0.14, mw = d * 0.2;
    if (kind === 'flat') parts.push(api.line(cx - mw, my, cx + mw, my, fo));
    else if (kind === 'sad') parts.push(api.path(`M ${cx - mw} ${my + 5} Q ${cx} ${my - d * 0.12} ${cx + mw} ${my + 5}`, fo));
    else parts.push(api.path(`M ${cx - mw} ${my - 3} Q ${cx} ${my + d * 0.16} ${cx + mw} ${my - 3}`, fo));
    return group(parts);
  }
  return api;
}

function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  return `M ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} H ${x + r} Q ${x} ${y + h} ${x} ${y + h - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
}
