// Stage boot: load script + timing, build every scene onto one paused master timeline, expose a deterministic seek(t).
import { normalizeScript, computeTiming, scriptHash, findCue, captionChunks } from '/engine/shared/timing.js';
import { createKit } from './kit/index.js';
import { h, s } from './kit/dom.js';
import { preloadIcons } from './kit/icons.js';
import { TRANSITIONS, resetTransition } from './transitions.js';
import { inspect } from './inspect.js';

const params = new URLSearchParams(location.search);
const slug = params.get('video');
const mode = params.get('mode') || 'preview';
const bust = Date.now();
const stage = document.getElementById('stage');

const ink = (window.__ink = {
  ready: false, fatal: null, errors: [], sfx: [], mode, slug,
  info: () => ({ fatal: ink.fatal, errors: ink.errors, sfx: ink.sfx, duration: ink.timing?.duration, fps: ink.timing?.fps, estimated: ink.timing?.estimated, scenes: ink.timing?.scenes.map((x) => ({ id: x.id, start: x.start, end: x.end })) }),
});

gsap.registerPlugin(CustomEase, MotionPathPlugin, MorphSVGPlugin);
CustomEase.create('ink.out', 'M0,0 C0.16,1 0.3,1 1,1');
CustomEase.create('ink.inOut', 'M0,0 C0.83,0 0.17,1 1,1');
CustomEase.create('ink.snap', 'M0,0 C0.2,1.3 0.4,1 1,1');
gsap.defaults({ ease: 'ink.out', duration: 0.7, overwrite: false, lazy: false });
gsap.config({ nullTargetWarn: false });
gsap.ticker.lagSmoothing(0);

