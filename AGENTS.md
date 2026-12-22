# inkmotion — instructions for coding agents

You are making a **4–8 minute narrated explainer video, entirely from code**: sketches, motion graphics, kinetic type,
human-sounding narration, generated music and sound effects. No image generation, no stock assets.

Everything you need is in this folder. Read this file fully, then `docs/craft.md` (what makes it good) and
`docs/scene-api.md` (what you can call), `docs/thumbnails.md`, then `docs/lessons.md` (gotchas and insights from the example videos).
`templates/video/` is the starter that `npm run new -- <slug>` copies (script, two scenes, thumbnail, meta); the snippets
in this file and in `docs/` show the patterns. Videos live in `videos/<slug>/` and are gitignored (local work).

## Setup (once)

```bash
npm install
npm run doctor
```

Needs Node 18+. Uses an installed Chrome/Edge (or `npx playwright install chromium`) and ffmpeg (system, or the bundled
`ffmpeg-static`). The default voice (Kokoro) runs locally and downloads its model (~330 MB) on the first build.

## Before a video: choose the topic

If the user has not fixed the topic, run the topic finder first and let them pick from the evidence:
`npm run topics -- expand "<seed>"`, write `research/<name>/topics.js`, `npm run topics -- score <name>`. Method, scoring
and the optional `YOUTUBE_API_KEY` (competition data) are in `docs/research.md`.

## How a video is made

```
videos/<slug>/
  script.js        narration + structure. THE source of truth for timing.
  scenes/<id>.js   one file per scene: builds the picture and schedules animation against the narration.
  build/           generated: narration clips, timing.json, audio.wav, captions, frames/   (never edit)
  thumbnail.js     designed thumbnail variants (a still built with the kit)
  meta.js          publishing metadata: title, description, tags (written last)
  out/             rendered MP4s + publishing kit
```

1. **Script** — `npm run new -- <slug>`, then write `script.js`. Scenes → beats; each beat is one spoken thought (`say`).
2. **Build** — `npm run build -- <slug>` voices every beat (cached), measures it, and writes the exact timeline.
3. **Scenes** — write `scenes/<id>.js`. You never type timestamps: ask `beat('id')` and `cue('id', 'phrase')` for times.
4. **Look** — `npm run frames -- <slug> --scene <id>` writes a contact sheet to `build/frames/`. **Open the image and
   look at it.** You cannot judge a video you have not seen. Fix and repeat until every tile is good.
5. **Lint** — `npm run check -- <slug>` reports clipped / overlapping / tiny text, dead air, silent beats, scene errors.
6. **Render** — `npm run render -- <slug>` → `videos/<slug>/out/<slug>.mp4` (1080p30, ~1 min of render per min of video).
7. **Thumbnail** — design `thumbnail.js` (2–3 variants; `docs/thumbnails.md`), `npm run thumb -- <slug>`, and **open
   `build/thumbs/review.jpg`** (each variant as a YouTube feed card and at phone size). One picture, two to four words.
8. **Publish kit** — write `meta.js` (`thumbnail: { variant }`), then `npm run meta -- <slug>` → title, description with
   chapter timestamps, tags, hashtags, thumbnail and captions in `out/` (see "Publishing metadata" below).

Fast loops: `frames --scene a,b` (seconds), `frames --at 42.5` (one full-res PNG), `render --draft --scene a` (quick
half-res clip with audio), `npm run dev -- <slug>` (live player for a human).

## script.js

```js
export default {
  title: 'My video',
  theme: 'night',                                   // night | paper | chalk | dawn — override per scene
  voice: { provider: 'kokoro', voice: 'af_heart', speed: 0.93 },
  lexicon: { SaaS: 'sass', n8n: 'N eight N' },      // on-screen spelling → how to pronounce it
  music: { preset: 'warm' },                        // warm | focus | bright | deep | (music: false)
  scenes: [
    { id: 'hook', hud: false,
      beats: [
        { id: 'fail', say: "Most products don't fail because they're bad." },
        { id: 'quiet', say: 'They fail quietly.' },
        { id: 'pause', hold: 1.5 },                 // silent beat
      ] },
    { id: 'step-one', chapter: 'Who', theme: 'paper', transition: 'wipe', beats: [ /* … */ ] },
  ],
};
```

