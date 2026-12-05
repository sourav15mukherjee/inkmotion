// Scene transitions. Pure functions of progress p (0→1) applied to the incoming (el) and outgoing (prev) scene elements.
const root = (el) => el.querySelector(':scope > .scene-root');
const wipes = (el) => el.querySelectorAll(':scope > .wipe');

export function resetTransition(el, outgoing = false) {
  if (!el.dataset.tr) return;
  el.style.opacity = ''; el.style.transform = ''; el.style.clipPath = ''; el.style.borderRadius = ''; el.style.filter = '';
  el.style.background = '';
  const r = root(el); if (r) r.style.visibility = '';
  for (const w of wipes(el)) w.style.transform = '';
  delete el.dataset.tr;
  void outgoing;
}

const mark = (...els) => els.forEach((e) => e && (e.dataset.tr = '1'));

export const TRANSITIONS = {
  fade(el, prev, p, ease) {
    mark(el);
    el.style.opacity = ease('power2.inOut')(p);
  },
  // two colour panels sweep across; the scene swaps underneath at the midpoint
  wipe(el, prev, p, ease) {
    mark(el);
    const [a, b] = wipes(el);
    const e = ease('power3.inOut');
    const pa = e(Math.min(1, p / 0.85)), pb = e(Math.max(0, (p - 0.15) / 0.85));
    a.style.transform = `translateX(${-101 + pa * 202}%)`;
    b.style.transform = `translateX(${-101 + pb * 202}%)`;
    const swapped = pb >= 0.5;
    root(el).style.visibility = swapped ? '' : 'hidden';
    el.style.background = swapped ? '' : 'transparent';
  },
  iris(el, prev, p, ease, tr) {
    mark(el);
    const e = ease('power3.inOut')(p);
    el.style.clipPath = `circle(${e * 76}% at ${tr.x ?? 50}% ${tr.y ?? 50}%)`;
  },
  push(el, prev, p, ease) {
    mark(el, prev);
    const e = ease('ink.inOut')(p);
    el.style.transform = `translateX(${(1 - e) * 100}%)`;
    prev.style.transform = `translateX(${-e * 100}%)`;
  },
  rise(el, prev, p, ease) {
    mark(el, prev);
    const e = ease('ink.inOut')(p);
    el.style.transform = `translateY(${(1 - e) * 100}%)`;
    el.style.borderRadius = `${(1 - e) * 80}px ${(1 - e) * 80}px 0 0`;
    prev.style.transform = `scale(${1 - e * 0.06})`;
    prev.style.filter = `brightness(${1 - e * 0.5})`;
  },
  zoom(el, prev, p, ease) {
    mark(el, prev);
    const e = ease('power3.inOut')(p);
    el.style.opacity = Math.min(1, e * 1.6);
    el.style.transform = `scale(${0.82 + e * 0.18})`;
    prev.style.transform = `scale(${1 + e * 0.4})`;
    prev.style.opacity = 1 - e;
  },
};

export const TRANSITION_NAMES = ['cut', ...Object.keys(TRANSITIONS)];
