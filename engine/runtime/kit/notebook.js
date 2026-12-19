// Notebook look: ruled paper with a red margin, handwritten notes, sticky notes, and a pencil that rides along a stroke.
// First used in the QR video; works in landscape (1920×1080) and Shorts (1080×1920). All motion is a pure function of time.
import { h, col } from './dom.js';
import { createSketch } from './sketch.js';

export function createNotebook(ctx, C, fx) {
  const { W, H } = ctx;
  const vertical = H > W;

  /** Ruled paper + red margin line. Call first, instead of kit.bg(). o: margin (x, default 210 / 90 in Shorts), color, lines. */
  function notebook(o = {}) {
    const x = o.margin ?? (vertical ? 90 : 210);
    const bg = fx.bg('paper', { lines: o.lines || 'ruled' });
    if (x !== false) {
      const m = createSketch(ctx, { stroke: o.color || 'a2', width: 3, rough: 0.35 }).line(x, -20, x, H + 20);
      m.style.opacity = '0.75';
      bg.margin = m;
    }
    return bg;
  }

  /** A handwritten note. Caveat renders small for its px size, so the default (57 px) reads like 44 px of body text. */
  function note(str, o = {}) {
    return C.text(str, { kind: 'hand', size: 57, color: 'dim', lh: 1.1, ...o });
  }

  /** A slightly rotated sticky note with handwriting on it. o: x y w h tilt color size parent. */
  function sticky(str, o = {}) {
    const { x = 0, y = 0, w = 360, h: ht = 220, tilt = -3, color = 'a1', size = 52 } = o;
    const box = C.box({ x, y, w, h: ht, parent: o.parent });
    box.classList.add('sticky');
    // the tilt lives on an inner layer: place() and kit.reveal() own the box's own transform
    const inner = h('div', { parent: box, style: { position: 'absolute', inset: '0', transform: `rotate(${tilt}deg)` } });
    h('div', { parent: inner, style: { position: 'absolute', inset: '0', background: `color-mix(in srgb, ${col(color)} 32%, #fffaf0)`, boxShadow: '0 8px 18px rgba(60,40,10,.18)', borderRadius: '3px' } });
    C.text(str, { kind: 'hand', parent: inner, size, color: 'ink', align: 'center', lh: 1.1, style: { position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '18px' } });
    return box;
  }

  /** A pencil icon that rides along drawing runs: [{ at, dur, fn: u -> [x, y] }] (u from 0 to 1). Hidden between runs. */
  function pencil(runs, o = {}) {
    const size = o.size ?? 70;
    const p = C.icon('pencil', { size, color: o.color || 'ink', width: 1.8, x: 0, y: 0 });
    p.style.transform = `translate(-6px, ${-size + 6}px)`;
    p.style.opacity = '0';
    ctx.onFrame((t) => {
      const run = runs.find((q) => t >= q.at - 0.1 && t <= q.at + q.dur + 0.25);
      if (!run) { p.style.opacity = '0'; return; }
      const u = Math.min(1, Math.max(0, (t - run.at) / run.dur));
      const [x, y] = run.fn(u);
      p.style.opacity = '1';
      p.style.left = `${x.toFixed(1)}px`;
      p.style.top = `${y.toFixed(1)}px`;
    });
    return p;
  }

  /** A centred column across the safe width, top at y: kit.band(300) is where centred text goes (both orientations). */
  function band(y, o = {}) {
    const pad = o.pad ?? (vertical ? 80 : 140);
    return C.col({ x: pad, y, w: W - pad * 2, align: 'center', ...o });
  }

  return { notebook, note, sticky, pencil, band };
}
