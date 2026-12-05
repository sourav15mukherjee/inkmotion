// Live preview player for humans (`npm run dev`). Never part of a render.
import { h } from './kit/dom.js';

export function mountPreview(ink, stage) {
  const { timing, slug } = ink;
  const BAR = 76;
  const fit = () => {
    const w = innerWidth, hh = innerHeight - BAR;
    const k = Math.min(w / timing.size.w, hh / timing.size.h);
    stage.style.transform = `translate(${(w - timing.size.w * k) / 2}px, ${(hh - timing.size.h * k) / 2}px) scale(${k})`;
  };
  addEventListener('resize', fit); fit();

  const audio = new Audio(`/videos/${slug}/build/audio.wav?${Date.now()}`);
  audio.preload = 'auto';
  let hasAudio = false;
  audio.addEventListener('canplay', () => { hasAudio = true; });
  audio.addEventListener('error', () => { hasAudio = false; });

  const ui = h('div', { id: 'ink-ui', parent: document.body });
  const playBtn = h('button', { text: '▶', parent: ui });
  const time = h('div', { class: 'time', parent: ui });
  const track = h('div', { class: 'track', parent: ui }, h('div', { class: 'rail' }));
  const fill = h('div', { class: 'fill', parent: track });
  for (const sc of timing.scenes) h('div', { class: 'tick', parent: track, style: { left: `${(sc.start / timing.duration) * 100}%` } }, h('span', { text: sc.id }));
  const note = h('div', { class: 'note', parent: ui });
  const notes = [];
  if (timing.estimated) notes.push('timing estimated — run `npm run build`');
  if (ink.errors.length) notes.push(`${ink.errors.length} scene error(s)`);
  note.textContent = notes.join(' · ');

  let playing = false, t = Number(new URLSearchParams(location.search).get('t')) || 0, last = 0;
  const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
  const paint = () => {
    ink.seek(t);
    fill.style.width = `${(t / timing.duration) * 100}%`;
    const sc = timing.scenes.find((x) => t >= x.start && t < x.end) || timing.scenes[timing.scenes.length - 1];
    time.textContent = `${fmt(t)} / ${fmt(timing.duration)}  ${sc.id} +${(t - sc.start).toFixed(1)}`;
  };
  const setPlaying = (p) => {
    playing = p; playBtn.textContent = p ? '❚❚' : '▶';
    if (hasAudio) { if (p) { audio.currentTime = t; audio.play().catch(() => {}); } else audio.pause(); }
    last = performance.now();
  };
  const jump = (nt) => { t = Math.max(0, Math.min(timing.duration - 0.01, nt)); if (hasAudio) audio.currentTime = t; paint(); };
  const loop = (now) => {
    if (playing) {
      if (hasAudio && !audio.paused) t = audio.currentTime; else t += (now - last) / 1000;
      last = now;
      if (t >= timing.duration - 0.02) { t = timing.duration - 0.02; setPlaying(false); }
      paint();
    }
    requestAnimationFrame(loop);
  };
  playBtn.onclick = () => setPlaying(!playing);
  const scrub = (e) => { const r = track.getBoundingClientRect(); jump(((e.clientX - r.left) / r.width) * timing.duration); };
  track.addEventListener('pointerdown', (e) => { scrub(e); const mv = (ev) => scrub(ev); addEventListener('pointermove', mv); addEventListener('pointerup', () => removeEventListener('pointermove', mv), { once: true }); });
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
    else if (e.code === 'ArrowRight') jump(t + (e.shiftKey ? 5 : 1));
    else if (e.code === 'ArrowLeft') jump(t - (e.shiftKey ? 5 : 1));
    else if (e.key === '.') jump(t + 1 / timing.fps);
    else if (e.key === ',') jump(t - 1 / timing.fps);
  });
  paint();
  requestAnimationFrame(loop);
}
