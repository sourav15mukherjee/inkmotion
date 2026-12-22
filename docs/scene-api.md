# Scene API reference

A scene file exports one function. It runs once, builds DOM/SVG inside a 1920×1080 stage, and schedules animation.

```js
export default function (ctx) { const { kit, tl, beat, cue, sfx, onFrame, W, H, dur, root } = ctx; }
export const icons = ['rocket'];   // only needed for icon names computed at runtime
```

| ctx | |
|---|---|
| `beat(id)` | `{ start, end, dur, mid, text }` — seconds, scene-local |
| `cue(beatId, 'phrase', offset?)` | time the phrase is spoken (first match; throws with the beat text if not found) |
| `tl` | the scene's GSAP timeline. `tl.to(el, {…}, atSeconds)` |
| `onFrame(fn)` | `fn(tLocal)` every rendered frame — for anything that is a pure function of time |
| `sfx(name, at, { gain })` | `pop tick whoosh chime success thud rise draw` |
| `root`, `W`, `H`, `dur` | scene element, stage size, scene duration |

Every `kit` animation verb takes `at` in scene-local seconds. Elements revealed later are hidden until then.

## Text and layout

| | |
|---|---|
| `kit.title / h2 / h3 / body / label / kicker / hand / mono / mega (str, o)` | type presets (116 / 78 / 54 / 40 / 28 / 26 / 70 / 32 / 230 px) |
| `kit.punch(str, { size, color, outline, stroke, bg, tilt })` | heavy outlined display type for thumbnails and poster moments; `bg` makes a coloured slab |
| `kit.text(str, o)` | unstyled |
| options `o` | `x y w h anchor` (absolute) or `parent`; `size color weight align font lh max nowrap style class` |
| markup in `str` | `*accent*` → `.hl`, `**bold**`, `~dim~`, `[text]{a3}` → `.tok`, `\n` line break |
| `kit.center(o)` | full-stage flex column, centred. `gap dir align justify padX padY` |
| `kit.row(o)` / `kit.col(o)` / `kit.grid({ cols })` / `kit.box(o)` | flex / grid / plain containers |
| `anchor` | `center tc bc tr bl br cl cr` — which point of the element sits at (x, y) |
| `kit.h(tag, attrs, ...kids)` / `kit.s(...)` | create any HTML / SVG element. `attrs`: `class style text html parent` |
| `kit.add(el)` · `kit.css('…')` · `kit.color('a1')` · `kit.measure(el)` | append to scene · scene-scoped CSS · token → CSS · layout box `{x,y,w,h,cx,cy}` |

## Animation verbs

| | |
|---|---|
| `kit.reveal(el, at, { by, from, dur, stagger, dist, ease })` | `by`: `block words chars lines` · `from`: `up down left right scale pop fade blur rotate` |
| `kit.stagger(els, at, { each, …reveal })` · `kit.pop(els, at)` | groups · springy scale-in |
| `kit.exit(els, at, { to, dur, stagger })` | `to`: `fade up down left right scale blur` |
| `kit.move(el, at, { x, y, scale, rotation, opacity, dur, ease })` | generic tween |
| `kit.swap(a, b, at)` · `kit.pulse(el, at)` · `kit.shake(el, at)` | replace in place · emphasis |
| `kit.type(el, at, { dur \| cps, sfx })` → `{ start, end }` | typewriter with caret |
| `kit.count(el, at, { from, to, dur, prefix, suffix, decimals })` | number ticker (one per element) |
| `kit.float(el, { amp, period })` · `kit.spin(el, { period })` | idle motion for the whole scene |
| `kit.follow(el, pathEl, at, { dur })` | move along an SVG path |

## Sketch (hand-drawn)

```js
const sk = kit.sketch({ stroke: 'ink', width: 4, rough: 1.3 });   // defaults for this layer
const box = sk.rect(140, 500, 940, 120, { fill: 'a4', r: 14 });
kit.draw(box, at, { dur: 1.2, sfx: true });                       // pen draws it stroke by stroke
```

Shapes: `line rect circle ellipse path poly polyline curve arc arrow squiggle star spark check cross cloud bubble person group`.
Options: `stroke width rough fill fillStyle ('hachure' | 'solid' | 'cross-hatch' | 'zigzag') gap fillWeight dash single opacity boil r`.
`sk.arrow(x1,y1,x2,y2,{ bend, head, both })` · `sk.person(x, y, { kind: 'stick'|'bust', scale, arms: 'down'|'up'|'wave', face })`.

- `kit.draw(target, at, { dur, together, sfx })` works on **any** SVG: sketch shapes, icons, your own paths.
- `kit.erase(target, at)`.
- `kit.mark(el, at, { type, color, width })` — annotate text or boxes:
  `underline highlight circle box strike bracket`. Follows wrapped lines and moves with the element.
- `boil: true` gives the wobbling hand-drawn line of traditional animation.

## Components