- Scene: `id` (= file name), `chapter` (HUD label + progress segment), `theme`, `transition`
  (`fade | wipe | iris | push | rise | zoom | cut`), `hud: false` for title/closing cards.
- Beat: `id`, `say`, optional `hold` (minimum seconds), `gap` (pause after), `lead` (pause before).
- **Pacing** (defaults; don't set `gap` globally unless you mean to override them):
  `pacing: { sentence: 0.55, beat: 0.65, question: 0.5, chapter: 1.2 }` — silence between sentences inside a beat (each
  sentence is voiced separately, so cues stay exact), after each beat, extra after a "?", and extra before a new chapter.
  Give a big line room with `lead`/`gap` on that beat. Rushed narration is the most common listener complaint.
  **Use `pacing: 'natural'` for new videos** (or `{ natural: true, sentence: 0.55 }` to adjust): longer breaths, real pauses at
  commas, and more air after longer sentences. Place an exact pause anywhere with a mark: `say: "So, [0.6] let's delete it. [1.6]"`
  (seconds; never shown or spoken). Put marks before a punchline and after a surprising fact, and keep voice speed near 0.9.
- Changing narration → run `build` again. Changing only scene code → no rebuild needed.
- Voices: Kokoro `af_heart` (default), `af_bella`, `am_michael`, `am_fenrir`, `bm_george`, `bf_emma`… For premium narration set
  `voice: { provider: 'elevenlabs', voice: '<voice id>' }` with `ELEVENLABS_API_KEY`, or `provider: 'openai'` with
  `OPENAI_API_KEY`, or `provider: 'command'` with any CLI TTS (see `engine/node/tts.mjs`).

## A scene

```js
export default function ({ kit, tl, beat, cue, sfx, onFrame, W, H }) {
  kit.bg('aurora', { colors: ['a5', 'a4'] });

  const title = kit.h2('Pick *one* channel.', { x: 140, y: 196 });   // *accent*  **bold**  [text]{a3}
  kit.reveal(title, beat('pick').start, { by: 'words' });
  kit.mark(title.querySelector('.hl'), cue('pick', 'one'), { type: 'circle', color: 'a2' });

  const sk = kit.sketch();                                            // hand-drawn layer
  const arrow = sk.arrow(300, 700, 900, 520, { stroke: 'a1' });
  kit.draw(arrow, cue('pick', 'channel') - 0.2, { sfx: true });
}
```

- The stage is **1920 × 1080 px**. Position with `{ x, y, w, h }`, or flow inside `kit.center()/row()/col()/grid()`.
- All times are **seconds from the start of this scene**. `beat(id)` → `{ start, end, dur, mid }`;
  `cue(beatId, 'phrase')` → when that phrase is spoken (first match — use a longer phrase to disambiguate).
- Start visuals ~0.15–0.3 s **before** the word so they land on it.
- Colours are tokens: `ink dim mute bg a1 a2 a3 a4 a5` (amber, coral, mint, sky, violet). They adapt to the theme.
- Raw DOM, SVG, CSS (`kit.css()`, auto-scoped to the scene) and GSAP (`tl`) are all fair game.

## Hard rules (the renderer is deterministic — keep it that way)

1. **Everything animates on `tl`** (or through kit helpers, which use it) or inside `onFrame(t => …)`.
   Never CSS animations/transitions, `setTimeout`, `requestAnimationFrame`, or `tl.call()` for visual state.
2. **No `Math.random()`** and no `stagger: { from: 'random' }` — frames render in parallel browsers. Use `kit.random(seed)`.
3. **No network, no images.** Icons come from `kit.icon('name')` (lucide), art from `kit.sketch()` / SVG / CSS.
4. **Text ≥ 24 px**, inside the frame (keep 120 px side margins, 110 px top, 90 px bottom).
5. **Never leave the picture still for more than ~4 s**, and something must change at every beat.
6. Don't claim a video is done until you have looked at frames of every scene and `check` shows 0 errors.

## Publishing metadata

`videos/<slug>/meta.js` holds the words; the command supplies everything that must be exact. The starter is
`templates/video/meta.js`.

```js
export default {
  title: 'SaaS Distribution Playbook: 4 Growth Engines and Where AI Helps',
  altTitles: ['…', '…'],                       // other angles for A/B tests
  description: `Promise in the first 150 characters.\n\nWhat you will learn\n- …\n\nChapters\n{chapters}`,
  hashtags: ['SaaS', 'Startups'],              // 3–5, one word each
  tags: ['saas marketing', 'go to market strategy'],
  thumbnail: { variant: 'hero' },              // designed in thumbnail.js (fallback: { scene, beat } or { at } still)
  chapters: { intro: 'When anyone can build', who: 'Step 1: Who it is for' },   // optional label overrides by scene id
  posts: { x: '…', linkedin: '… {hashtags}' },      // optional copy for other platforms
};
```

`npm run meta -- <slug>` writes `out/youtube.txt` (paste-ready), `out/metadata.json` (for upload scripts),
`out/thumbnail.jpg` and `out/<slug>.srt`. It fails on anything a platform would reject: title over 100 characters,
description over 5,000, tags over 500 in total, `<` or `>` anywhere, hashtags with spaces.

- **Chapters are computed, never typed.** They come from each scene's `chapter` and the measured timeline. Scenes with
  no label join the previous chapter; chapters under 10 s are merged; the first is always `0:00`. Re-run `meta` after
  any narration change.
- **Title:** main search phrase first, one specific promise, under 70 characters, no clickbait the video doesn't pay off.
- **Description:** the first line is the pitch (it is all most people see). Then what the viewer will learn, tools or
  sources mentioned, `{chapters}`. Plain URLs only — never invent links, handles, sponsors or statistics; leave them out
  and tell the user what to add.
- **Tags:** 10–20 phrases a person would actually type, specific before broad. **Hashtags:** 3–5; the first three show
  above the title.
- **Thumbnail:** design it in `thumbnail.js` (see `docs/thumbnails.md`): one hero picture, two to four huge words that
  add to the title, a curiosity gap, nothing in the bottom-right corner. Check the review sheet at phone size. Offer the
  other variants for YouTube's Test & compare.

## Shorts (vertical, 15–60 s)

A Short is its own video folder (e.g. `videos/<slug>-short/`) that promotes a long video with its strongest hook.
Start one with `npm run new -- <slug>-short --short` (vertical notebook starter, Shorts pacing, `meta.js` with
`related`). Set `related: '<long slug>'` in its `meta.js`: `meta` then prints the *Related video* line to set in
YouTube Studio, and skips chapters and custom thumbnails, which Shorts don't use.
In `script.js` set `size: { w: 1080, h: 1920 }`, `captions: true`, `hud: false` on every scene, and tighter pacing
(`pacing: { natural: true, sentence: 0.55, beat: 0.7, question: 0.3, chapter: 0 }`, voice speed about 0.93). The same commands work: build,
frames, check, render, meta. Make 2–3 Shorts per long video, each a different angle. Shape: a claim the viewer can test (best) or the hook question in the first 2 s, one surprising sourced fact, one picture of why,
then "full video ↓" (set the full video as the Short's *Related video* in YouTube Studio).

- Design in a 1080-wide column with 80 px side margins. Keep all text between y 160 and y 1250: YouTube draws the
  title, buttons and captions area over the bottom, and buttons over the right edge. `check` warns about both.
- Reuse the long video's helpers by import (`import { glow } from '../../<slug>/scenes/_helpers.js'`).
- Claims must come from the long video's `sources.md`; put a short source label on screen.

## Definition of done

- [ ] 4–8 minutes, one clear thesis, a hook in the first 10 seconds, a concrete takeaway at the end
- [ ] At least four insights from the insight bar (`docs/craft.md` §1b), each sourced in `sources.md`, and a one-line
      uniqueness check against the top search results
- [ ] Every scene inspected via `frames`; no overlaps, nothing cut off, nothing cramped or lost in empty space
- [ ] `npm run check` → 0 errors, warnings fixed or consciously accepted
- [ ] `npm run render` succeeded; report the output path, duration and anything not verified (you cannot hear the audio —
      say so, and list any names or acronyms the listener should spot-check for pronunciation)
- [ ] `npm run thumb` → review sheet opened; every variant readable at 168 px, one picture, ≤ 4 words
- [ ] `npm run meta` → 0 errors

## Sharing the kit

`npm run pack` → `dist/inkmotion-kit.zip` (no `node_modules`, no build output). The recipient unzips, runs
`npm install` and `npm run doctor`, and points their agent at this file.
