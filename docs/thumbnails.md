# Thumbnails

The thumbnail decides whether anyone watches. It is designed, not grabbed from the video: `videos/<slug>/thumbnail.js`
is a still composition built with the same kit (sketches, icons, CSS, SVG), with two or three named variants.

```bash
npm run thumb -- <slug>          # → out/thumbnail-<variant>.jpg (1280×720) + build/thumbs/review.jpg
```

**Open `build/thumbs/review.jpg` and look.** It shows every variant big, as a YouTube home-feed card in dark and light
mode (with the real title under it and the duration badge on top), and at phone search size (168 px). If it doesn't read
at 168 px, it doesn't work. `npm run meta` publishes the variant named in `meta.js` (`thumbnail: { variant: 'mirror' }`)
as `out/thumbnail.jpg`. Upload the other variants to YouTube's **Test & compare** (up to three) and let viewers decide.

## What makes one work

1. **One picture, not a slide.** A single hero visual filling 50–60% of the frame: the video's most striking image or
   idea (an illusion, an object, a contrast, a simulation's key frame). Not a title card, not a collage.
2. **Two to four words, huge.** `kit.punch()` at 140–260 px on 1920 wide. The words add something the title doesn't say:
   a question, a twist, a claim ("NOT BUILT TO READ", "SAME COLOR.", "BUMPS OR DENTS?"). Never repeat the title.
3. **Curiosity gap.** Show a tension the video resolves: wrong vs right, before vs after, a question, something that
   looks impossible. The viewer should feel "wait, what?"
4. **Contrast you can see at 168 px.** Saturated accent on dark, or ink on paper. Thick outlines on text (punch does
   this). Big shapes, few of them, no thin lines carrying meaning, no small text.
5. **Leave the bottom-right corner empty.** YouTube puts the duration badge there.
6. **Honest.** The picture and the words must be paid off by the video. Clickbait the video doesn't pay off kills
   retention, and retention is what YouTube rewards.
7. **Recognisable as the channel.** Keep the same type (punch), outline, and accent logic across videos so a viewer can
   spot your thumbnails in a feed.

Variants should differ in **idea**, not just colour: e.g. the mechanism (a brain hijacked by letters), the hook moment
(b and d mirrored), the question (an eye: "HOW?").

## thumbnail.js

```js
export const icons = ['brain'];                                  // icons used (preloaded)
export const themes = { hero: 'night', twist: 'paper' };         // optional theme per variant (default: script theme)

function hero({ kit, W, H }) {
  kit.bg('spot', { colors: ['a1'], at: [[0.3, 0.5]], strength: 0.45 });
  const ic = kit.icon('brain', { size: 760, color: 'a5', width: 1.2, x: 80, y: 160 });
  ic.style.filter = 'drop-shadow(0 0 40px rgba(167,139,250,.6))';
  kit.punch('YOU SEE', { x: 980, y: 230, size: 150 });
  kit.punch('A GUESS', { x: 1000, y: 420, size: 150, color: '#0b0d14', bg: 'a1', tilt: -3 });
}
export default { hero /*, twist, question */ };                  // or a single `export default function`
```

- It is a still: place everything where it ends up. `beat()`/`cue()` are unavailable; no animation needed.
- Reuse scene helpers: `import { brain } from './scenes/_brain.js'`.
- `kit.punch(text, { size, color, outline, stroke, bg, tilt })`: heavy display type with a thick outline and shadow;
  with `bg` it becomes a coloured slab. Use it for all thumbnail words.
- Same rules as scenes for determinism (no `Math.random`, no images, no network).

When no `thumbnail.js` exists, `meta` falls back to a still from the video and warns. Treat that as a draft only.