function defs() {
  const svg = s('svg', { id: 'ink-defs', width: 0, height: 0, style: 'position:absolute' });
  const mk = (id, freq, scale, oct = 2) => {
    const f = s('filter', { id, x: '-20%', y: '-20%', width: '140%', height: '140%' });
    f.append(s('feTurbulence', { type: 'fractalNoise', baseFrequency: freq, numOctaves: oct, seed: 3, result: 'n' }), s('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale, xChannelSelector: 'R', yChannelSelector: 'G' }));
    return f;
  };
  svg.append(mk('ink-rough', 0.035, 5), mk('ink-rough-lg', 0.02, 10), mk('ink-boil', 0.03, 4.5), mk('ink-boil-lg', 0.018, 9));
  document.body.append(svg);
  return [...svg.querySelectorAll('#ink-boil feTurbulence, #ink-boil-lg feTurbulence')];
}

function grainTile() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d'), img = x.createImageData(256, 256);
  let a = 1234567;
  for (let i = 0; i < img.data.length; i += 4) {
    a = (a * 1664525 + 1013904223) >>> 0;
    const v = (a >>> 24);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

// Thumbnail mode: videos/<slug>/thumbnail.js is a still composition (or several named variants) built with the same kit.
// ink.thumbs lists the variants; ink.renderThumb(name) builds one. No timeline, narration or HUD.
async function mainThumb(script) {
  const { w: W, h: H } = script.size;
  stage.style.width = W + 'px'; stage.style.height = H + 'px';
  const fams = ['Bricolage Grotesque Variable', 'Inter Variable', 'Caveat Variable', 'JetBrains Mono Variable', 'Rubik Variable'];
  await Promise.all(fams.flatMap((f) => [400, 700, 800, 900].map((wt) => document.fonts.load(`${wt} 40px "${f}"`, 'Hamburgefonstiv 0123').catch(() => {}))));
  defs();
  const url = `/videos/${slug}/thumbnail.js?${bust}`;
  const src = await (await fetch(url)).text();
  if (/^\s*</.test(src) || src === 'not found') throw new Error(`missing file videos/${slug}/thumbnail.js`);
  const mod = await import(url);
  await preloadIcons(src, [...(mod.icons || []), 'pencil']);
  const variants = typeof mod.default === 'function' ? { main: mod.default } : { ...(mod.default || {}) };
  const names = Object.keys(variants).filter((k) => typeof variants[k] === 'function');
  if (!names.length) throw new Error('thumbnail.js must `export default function (ctx) {…}` or `export default { a: fn, b: fn }`');
  const scenesEl = h('div', { id: 'scenes', parent: stage });
  const grain = h('div', { id: 'grain', parent: stage, style: { backgroundImage: `url(${grainTile()})` } });
  if (script.grain === false) grain.style.display = 'none';
  ink.thumbs = names;
  ink.renderThumb = async (name) => {
    scenesEl.innerHTML = '';
    ink.errors = [];
    const fn = variants[name];
    if (!fn) throw new Error(`no thumbnail variant "${name}" (have: ${names.join(', ')})`);
    const theme = (mod.themes && mod.themes[name]) || mod.theme || script.theme;
    const el = h('section', { class: `scene theme-${theme}`, 'data-scene': `thumb-${name}`, parent: scenesEl, style: { visibility: 'visible' } });
    const root = h('div', { class: 'scene-root', parent: el });
    const tl = gsap.timeline({ paused: true });
    const hooks = [];
    const no = (what) => () => { throw new Error(`${what}() is not available in thumbnail.js — a thumbnail is a still; place things where they end up.`); };
    const ctx = { id: `thumb-${name}`, index: 0, root, tl, dur: 1, W, H, theme, scene: null, script, beats: [], variant: name,
      beat: no('beat'), cue: no('cue'), onFrame: (fn2) => hooks.push(fn2), sfx: () => {} };
    ctx.kit = createKit(ctx);
    try { await fn(ctx); } catch (e) { ink.errors.push({ scene: `thumbnail:${name}`, message: String(e && e.message || e) }); h('div', { class: 'scene-error', parent: el, text: `thumbnail "${name}" failed:
${e && e.message || e}` }); }
    await document.fonts.ready;
    tl.seek(tl.duration(), false);           // anything animated anyway lands in its final state
    for (const f of hooks) f(1, 1);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { errors: ink.errors };
  };
  ink.ready = true;
}

async function main() {
  if (!slug) throw new Error('No video given. Open /engine/runtime/stage.html?video=<folder name>');
  const script = normalizeScript((await import(`/videos/${slug}/script.js?${bust}`)).default);
  if (params.has('thumb')) return mainThumb(script);
  let timing = null;
  try {
    const r = await fetch(`/videos/${slug}/build/timing.json?${bust}`);
    if (r.ok) timing = await r.json();
  } catch { /* not built yet */ }
  if (!timing || timing.hash !== scriptHash(script)) { timing = computeTiming(script); timing.estimated = true; }
  ink.script = script; ink.timing = timing;
  const { w: W, h: H } = script.size;
  stage.style.width = W + 'px'; stage.style.height = H + 'px';
  if (script.look) stage.classList.add(`look-${script.look}`);   // e.g. look: 'world' → caption style
  stage.classList.toggle('vertical', H > W);           // Shorts layout (captions above the YouTube overlay)
  document.title = `${script.title || slug} — inkmotion`;

  const fams = ['Bricolage Grotesque Variable', 'Inter Variable', 'Caveat Variable', 'JetBrains Mono Variable'];
  await Promise.all(fams.flatMap((f) => [400, 700].map((wt) => document.fonts.load(`${wt} 40px "${f}"`, 'Hamburgefonstiv 0123').catch(() => {}))));

  const boilNodes = defs();
  const scenesEl = h('div', { id: 'scenes', parent: stage });
  const grain = h('div', { id: 'grain', parent: stage, style: { backgroundImage: `url(${grainTile()})` } });
  if (script.grain === false) grain.style.display = 'none';
  const hud = h('div', { id: 'hud', parent: stage });
  const capEl = h('div', { id: 'captions', parent: stage });
  const master = gsap.timeline({ paused: true });
  const hooks = [];
  const scenes = [];
  const showCaptions = params.has('captions') ? params.get('captions') === '1' : script.captions;

  for (const sc of timing.scenes) {
    const def = script.scenes[sc.index];
    const el = h('section', { class: `scene theme-${sc.theme}`, 'data-scene': sc.id, parent: scenesEl, style: { zIndex: sc.index + 1 } });
    const root = h('div', { class: 'scene-root', parent: el });
    h('div', { class: 'wipe wipe-a', parent: el }); h('div', { class: 'wipe wipe-b', parent: el });
    const tl = gsap.timeline();
    const rec = { ...sc, el, root, tl, def };
    scenes.push(rec);
    const beatOf = (id) => {
      const b = sc.beats.find((x) => x.id === id);
      if (!b) throw new Error(`beat("${id}") does not exist in scene "${sc.id}". Beats: ${sc.beats.map((x) => x.id).join(', ')}`);
      return b;
    };
    const ctx = {
      id: sc.id, index: sc.index, root, tl, dur: sc.dur, W, H, theme: sc.theme, scene: sc, script,
      beats: sc.beats,
      beat: (id) => { const b = beatOf(id); return { start: b.start, end: b.end, dur: b.dur, mid: (b.start + b.end) / 2, text: b.text }; },
      cue: (id, phrase, offset = 0) => { const b = beatOf(id); return Math.max(0, b.start + findCue(b, phrase).start + offset); },
      onFrame: (fn) => hooks.push({ rec, fn }),
      sfx: (name, t = 0, o = {}) => { ink.sfx.push({ name, t: Math.max(0, sc.start + t), gain: o.gain ?? 1, opts: o.opts }); },
    };
    ctx.kit = createKit(ctx);
    try {
      const url = `/videos/${slug}/scenes/${sc.id}.js?${bust}`;
      const src = await (await fetch(url)).text();
      if (/^\s*</.test(src) || src === 'not found') throw new Error(`missing file videos/${slug}/scenes/${sc.id}.js`);
      const mod = await import(url);
      await preloadIcons(src, [...(mod.icons || []), 'pencil']);
      if (typeof mod.default !== 'function') throw new Error('scene file must `export default function (ctx) { ... }`');
      await mod.default(ctx);
    } catch (e) {
      console.error(`[scene ${sc.id}]`, e);
      ink.errors.push({ scene: sc.id, message: String(e && e.message || e) });
      h('div', { class: 'scene-error', parent: el, text: `scene "${sc.id}" failed:\n${e && e.message || e}` });
    }
    if (sc.index > 0 && sc.transition.type !== 'cut' && def.sfx !== false) {
      ink.sfx.push({ name: sc.transition.type === 'fade' ? 'whoosh' : 'whoosh', t: Math.max(0, sc.start - 0.08), gain: sc.transition.type === 'fade' ? 0.55 : 0.9 });
    }
    master.add(tl, sc.start);
  }
  master.addLabel('end', timing.duration);
  master.to({}, { duration: 0.001 }, Math.max(0, timing.duration - 0.001));

  // HUD: chapter label + progress
  const chapEl = h('div', { class: 'hud-chapter', parent: hud });
  const bar = h('div', { class: 'hud-bar', parent: hud });
  const segs = (timing.chapters.length ? timing.chapters : [{ start: 0, end: timing.duration }]).map((c) => {
    const seg = h('div', { class: 'hud-seg', parent: bar, style: { flex: `${c.end - c.start} 0 0` } });
    return { c, fill: h('i', { parent: seg }) };
  });
  const chunks = captionChunks(timing);
  const ease = (name) => gsap.parseEase(name);

  await document.fonts.ready;
  // warm pass: initialise every tween in order so arbitrary seeks are exact
  master.seek(timing.duration, false); master.seek(0, false);

  let lastChapter = null;
  ink.seek = (tRaw) => {
    const t = Math.max(0, Math.min(timing.duration - 1e-4, tRaw));
    ink.time = t;
    master.seek(t, false);
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i], next = scenes[i + 1];
      const nextDur = next && next.transition.type !== 'cut' ? next.transition.dur : 0;
      const visible = t >= sc.start && (next ? t < next.start + nextDur : true);
      sc.el.style.visibility = visible ? 'visible' : 'hidden';
      sc.visible = visible;
    }
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      if (!sc.visible) continue;
      const tr = sc.transition, prev = scenes[i - 1];
      const inWin = i > 0 && tr.type !== 'cut' && t < sc.start + tr.dur;
      if (inWin) {
        const p = (t - sc.start) / tr.dur;
        (TRANSITIONS[tr.type] || TRANSITIONS.fade)(sc.el, prev.el, p, ease, tr);
      } else {
        resetTransition(sc.el);
        if (prev) resetTransition(prev.el, true);
      }
    }
    for (const hk of hooks) if (hk.rec.visible) hk.fn(t - hk.rec.start, t);
    const frame8 = Math.floor(t * 8);
    for (const n of boilNodes) n.setAttribute('seed', 3 + (frame8 % 5));
    if (script.grain === 'animated') { const g = Math.floor(t * 12); grain.style.backgroundPosition = `${(g * 73) % 256}px ${(g * 151) % 256}px`; }
    // hud
    const cur = scenes.find((x) => t >= x.start && t < x.end) || scenes[scenes.length - 1];
    const showHud = cur.hud;
    hud.style.opacity = showHud ? 1 : 0;
    for (const sg of segs) sg.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, (t - sg.c.start) / (sg.c.end - sg.c.start)))})`;
    bar.style.display = script.hud.progress ? '' : 'none';
    const ci = timing.chapters.findIndex((c) => t >= c.start && t < c.end);
    const label = ci >= 0 && script.hud.chapter ? `${String(ci + 1).padStart(2, '0')}  ${timing.chapters[ci].title}` : '';
    if (label !== lastChapter) { chapEl.textContent = label; lastChapter = label; }
    if (showCaptions) {
      const c = chunks.find((x) => t >= x.start && t < x.end);
      capEl.textContent = c ? c.text : '';
      capEl.style.display = c ? '' : 'none';
    } else capEl.style.display = 'none';
    return t;
  };
  ink.inspect = (o) => inspect(ink, scenes, o);
  ink.scenes = scenes; ink.master = master;
  ink.seek(0);
  if (mode === 'preview') (await import('./preview.js')).mountPreview(ink, stage);
  ink.ready = true;
}

main().catch((e) => {
  console.error(e);
  ink.fatal = String(e && e.message || e);
  stage.append(h('div', { class: 'scene-error', style: { visibility: 'visible' }, text: `inkmotion could not start:\n${ink.fatal}` }));
});