| | |
|---|---|
| `kit.icon(name, { size, color, width, rough })` | any lucide icon (https://lucide.dev/icons); drawable with `kit.draw` |
| `kit.card({ x,y,w,h, icon, kicker, title, body, accent, pad })` | surface; append anything to it |
| `kit.chip(label, { icon, color, solid, big })` | pill |
| `kit.window({ x,y,w,h, title, kind: 'app'\|'browser'\|'terminal' })` | UI mock; fill `win.body` |
| `kit.bubble(text, { who: 'ai'\|'me', parent })` · `kit.quote(text, { by })` | chat · pull quote |
| `kit.stat({ value, prefix, suffix, label, color })` → `.count(at)` | hero number |
| `kit.checklist({ items })` → `.items[i]`, `.check(i, at)` | |
| `kit.cursor({ x, y })` → `.to(at, x, y)`, `.click(at)` | mouse pointer |
| `kit.bars({ data: [{ label, value, color }] })` → `.grow(at)` | bar chart |
| `kit.lineChart({ series: [{ values, color, area, label }], xLabels })` → `.draw(at)` | line/area chart |
| `kit.donut({ value: 0..1, label })` → `.fill(at)` · `kit.funnel({ stages })` → `.in(at)` | |
| `kit.loop({ cx, cy, r, items: [{ label, icon, color }] })` → `.in(at)`, `.turn(at)`, `.nodes`, `.arcs` | flywheel |

## Notebook look

Ruled paper, a red margin, handwriting and sticky notes: the style of the QR video (its long video got 5–15× the early
views of the dark-theme ones; see `docs/lessons.md`). Works in landscape and in Shorts. Use `theme: 'paper'`.

| Call | Does |
|---|---|
| `kit.notebook({ margin, color, lines })` | paper background + red margin line (x 210, or 90 in a Short; `margin: false` for none). Call first, instead of `kit.bg()`. |
| `kit.note(str, o)` | handwritten note, 57 px by default (Caveat reads small, so this matches 44 px body text). Any `kit.text` option. |
| `kit.sticky(str, { x, y, w, h, tilt, color, size })` | tilted sticky note with handwriting; reveal/exit it like any element. |
| `kit.pencil([{ at, dur, fn: u => [x, y] }])` | a pencil that rides along drawing runs (pair each run with a `kit.draw`); hidden between runs. |
| `kit.band(y, { pad })` | a centred column across the safe width: where centred titles go, in either orientation. |

Draw with `kit.sketch({ boil: true })` so lines shimmer like pencil. Mark with `kit.mark(…, { type: 'underline' })`
rather than circles that cut through handwriting.

## Atmosphere

| | |
|---|---|
| `kit.bg(kind, { colors, grid, strength })` | `aurora spot grid dots paper plain` — call first |
| `kit.particles({ kind: 'dust'\|'rise'\|'stars'\|'snow', count, color })` | ambient motion |
| `kit.burst(x, y, at, { count, kind: 'confetti'\|'sparks' })` | celebration |
| `kit.camera(world)` → `.to(at, { x, y, scale })`, `.focus(el, at)`, `.drift()` | pan/zoom a container |
| `kit.spotlight()` → `.on(at, { x, y, r })`, `.move`, `.off` | dim everything but one spot |

## Themes and tokens

`night` (deep navy, glass cards) · `paper` (warm paper, ink borders, hard shadows) · `chalk` (blackboard) · `dawn` (soft light).
Tokens: `--bg --ink --dim --mute --line --a1…--a5`, fonts `--font-display --font-body --font-hand --font-mono`.

## Gotchas

- `cue()` matches the **first** occurrence — pass two or three words if the word repeats.
- One `kit.count` per element. For several stages, tween one state object and write it in `onFrame`.
- `kit.draw` needs the SVG to be in the scene already.
- Lint escapes when intentional: `data-bleed` (text may leave the frame), `data-fine` (small text),
  `data-overlap-ok`, `data-check="off"`.
- A scene that throws shows a red error card in the frames and is listed by `check`.

## Illustrated worlds (`theme: 'world'`, `look: 'world'`)

Full-bleed flat-vector scenes on one canvas: no cards, no paper, no grain. In `script.js` set `theme: 'world', look: 'world',
hud: false, grain: false` (`look` also switches captions to big outlined type).

```js
const A = kit.art, st = kit.starfield('night', 200);
const w = kit.world({ cam: { x: 960, y: 540, z: 1.1 } });          // camera centre + zoom
w.screen((g, t) => { /* sky, in stage px */ });
w.layer(0.1, (g, t) => A.stars(g, st, t));                          // depth 0 = far, 1 = focus plane, >1 = near (parallax)
w.layer(1, (g, t) => A.explorer(g, 430, 800, t, { mood: 'wow', look: [1, -1], arms: [0.3, 1.4] }));
w.to(2, { x: 1100, z: 1.3 }, 3);                                    // move the camera
w.event(beat('gone').start);                                        // tell `check` the drawing changes here
kit.pop(kit.shout('Gone.', { x: 960, y: 80, anchor: 'tc' }), beat('gone').start);
```

- Layers are pure functions of `t` (seconds in the scene). Time helpers: `ramp(t, a, b)`, `spring(t, a)`, `bump(t, a, w)`, `lerp`.
- Colour: `mix('#rrggbb', '#rrggbb', u)` and `alpha(hex, a)`. Relight a whole scene by mixing every fill by one 0–1 value.
- Shapes: `cel` (two-tone shading for any path), `orb` + `moonSurface` / `earthSurface`, `cloud`, `ridge`, `halo`, `glow`, `sparkle`, `blob`.
- `explorer(g, x, y, t, { scale, rot, look, mood: 'calm' | 'wow' | 'worried', arms: [l, r], walk, suit })`: (x, y) is the feet.
