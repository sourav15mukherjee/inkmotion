// Shared by Node (build) and the browser (stage). Pure functions only — no DOM, no fs.
// Turns a script (scenes → beats) plus measured narration durations into an exact timeline.

export const DEFAULTS = {
  fps: 30,
  size: { w: 1920, h: 1080 },
  gap: 0.32,        // silence after each beat (s) — overridden by pacing.beat unless script/scene/beat sets gap
  // Breathing room. All in seconds; the timeline (and so every cue) accounts for it exactly.
  pacing: {
    sentence: 0.55,  // silence between sentences inside one beat (each sentence is voiced separately)
    beat: 0.65,      // silence after each beat
    question: 0.5,   // extra silence after a beat that ends with "?"
    chapter: 1.2,    // extra silence before a scene that starts a new chapter
  },
  padIn: 0.6,       // silence at scene start — the transition lands here
  padOut: 0.5,      // silence at scene end
  wps: 2.55,        // words/second used when no audio has been built yet
  theme: 'night',
  transition: { type: 'fade', dur: 0.6 },
  voice: { provider: 'kokoro', voice: 'af_heart', speed: 1, dtype: 'fp32' },
};

/** pacing: 'natural' — conversational delivery. `phrase` is the least silence at a comma; `vary` lets longer sentences breathe longer. */
export const NATURAL = { sentence: 0.8, beat: 1.05, question: 0.75, chapter: 1.4, phrase: 0.3, vary: true };

/** Pull `[0.6]` pause marks out of narration: { text, marks: [{ after: wordIndex, s }], end } (end = mark after the last word). */
export function pauseMarks(say) {
  const marks = [], words = [];
  for (const w of splitWords(say.replace(/\s*\[(\d*\.?\d+)\]\s*/g, ' [$1] '))) {
    const m = /^\[(\d*\.?\d+)\]$/.exec(w);
    if (m) { if (words.length) marks.push({ after: words.length - 1, s: Number(m[1]) }); } else words.push(w);
  }
  if (!marks.length) return { text: say, marks, end: null };
  const last = marks[marks.length - 1], atEnd = last.after === words.length - 1;
  return { text: words.join(' '), marks: atEnd ? marks.slice(0, -1) : marks, end: atEnd ? last.s : null };
}

export function normalizeScript(raw) {
  if (!raw || !Array.isArray(raw.scenes)) throw new Error('script.js must `export default { scenes: [...] }`');
  const s = { ...raw };
  s.fps = raw.fps || DEFAULTS.fps;
  s.size = { ...DEFAULTS.size, ...(raw.size || {}) };
  s.theme = raw.theme || DEFAULTS.theme;
  s.voice = { ...DEFAULTS.voice, ...(raw.voice || {}) };
  s.lexicon = raw.lexicon || {};
  s.music = raw.music === false ? { enabled: false } : { enabled: true, preset: 'warm', gain: 1, ...(raw.music || {}) };
  s.sfx = raw.sfx === false ? { enabled: false } : { enabled: true, gain: 1, ...(raw.sfx || {}) };
  s.hud = raw.hud === false ? { progress: false, chapter: false } : { progress: true, chapter: true, ...(raw.hud || {}) };
  s.captions = !!raw.captions;
  s.pacing = raw.pacing === 'natural' ? { ...NATURAL } : { ...DEFAULTS.pacing, ...(raw.pacing?.natural ? NATURAL : {}), ...(raw.pacing || {}) };
  const seen = new Set();
  s.scenes = raw.scenes.map((sc, i) => {
    if (!sc.id || !/^[a-z0-9][a-z0-9-_]*$/i.test(sc.id)) throw new Error(`scene #${i + 1} needs an id (letters, digits, - or _), got: ${JSON.stringify(sc.id)}`);
    if (seen.has(sc.id)) throw new Error(`duplicate scene id "${sc.id}"`);
    seen.add(sc.id);
    const tr = typeof sc.transition === 'string' ? { type: sc.transition } : (sc.transition || {});
    const bseen = new Set();
    const beats = (sc.beats || []).map((b, j) => {
      const beat = typeof b === 'string' ? { say: b } : { ...b };
      beat.id = beat.id || `b${j + 1}`;
      if (bseen.has(beat.id)) throw new Error(`scene "${sc.id}": duplicate beat id "${beat.id}"`);
      bseen.add(beat.id);
      beat.say = (beat.say || '').trim();
      const pm = pauseMarks(beat.say);
      if (pm.marks.length || pm.end != null) { beat.say = pm.text; beat.marks = pm.marks; if (pm.end != null) beat.gap = pm.end; }
      if (!beat.say && !(beat.hold > 0)) throw new Error(`scene "${sc.id}" beat "${beat.id}": needs \`say\` text or a \`hold\` duration`);
      return beat;
    });
    if (!beats.length) throw new Error(`scene "${sc.id}" has no beats`);
    return {
      ...sc,
      theme: sc.theme || s.theme,
      transition: { ...DEFAULTS.transition, ...(raw.transition && typeof raw.transition === 'object' ? raw.transition : {}), ...tr },
      padIn: sc.padIn ?? raw.padIn ?? DEFAULTS.padIn,
      padOut: sc.padOut ?? raw.padOut ?? DEFAULTS.padOut,
      gap: sc.gap ?? raw.gap ?? s.pacing.beat,
      beats,
    };
  });
  return s;
}

