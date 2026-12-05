// Atmosphere: backgrounds, particles, bursts, camera, spotlight. All motion is a pure function of time.
import { h, col, rng, hashStr, layoutBox } from './dom.js';

export function createFx(ctx) {
  const { root, tl, W, H } = ctx;

  /**
   * Scene background. Call first.
   *  kind: 'aurora' (drifting colour glows) | 'grid' | 'dots' | 'paper' (ruled/dotted paper) | 'spot' (single glow) | 'plain'
   *  colors: accent tokens for glows · vignette: true/false
   */
  function bg(kind = 'aurora', o = {}) {
    const el = h('div', { class: `bg bg-${kind}` });
    root.prepend(el);
    const colors = o.colors || ['a5', 'a4', 'a2'];
    if (kind === 'aurora' || kind === 'spot') {
      const blobs = (kind === 'spot' ? [colors[0]] : colors).map((c, i) => {
        const size = o.size ?? (kind === 'spot' ? 1700 : 1500);
        const b = h('div', { class: 'bg-blob', parent: el, style: { width: size + 'px', height: size + 'px', background: `radial-gradient(closest-side, ${col(c)} 0%, color-mix(in srgb, ${col(c)} 62%, transparent) 30%, color-mix(in srgb, ${col(c)} 24%, transparent) 62%, color-mix(in srgb, ${col(c)} 6%, transparent) 84%, transparent 100%)`, opacity: o.strength ?? (kind === 'spot' ? 0.34 : 0.3) } });
        return { b, i, size };
      });
      const seed = hashStr(ctx.id) % 100;
      const pos = o.at || [[0.18, 0.2], [0.85, 0.3], [0.5, 0.95], [0.1, 0.9]];
      ctx.onFrame((t) => {
        for (const { b, i, size } of blobs) {
          const [px, py] = kind === 'spot' ? (o.at?.[0] || [0.5, 0.45]) : pos[i % pos.length];
          const a = t * 0.13 + i * 2.1 + seed;
          const x = px * W + Math.cos(a) * 130 - size / 2, y = py * H + Math.sin(a * 1.3) * 90 - size / 2;
          b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1 + Math.sin(a * 0.7) * 0.08).toFixed(3)})`;
        }
      });
    }
    if (kind === 'grid' || kind === 'dots' || o.grid) {
      const g = h('div', { class: `bg-pattern bg-pattern-${kind === 'dots' || o.grid === 'dots' ? 'dots' : 'grid'}`, parent: el });
      if (o.drift !== false) ctx.onFrame((t) => { g.style.backgroundPosition = `${(t * 6).toFixed(2)}px ${(t * 4).toFixed(2)}px`; });
    }
    if (kind === 'paper') h('div', { class: `bg-pattern bg-pattern-${o.lines === 'ruled' ? 'ruled' : 'paperdots'}`, parent: el });
    if (o.vignette !== false) h('div', { class: 'bg-vignette', parent: el });
    return el;
  }

  /**
   * Ambient particles on a canvas.  kind: 'dust' (slow drifting motes) | 'rise' (floating up) | 'stars' (twinkle) | 'snow'
   */
  function particles(o = {}) {
    const kind = o.kind || 'dust', count = o.count ?? 60;
    const cv = h('canvas', { class: 'particles', width: W, height: H, style: 'position:absolute;inset:0;pointer-events:none' });
    if (o.z != null) cv.style.zIndex = o.z;
    if (o.behind) root.insertBefore(cv, root.querySelector(':scope > :not(.bg)'));
    else (o.parent || root).append(cv);
    const g = cv.getContext('2d');
    const r = rng(hashStr(ctx.id + kind) + (o.seed ?? 0));
    const color = getComputedStyle(root).getPropertyValue(`--${o.color || 'ink'}`).trim() || '#fff';
    const ps = Array.from({ length: count }, () => ({ x: r() * W, y: r() * H, s: (o.size ?? 3) * (0.4 + r() * 1.2), v: 0.3 + r(), ph: r() * 6.28, a: 0.15 + r() * 0.5 }));
    ctx.onFrame((t) => {
      g.clearRect(0, 0, W, H);
      g.fillStyle = color;
      for (const p of ps) {
        let x = p.x, y = p.y, a = p.a;
        if (kind === 'rise') { y = (((p.y - t * 34 * p.v) % (H + 40)) + H + 40) % (H + 40) - 20; x += Math.sin(t * 0.6 + p.ph) * 22; }
        else if (kind === 'snow') { y = ((p.y + t * 40 * p.v) % (H + 40)) - 20; x += Math.sin(t * 0.5 + p.ph) * 30; }
        else if (kind === 'stars') { a *= 0.5 + 0.5 * Math.sin(t * (0.8 + p.v) + p.ph); }
        else { x += Math.sin(t * 0.22 * p.v + p.ph) * 40; y += Math.cos(t * 0.18 * p.v + p.ph) * 30; a *= 0.7 + 0.3 * Math.sin(t * 0.7 + p.ph); }
        g.globalAlpha = a * (o.opacity ?? 1);
        g.beginPath(); g.arc(x, y, p.s, 0, 6.2832); g.fill();
      }
    });
    return cv;
  }

  /** Confetti / spark burst from a point at a moment: burst(x, y, at, { count, colors, power, kind: 'confetti' | 'sparks' }) */
  function burst(x, y, at, o = {}) {
    const count = o.count ?? 46, power = o.power ?? 620, life = o.life ?? 1.7, kind = o.kind || 'confetti';
    const cv = h('canvas', { class: 'burst', width: W, height: H, style: 'position:absolute;inset:0;pointer-events:none;z-index:40' });
    root.append(cv);
    const g = cv.getContext('2d');
    const r = rng(hashStr(ctx.id + 'burst' + x + y + at));
    const cs = getComputedStyle(root);
    const colors = (o.colors || ['a1', 'a2', 'a3', 'a4', 'a5']).map((c) => cs.getPropertyValue(`--${c}`).trim() || c);
    const ps = Array.from({ length: count }, () => {
      const a = (o.angle ?? -Math.PI / 2) + (r() - 0.5) * (o.spread ?? Math.PI * 1.5), v = power * (0.35 + r() * 0.75);
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: colors[Math.floor(r() * colors.length)], w: 8 + r() * 12, hh: 5 + r() * 7, rot: r() * 6.28, vr: (r() - 0.5) * 14 };
    });
    let cleared = true;
    ctx.onFrame((t) => {
      const dt = t - at;
      if (dt < 0 || dt > life) { if (!cleared) { g.clearRect(0, 0, W, H); cleared = true; } return; }
      cleared = false;
      g.clearRect(0, 0, W, H);
      const drag = 1.6, k = (1 - Math.exp(-drag * dt)) / drag;
      for (const p of ps) {
        const px = x + p.vx * k, py = y + p.vy * k + (kind === 'confetti' ? 420 : 160) * dt * dt;
        g.globalAlpha = Math.max(0, 1 - Math.pow(dt / life, 2.5));
        g.fillStyle = p.c;
        g.save(); g.translate(px, py); g.rotate(p.rot + p.vr * dt);
        if (kind === 'confetti') g.fillRect(-p.w / 2, -p.hh / 2, p.w, p.hh * Math.abs(Math.cos(dt * 6 + p.rot)) + 1);
        else { g.beginPath(); g.arc(0, 0, p.hh * 0.5 * (1 - dt / life) + 1, 0, 6.2832); g.fill(); }
        g.restore();
      }
    });
    if (o.sfx !== false) ctx.sfx('pop', at, { gain: 0.9 });
    return cv;
  }

  /**
   * Camera over a "world" element (make one with kit.box({ x:0, y:0, w:1920, h:1080 }) and put the scene inside).
   *  cam.to(at, { x, y, scale, dur })   — centre the view on world point (x, y) at a zoom
   *  cam.focus(el, at, { scale, dur })  — centre on an element
   *  cam.reset(at)
   */
  function camera(world) {
    world.style.transformOrigin = '0 0';
    world.style.willChange = 'transform';
    const api = {
      to(at, { x = W / 2, y = H / 2, scale = 1, dur = 1.2, ease = 'ink.inOut' } = {}) {
        return tl.to(world, { x: W / 2 - x * scale, y: H / 2 - y * scale, scale, duration: dur, ease }, at);
      },
      focus(el, at, o = {}) {
        const b = layoutBox(el, world);
        return api.to(at, { x: b.cx + (o.dx ?? 0), y: b.cy + (o.dy ?? 0), scale: o.scale ?? 1.6, dur: o.dur, ease: o.ease });
      },
      reset(at, o = {}) { return api.to(at, { ...o }); },
      /** slow constant push-in for the whole scene (Ken Burns) */
      drift({ from = 1, to = 1.06, x = W / 2, y = H / 2 } = {}) {
        return tl.fromTo(world, { scale: from, x: W / 2 - x * from, y: H / 2 - y * from }, { scale: to, x: W / 2 - x * to, y: H / 2 - y * to, duration: ctx.dur, ease: 'none' }, 0);
      },
    };
    return api;
  }

  /** Dim everything except a circle: const sp = spotlight(); sp.on(at, { x, y, r }); sp.move(at, {...}); sp.off(at) */
  function spotlight(o = {}) {
    const el = h('div', { class: 'spotlight', parent: root, style: { position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0, zIndex: o.z ?? 30 } });
    const st = { x: W / 2, y: H / 2, r: 300 };
    const dark = o.dark ?? 0.72;
    ctx.onFrame(() => { el.style.background = `radial-gradient(circle at ${st.x.toFixed(1)}px ${st.y.toFixed(1)}px, transparent ${Math.max(0, st.r - 40).toFixed(1)}px, rgba(0,0,0,${dark}) ${(st.r + 90).toFixed(1)}px)`; });
    return {
      el,
      on(at, p = {}) { tl.set(st, { x: p.x ?? W / 2, y: p.y ?? H / 2, r: p.r ?? 300 }, Math.max(0, at - 0.001)); return tl.to(el, { opacity: 1, duration: p.dur ?? 0.6 }, at); },
      move(at, p = {}) { return tl.to(st, { x: p.x, y: p.y, r: p.r, duration: p.dur ?? 0.8, ease: 'ink.inOut' }, at); },
      off(at, p = {}) { return tl.to(el, { opacity: 0, duration: p.dur ?? 0.5 }, at); },
    };
  }

  return { bg, particles, burst, camera, spotlight };
}
