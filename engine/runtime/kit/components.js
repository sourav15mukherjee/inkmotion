// Ready-made motion-graphics pieces. Each returns DOM you can keep styling, plus small animation methods.
import { h, s, col, fmt, place } from './dom.js';
import { makeIcon } from './icons.js';

export function createComponents(ctx, A) {
  const { root, tl } = ctx;
  const attach = (el, o) => { (o.parent || root).append(el); place(el, o); if (o.style) Object.assign(el.style, o.style); if (o.class) el.classList.add(...String(o.class).split(/\s+/).filter(Boolean)); return el; };

  // ---------------------------------------------------------------- text
  function text(str, o = {}) {
    const el = h(o.tag || 'div', { class: `t ${o.kind ? 't-' + o.kind : ''}`, html: o.raw ? str : fmt(str) });
    if (o.size) el.style.fontSize = o.size + 'px';
    if (o.color) el.style.color = col(o.color);
    if (o.weight) el.style.fontWeight = o.weight;
    if (o.align) el.style.textAlign = o.align;
    if (o.font) el.style.fontFamily = `var(--font-${o.font})`;
    if (o.lh) el.style.lineHeight = o.lh;
    if (o.max) el.style.maxWidth = o.max + 'px';
    if (o.nowrap) el.style.whiteSpace = 'nowrap';
    return attach(el, o);
  }
  const kind = (k) => (str, o = {}) => text(str, { kind: k, ...o });

  /** Thumbnail / poster type: heavy display text with a thick outline and a drop shadow so it reads at 320 px wide.
   *  o: size (170) color outline (#0b0d14) stroke (px) bg (slab colour token) tilt (deg) pad. */
  function punch(str, o = {}) {
    const size = o.size ?? 170;
    const el = text(str, { weight: 900, font: 'display', lh: 0.95, nowrap: o.nowrap ?? true, ...o, size });
    const outline = col(o.outline || '#0b0d14');
    const sw = o.stroke ?? Math.max(4, size * 0.055);
    el.style.letterSpacing = '-0.02em';
    el.style.webkitTextStroke = `${sw}px ${outline}`;
    el.style.paintOrder = 'stroke fill';
    el.style.textShadow = `0 ${Math.round(size * 0.06)}px 0 ${outline}, 0 ${Math.round(size * 0.12)}px ${Math.round(size * 0.3)}px rgba(0,0,0,.45)`;
    if (o.bg) {
      el.style.background = col(o.bg);
      el.style.padding = o.pad ?? `${Math.round(size * 0.08)}px ${Math.round(size * 0.18)}px ${Math.round(size * 0.12)}px`;
      el.style.borderRadius = `${Math.round(size * 0.12)}px`;
      el.style.webkitTextStroke = '0';
      el.style.textShadow = 'none';
      el.style.boxShadow = `0 ${Math.round(size * 0.07)}px 0 ${outline}, 0 ${Math.round(size * 0.14)}px ${Math.round(size * 0.35)}px rgba(0,0,0,.4)`;
    }
    if (o.tilt) el.style.rotate = `${o.tilt}deg`;
    return el;
  }

  function icon(name, o = {}) {
    const svg = makeIcon(name, { size: o.size ?? 64, width: o.width ?? (o.size > 120 ? 1.3 : 1.75) });
    svg.style.color = col(o.color || 'ink');
    if (o.rough) svg.setAttribute('filter', 'url(#ink-rough)');
    if (o.boil) svg.setAttribute('filter', 'url(#ink-boil)');
    return attach(svg, o);
  }

  // ---------------------------------------------------------------- layout
  function box(o = {}) { return attach(h('div', { class: 'box' }), o); }
  function flex(dir) {
    return (o = {}) => {
      const el = h('div', { class: `flex flex-${dir}`, style: { display: 'flex', flexDirection: dir === 'row' ? 'row' : 'column', gap: (o.gap ?? 24) + 'px', alignItems: o.align || (dir === 'row' ? 'center' : 'flex-start'), justifyContent: o.justify || 'flex-start', flexWrap: o.wrap ? 'wrap' : 'nowrap' } });
      return attach(el, o);
    };
  }
  /** Full-stage flex container, centred by default — the easiest way to lay out a simple scene. */
  function center(o = {}) {
    const el = h('div', { class: 'center', style: { position: 'absolute', inset: 0, display: 'flex', flexDirection: o.dir || 'column', alignItems: o.align || 'center', justifyContent: o.justify || 'center', gap: (o.gap ?? 28) + 'px', padding: `${o.padY ?? 110}px ${o.padX ?? 150}px`, textAlign: o.textAlign || (o.align && o.align !== 'center' ? 'left' : 'center') } });
    (o.parent || root).append(el);
    return el;
  }
  function grid(o = {}) {
    const el = h('div', { class: 'grid', style: { display: 'grid', gridTemplateColumns: typeof o.cols === 'number' ? `repeat(${o.cols}, 1fr)` : o.cols || 'repeat(3, 1fr)', gap: (o.gap ?? 28) + 'px', alignItems: o.align || 'stretch' } });
    return attach(el, o);
  }

  // ---------------------------------------------------------------- surfaces
  /** card({ x, y, w, h, title, body, icon, accent, kicker }) → element (el.titleEl, el.bodyEl, el.iconEl) */
  function card(o = {}) {
    const el = h('div', { class: 'card' });
    if (o.accent) el.style.setProperty('--accent', col(o.accent));
    if (o.pad != null) el.style.padding = o.pad + 'px';
    attach(el, o);
    if (o.icon) { el.iconEl = h('div', { class: 'card-icon', parent: el }); el.iconEl.append(makeIcon(o.icon, { size: o.iconSize ?? 44, width: 2 })); }
    if (o.kicker) el.kickerEl = h('div', { class: 'card-kicker', html: fmt(o.kicker), parent: el });
    if (o.title) el.titleEl = h('div', { class: 'card-title', html: fmt(o.title), parent: el });
    if (o.body) el.bodyEl = h('div', { class: 'card-body', html: fmt(o.body), parent: el });
    return el;
  }
  /** chip('Label', { icon, color, solid }) — pill tag */
  function chip(label, o = {}) {
    const el = h('div', { class: `chip${o.solid ? ' chip-solid' : ''}${o.big ? ' chip-big' : ''}` });
    if (o.color) el.style.setProperty('--accent', col(o.color));
    if (o.icon) el.append(makeIcon(o.icon, { size: o.big ? 34 : 26, width: 2.2 }));
    else if (o.dot !== false) el.append(h('i', { class: 'chip-dot' }));
    el.append(h('span', { html: fmt(label) }));
    return attach(el, o);
  }
  /** window({ x, y, w, h, title, kind: 'browser' | 'app' | 'terminal' }) → el (el.body is the content area) */
  function windowFrame(o = {}) {
    const el = h('div', { class: `win win-${o.kind || 'app'}` });
    const bar = h('div', { class: 'win-bar', parent: el }, h('i'), h('i'), h('i'));
    if (o.title) h('div', { class: 'win-title', text: o.title, parent: bar });
    el.body = h('div', { class: 'win-body', parent: el });
    if (o.pad != null) el.body.style.padding = o.pad + 'px';
    return attach(el, o);
  }
  /** Chat bubble: bubble('text', { who: 'me' | 'ai', parent }) */
  function bubble(str, o = {}) {
    const el = h('div', { class: `bubble bubble-${o.who || 'ai'}` }, h('div', { class: 'bubble-text', html: fmt(str) }));
    el.textEl = el.firstChild;
    return attach(el, o);
  }
  function quote(str, o = {}) {
    const el = h('figure', { class: 'quote' }, h('div', { class: 'quote-mark', text: '“' }), h('blockquote', { html: fmt(str) }), o.by ? h('figcaption', { text: o.by }) : null);
    return attach(el, o);
  }
  /** Big stat: stat({ value: 73, suffix: '%', label }) → el; el.count(at) animates the number */
  function stat(o = {}) {
    const num = h('div', { class: 'stat-num' });
    const el = h('div', { class: 'stat' }, num, o.label ? h('div', { class: 'stat-label', html: fmt(o.label) }) : null);
    if (o.color) num.style.color = col(o.color);
    num.textContent = (o.prefix || '') + (o.value ?? 0).toLocaleString('en-US') + (o.suffix || '');
    attach(el, o);
    el.numEl = num;
    el.count = (at, c = {}) => A.count(num, at, { from: o.from ?? 0, to: o.value, prefix: o.prefix, suffix: o.suffix, decimals: o.decimals, ...c });
    return el;
  }
  /** checklist({ items: ['a','b'] }) → el; el.items[i]; el.check(i, at) draws the tick */
  function checklist(o = {}) {
    const el = h('div', { class: 'checklist' });
    attach(el, o);
    el.items = (o.items || []).map((it) => {
      const row = h('div', { class: 'check-row', parent: el });
      const boxEl = h('div', { class: 'check-box', parent: row });
      const svg = s('svg', { viewBox: '0 0 40 40', width: 40, height: 40 }, s('path', { d: 'M8 21 L17 30 L33 10', fill: 'none', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      svg.firstChild.style.stroke = 'var(--accent, var(--a3))';
      boxEl.append(svg);
      row.labelEl = h('div', { class: 'check-label', html: fmt(it), parent: row });
      row.tick = svg;
      gsap.set(svg, { opacity: 0 });   // hidden until check() is called
      return row;
    });
    el.check = (i, at) => {
      const r = el.items[i];
      if (!r) throw new Error(`checklist.check(${i}): there are only ${el.items.length} items`);
      tl.fromTo(r.tick, { opacity: 0 }, { opacity: 1, duration: 0.02, ease: 'none' }, at);
      tl.fromTo(r.tick.firstChild, { strokeDashoffset: 60, strokeDasharray: '60 60' }, { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, at);
      tl.fromTo(r.querySelector('.check-box'), { scale: 1 }, { scale: 1.18, duration: 0.14, yoyo: true, repeat: 1, ease: 'power2.out' }, at);
    };
    return el;
  }
  /** Mouse pointer: const c = cursor({ x, y }); c.to(at, x, y); c.click(at) */
  function cursor(o = {}) {
    const el = h('div', { class: 'cursor', html: '<svg width="44" height="44" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L10 19z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg><i></i>' });
    attach(el, { ...o, x: o.x ?? 0, y: o.y ?? 0 });
    el.style.zIndex = 50;
    el.to = (at, x, y, dur = 0.8) => tl.to(el, { left: x, top: y, duration: dur, ease: 'power3.inOut' }, at);
    el.click = (at) => {
      tl.fromTo(el.querySelector('i'), { scale: 0, opacity: 0.7 }, { scale: 1, opacity: 0, duration: 0.5, ease: 'power2.out' }, at);
      tl.to(el.querySelector('svg'), { scale: 0.82, duration: 0.09, yoyo: true, repeat: 1, transformOrigin: '20% 15%' }, at);
      ctx.sfx('tick', at, { gain: 0.8 });
    };
    return el;
  }

  // ---------------------------------------------------------------- charts
  /** bars({ x, y, w, h, data: [{ label, value, color, display }], max }) → el; el.grow(at, { stagger }) */
  function bars(o = {}) {
    const data = o.data || [];
    const max = o.max ?? Math.max(...data.map((d) => d.value), 1);
    const el = h('div', { class: 'bars' });
    attach(el, { ...o, w: o.w ?? 800, h: o.h ?? 420 });
    el.cols = data.map((d) => {
      const colEl = h('div', { class: 'bar-col', parent: el });
      const val = h('div', { class: 'bar-val', text: d.display ?? String(d.value), parent: colEl });
      const track = h('div', { class: 'bar-track', parent: colEl });
      const bar = h('div', { class: 'bar', parent: track, style: { height: `${(d.value / max) * 100}%`, background: col(d.color || 'a4') } });
      const lab = h('div', { class: 'bar-label', html: fmt(d.label || ''), parent: colEl });
      return { el: colEl, bar, val, lab, d };
    });
    el.grow = (at, g = {}) => {
      el.cols.forEach((c, i) => {
        const t = at + i * (g.stagger ?? 0.12);
        tl.fromTo(c.bar, { scaleY: 0 }, { scaleY: 1, transformOrigin: '50% 100%', duration: g.dur ?? 0.9, ease: 'ink.out' }, t);
        tl.fromTo([c.val, c.lab], { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5 }, t + 0.25);
      });
    };
    return el;
  }

  function smoothPath(pts) {
    if (pts.length < 3) return 'M ' + pts.map((p) => p.join(' ')).join(' L ');
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const k = 0.18;
      d += ` C ${p1[0] + (p2[0] - p0[0]) * k} ${p1[1] + (p2[1] - p0[1]) * k}, ${p2[0] - (p3[0] - p1[0]) * k} ${p2[1] - (p3[1] - p1[1]) * k}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  }
  /**
   * lineChart({ x, y, w, h, series: [{ values: [..], color, area, label }], yMax, xLabels, grid })
   * → el; el.draw(at, { dur, stagger }); el.point(seriesIndex, valueIndex) → {x, y} in scene coordinates
   */
  function lineChart(o = {}) {
    const W = o.w ?? 900, H = o.h ?? 460, pad = { l: 8, r: 24, t: 20, b: o.xLabels ? 54 : 12 };
    const series = o.series || [];
    const yMax = o.yMax ?? Math.max(...series.flatMap((x) => x.values)) * 1.1;
    const yMin = o.yMin ?? 0;
    const el = h('div', { class: 'linechart' });
    attach(el, { ...o, w: W, h: H });
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, style: 'overflow:visible' });
    el.append(svg);
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    if (o.grid !== false) for (let i = 0; i <= 4; i++) svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: pad.t + (ih * i) / 4, y2: pad.t + (ih * i) / 4, class: 'chart-grid' }));
    el.labels = (o.xLabels || []).map((lab, i, arr) => {
      const t = s('text', { x: pad.l + (iw * i) / Math.max(1, arr.length - 1), y: H - 10, class: 'chart-xlabel', 'text-anchor': i === 0 ? 'start' : i === arr.length - 1 ? 'end' : 'middle' });
      t.textContent = lab; svg.append(t); return t;
    });
    el.series = series.map((sr, si) => {
      const pts = sr.values.map((v, i) => [pad.l + (iw * i) / Math.max(1, sr.values.length - 1), pad.t + ih - ((v - yMin) / (yMax - yMin)) * ih]);
      const d = sr.smooth === false ? 'M ' + pts.map((p) => p.join(' ')).join(' L ') : smoothPath(pts);
      const c = col(sr.color || ['a4', 'a3', 'a1', 'a2', 'a5'][si % 5]);
      let area = null;
      if (sr.area) {
        const id = `lg-${ctx.id}-${si}-${Math.round(W)}`;
        const grad = s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: '0%', 'stop-opacity': 0.34 }), s('stop', { offset: '100%', 'stop-opacity': 0 }));
        grad.querySelectorAll('stop').forEach((st) => (st.style.stopColor = c));
        svg.append(s('defs', grad));
        area = s('path', { d: `${d} L ${pts[pts.length - 1][0]} ${pad.t + ih} L ${pts[0][0]} ${pad.t + ih} Z`, fill: `url(#${id})`, stroke: 'none' });
        svg.append(area);
      }
      const path = s('path', { d, fill: 'none', 'stroke-width': sr.width ?? 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      path.style.stroke = c;
      if (sr.dash) path.setAttribute('stroke-dasharray', sr.dash);
      svg.append(path);
      const last = pts[pts.length - 1];
      const dot = s('circle', { cx: last[0], cy: last[1], r: (sr.width ?? 6) * 1.5 });
      dot.style.fill = c;
      svg.append(dot);
      let label = null;
      if (sr.label) { label = s('text', { x: last[0] - 14, y: last[1] - 22, class: 'chart-series-label', 'text-anchor': 'end' }); label.textContent = sr.label; label.style.fill = c; svg.append(label); }
      return { path, area, dot, label, pts, dashed: !!sr.dash };
    });
    el.point = (si, i) => ({ x: (o.x ?? 0) + el.series[si].pts[i][0], y: (o.y ?? 0) + el.series[si].pts[i][1] });
    el.draw = (at, g = {}) => {
      el.series.forEach((sr, i) => {
        const t = at + i * (g.stagger ?? 0.35), dur = g.dur ?? 1.6;
        if (sr.dashed) tl.fromTo(sr.path, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(-20% -5% -20% 0)', duration: dur, ease: 'power2.inOut' }, t);
        else { const len = sr.path.getTotalLength(); sr.path.style.strokeDasharray = `${len + 2} ${len + 2}`; tl.fromTo(sr.path, { strokeDashoffset: len + 2, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: dur, ease: 'power2.inOut' }, t); }
        if (sr.area) tl.fromTo(sr.area, { opacity: 0 }, { opacity: 1, duration: dur * 0.8, ease: 'power1.inOut' }, t + dur * 0.35);
        tl.fromTo(sr.dot, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.45, ease: 'back.out(3)' }, t + dur - 0.1);
        if (sr.label) tl.fromTo(sr.label, { opacity: 0 }, { opacity: 1, duration: 0.4 }, t + dur);
      });
      if (el.labels.length) tl.fromTo(el.labels, { opacity: 0 }, { opacity: 1, duration: 0.5, stagger: 0.05 }, at);
    };
    return el;
  }

  /** donut({ x, y, size, value: 0..1, color, thickness, label }) → el; el.fill(at, { dur }) */
  function donut(o = {}) {
    const size = o.size ?? 280, th = o.thickness ?? size * 0.12, r = (size - th) / 2, C = 2 * Math.PI * r;
    const el = h('div', { class: 'donut', style: { width: size + 'px', height: size + 'px' } });
    attach(el, o);
    const svg = s('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, style: 'transform:rotate(-90deg)' });
    const track = s('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': th, class: 'donut-track' });
    const arc = s('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': th, 'stroke-linecap': 'round', 'stroke-dasharray': `${C} ${C}` });
    arc.style.stroke = col(o.color || 'a3');
    svg.append(track, arc); el.append(svg);
    const lab = h('div', { class: 'donut-label', parent: el, style: { fontSize: size * 0.24 + 'px' } });
    lab.textContent = Math.round((o.value ?? 0) * 100) + '%';
    if (o.label) h('div', { class: 'donut-sub', html: fmt(o.label), parent: el });
    el.fill = (at, g = {}) => {
      tl.fromTo(arc, { strokeDashoffset: C }, { strokeDashoffset: C * (1 - (o.value ?? 0)), duration: g.dur ?? 1.3, ease: 'power3.inOut' }, at);
      A.count(lab, at, { from: 0, to: (o.value ?? 0) * 100, suffix: '%', dur: g.dur ?? 1.3, ease: 'power3.inOut' });
    };
    gsap.set(arc, { strokeDashoffset: C });
    return el;
  }

  /** funnel({ x, y, w, h, stages: [{ label, value, color, display }] }) → el; el.in(at) */
  function funnel(o = {}) {
    const W = o.w ?? 700, H = o.h ?? 520, st = o.stages || [], gap = o.gap ?? 12;
    const max = Math.max(...st.map((x) => x.value), 1);
    const el = h('div', { class: 'funnel' });
    attach(el, { ...o, w: W, h: H });
    const rowH = (H - gap * (st.length - 1)) / st.length;
    el.rows = st.map((x, i) => {
      const w1 = Math.max(0.16, x.value / max) * W, w2 = Math.max(0.16, (st[i + 1]?.value ?? x.value * 0.7) / max) * W;
      const row = h('div', { class: 'funnel-row', parent: el, style: { top: i * (rowH + gap) + 'px', height: rowH + 'px', clipPath: `polygon(${(W - w1) / 2}px 0, ${(W + w1) / 2}px 0, ${(W + w2) / 2}px 100%, ${(W - w2) / 2}px 100%)`, background: col(x.color || ['a4', 'a5', 'a2', 'a1', 'a3'][i % 5]) } });
      h('div', { class: 'funnel-label', parent: row, html: `<b>${fmt(x.label)}</b>${x.display ? `<span>${fmt(x.display)}</span>` : ''}` });
      return row;
    });
    el.in = (at, g = {}) => tl.fromTo(el.rows, { opacity: 0, y: -30, scaleX: 0.7 }, { opacity: 1, y: 0, scaleX: 1, duration: 0.6, stagger: g.stagger ?? 0.16, ease: 'back.out(1.4)' }, at);
    return el;
  }

  /**
   * Flywheel / loop: loop({ cx, cy, r, items: [{ label, icon, color }] })
   * → el; el.nodes[i]; el.in(at, { stagger }); el.turn(at, { turns, dur }) spins the ring once.
   */
  function loop(o = {}) {
    const r = o.r ?? 280, items = o.items || [], n = items.length, size = r * 2 + 320;
    const el = h('div', { class: 'loop', style: { width: size + 'px', height: size + 'px' } });
    attach(el, { x: (o.cx ?? ctx.W / 2) - size / 2, y: (o.cy ?? ctx.H / 2) - size / 2, parent: o.parent });
    const svg = s('svg', { width: size, height: size, viewBox: `${-size / 2} ${-size / 2} ${size} ${size}`, style: 'position:absolute;inset:0;overflow:visible' });
    el.append(svg);
    const ring = s('g'); svg.append(ring);
    el.arcs = items.map((it, i) => {
      const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.34, a1 = -Math.PI / 2 + ((i + 1) / n) * Math.PI * 2 - 0.34;
      const p0 = [Math.cos(a0) * r, Math.sin(a0) * r], p1 = [Math.cos(a1) * r, Math.sin(a1) * r];
      const arc = s('path', { d: `M ${p0[0]} ${p0[1]} A ${r} ${r} 0 0 1 ${p1[0]} ${p1[1]}`, fill: 'none', 'stroke-width': o.width ?? 6, 'stroke-linecap': 'round' });
      arc.style.stroke = col(it.color || 'a1');
      const ta = a1 + Math.PI / 2, hs = 20;
      const head = s('path', { d: `M ${p1[0] - Math.cos(ta - 0.5) * hs} ${p1[1] - Math.sin(ta - 0.5) * hs} L ${p1[0]} ${p1[1]} L ${p1[0] - Math.cos(ta + 0.5) * hs} ${p1[1] - Math.sin(ta + 0.5) * hs}`, fill: 'none', 'stroke-width': o.width ?? 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      head.style.stroke = col(it.color || 'a1');
      ring.append(arc, head);
      return { arc, head };
    });
    el.nodes = items.map((it, i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      const node = h('div', { class: 'loop-node', parent: el, style: { left: size / 2 + Math.cos(a) * r + 'px', top: size / 2 + Math.sin(a) * r + 'px' } });
      node.style.setProperty('--accent', col(it.color || 'a1'));
      const disc = h('div', { class: 'loop-disc', parent: node });
      if (it.icon) disc.append(makeIcon(it.icon, { size: o.iconSize ?? 46, width: 2 }));
      else disc.append(h('b', { text: String(i + 1) }));
      const lab = h('div', { class: 'loop-label', html: fmt(it.label || ''), parent: node });
      const side = Math.cos(a) > 0.3 ? 'r' : Math.cos(a) < -0.3 ? 'l' : Math.sin(a) < 0 ? 't' : 'b';
      lab.classList.add('loop-label-' + side);
      node.disc = disc; node.labelEl = lab;
      return node;
    });
    el.ring = ring;
    el.in = (at, g = {}) => {
      const st = g.stagger ?? 0.5;
      el.nodes.forEach((nd, i) => {
        tl.fromTo(nd.disc, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.55, ease: 'back.out(2)' }, at + i * st);
        tl.fromTo(nd.labelEl, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.45 }, at + i * st + 0.15);
        const { arc, head } = el.arcs[i];
        const len = arc.getTotalLength();
        arc.style.strokeDasharray = `${len + 2} ${len + 2}`;
        tl.fromTo(arc, { strokeDashoffset: len + 2, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: Math.min(0.6, st * 0.9), ease: 'power2.inOut' }, at + i * st + 0.3);
        tl.fromTo(head, { opacity: 0 }, { opacity: 1, duration: 0.15 }, at + i * st + 0.3 + Math.min(0.6, st * 0.9) - 0.08);
      });
    };
    el.turn = (at, g = {}) => tl.to(ring, { rotation: `+=${360 * (g.turns ?? 1)}`, svgOrigin: '0 0', duration: g.dur ?? 3, ease: g.ease || 'power2.inOut' }, at);
    return el;
  }

  return {
    text, title: kind('title'), h2: kind('h2'), h3: kind('h3'), body: kind('body'), label: kind('label'), kicker: kind('kicker'),
    hand: kind('hand'), mono: kind('mono'), mega: kind('mega'), punch,
    icon, box, row: flex('row'), col: flex('col'), center, grid,
    card, chip, window: windowFrame, bubble, quote, stat, checklist, cursor,
    bars, lineChart, donut, funnel, loop,
  };
}