// FNV-1a over everything that affects timing or audio. Scene visuals are NOT part of it.
export function scriptHash(script) {
  const core = JSON.stringify({
    v: script.voice, l: script.lexicon, p: script.pacing,
    s: script.scenes.map((sc) => [sc.id, sc.padIn, sc.padOut, sc.gap, sc.transition, sc.beats.map((b) => [b.id, b.say, b.hold || 0, b.gap ?? null, b.lead || 0, ...(b.marks?.length ? [b.marks] : [])])]),
  });
  let h = 0x811c9dc5;
  for (let i = 0; i < core.length; i++) { h ^= core.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export function beatKey(sceneId, beatId) { return `${sceneId}/${beatId}`; }

const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

export function countSentences(text) { return text.split(/(?<=[.!?]["')\]]?)\s+(?=["'(\[]?[A-Z0-9])/).filter((x) => x.trim()).length || 1; }

export function splitWords(text) { return text.split(/\s+/).filter(Boolean); }

function wordWeight(w) {
  const core = w.replace(/[^A-Za-z0-9]/g, '');
  const groups = core.toLowerCase().match(/[aeiouy]+/g);
  let syl = Math.max(1, groups ? groups.length : Math.ceil(core.length / 3));
  if (/^[A-Z0-9]{2,5}$/.test(core)) syl = core.length;       // acronyms are spelled out
  if (/^\d+$/.test(core)) syl = core.length * 1.5;
  let pause = 0;
  if (/[.!?]["')]?$/.test(w)) pause = 1.5;
  else if (/[,;:]$/.test(w) || /[—–]/.test(w)) pause = 0.8;
  return { syl: syl + 0.35, pause };
}

export function estimateDur(text, wps = DEFAULTS.wps) {
  const words = splitWords(text);
  let pauses = 0;
  for (const w of words) pauses += wordWeight(w).pause;
  return Math.max(0.6, words.length / wps + pauses * 0.12);
}

// Proportional word timing inside a beat (refined by real alignment when available).
export function estimateWords(text, dur) {
  const words = splitWords(text);
  const ws = words.map(wordWeight);
  const total = ws.reduce((a, w) => a + w.syl + w.pause, 0) || 1;
  let acc = 0;
  return words.map((w, i) => {
    const s = (acc / total) * dur;
    acc += ws[i].syl;
    const e = (acc / total) * dur;
    acc += ws[i].pause;
    return { w, s, e };
  });
}

/**
 * durs: { "scene/beat": seconds } measured narration length per beat (may be missing → estimated)
 * words: optional { "scene/beat": [{w,s,e}] } aligned word times relative to the beat start
 */
export function computeTiming(script, durs = {}, words = {}, segs = {}) {
  let t = 0;
  let estimated = false;
  const scenes = [];
  const chapters = [];
  const pacing = script.pacing || DEFAULTS.pacing;
  let prevChapter = null;
  script.scenes.forEach((sc, index) => {
    const start = t;
    const newChapter = index > 0 && sc.chapter && sc.chapter !== prevChapter;
    if (sc.chapter) prevChapter = sc.chapter;
    let local = sc.padIn + (newChapter ? pacing.chapter : 0);
    const beats = sc.beats.map((b) => {
      const key = beatKey(sc.id, b.id);
      let speech = 0;
      if (b.say) {
        if (durs[key] != null) speech = durs[key];
        else { speech = estimateDur(b.say) / (script.voice.speed || 1) + (countSentences(b.say) - 1) * pacing.sentence; estimated = true; }
      }
      local += b.lead || 0;
      const dur = Math.max(speech, b.hold || 0);
      const bStart = local;
      const bEnd = bStart + dur;
      const question = b.say && /\?["')]?$/.test(b.say) && b.gap == null ? pacing.question : 0;
      local = bEnd + (b.gap ?? sc.gap) + question;
      const w = b.say ? (words[key] || (segs[key] && segs[key].length ? segs[key].flatMap((g) => estimateWords(g.text, g.e - g.s).map((x) => ({ w: x.w, s: g.s + x.s, e: g.s + x.e }))) : estimateWords(b.say, speech))) : [];
      return {
        id: b.id, text: b.say, start: r(bStart), end: r(bEnd), dur: r(dur), speech: r(speech),
        abs: r(start + bStart), words: w.map((x) => ({ w: x.w, s: r(x.s), e: r(x.e) })),
        aligned: !!words[key],
      };
    });
    const lb = sc.beats[sc.beats.length - 1];
    const lastGap = (lb.gap ?? sc.gap) + (lb.say && /\?["')]?$/.test(lb.say) && lb.gap == null ? pacing.question : 0);
    const dur = local - lastGap + sc.padOut;
    t = start + dur;
    const scene = {
      id: sc.id, index, start: r(start), end: r(t), dur: r(dur), theme: sc.theme,
      chapter: sc.chapter || null, transition: index === 0 ? { type: 'cut', dur: 0 } : sc.transition,
      hud: sc.hud !== false, beats,
    };
    scenes.push(scene);
    if (sc.chapter && (!chapters.length || chapters[chapters.length - 1].title !== sc.chapter)) {
      chapters.push({ title: sc.chapter, start: scene.start, end: scene.end });
    } else if (chapters.length) {
      chapters[chapters.length - 1].end = scene.end;
    }
  });
  if (chapters.length) chapters[0].start = 0;
  return {
    hash: scriptHash(script), estimated, fps: script.fps, size: script.size,
    duration: r(t), frames: Math.round(t * script.fps), scenes, chapters,
  };
}

function r(x) { return Math.round(x * 1000) / 1000; }

/** Time (relative to the beat start) at which `phrase` is spoken. Throws with a helpful message when not found. */
export function findCue(beat, phrase) {
  const target = splitWords(phrase).map(norm).filter(Boolean);
  const ws = beat.words.map((x) => norm(x.w));
  if (!target.length) throw new Error('cue(): empty phrase');
  outer: for (let i = 0; i <= ws.length - target.length; i++) {
    for (let j = 0; j < target.length; j++) {
      const a = ws[i + j], b = target[j];
      if (!(a === b || (j === target.length - 1 && a.startsWith(b)) || a.replace(/'s$/, '') === b)) continue outer;
    }
    return { start: beat.words[i].s, end: beat.words[i + target.length - 1].e };
  }
  throw new Error(`cue(): phrase "${phrase}" is not in beat "${beat.id}". Beat text: "${beat.text}"`);
}

/** Caption chunks with absolute times. */
export function captionChunks(timing, maxWords = 7, maxChars = 42) {
  const out = [];
  for (const sc of timing.scenes) {
    for (const b of sc.beats) {
      if (!b.words.length) continue;
      let cur = [];
      const flush = () => {
        if (!cur.length) return;
        out.push({ start: b.abs + cur[0].s, end: b.abs + cur[cur.length - 1].e, text: cur.map((x) => x.w).join(' ') });
        cur = [];
      };
      for (const w of b.words) {
        cur.push(w);
        const len = cur.map((x) => x.w).join(' ').length;
        if (cur.length >= maxWords || len >= maxChars || /[.!?]["')]?$/.test(w.w) || (/[,;:—]$/.test(w.w) && cur.length >= 4)) flush();
      }
      flush();
    }
  }
  for (let i = 0; i < out.length; i++) {
    const next = out[i + 1];
    out[i].end = next ? Math.min(Math.max(out[i].end + 0.15, out[i].start + 0.7), next.start) : out[i].end + 0.3;
  }
  return out;
}
