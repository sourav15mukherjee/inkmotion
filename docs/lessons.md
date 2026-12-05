# Lessons from the two example videos

Distilled from real productions (an explainer on SaaS distribution, one on the AirLLM project, and later neuroscience
videos). Read after `craft.md`. Their sources are not part of this repo; the lessons stand on their own.

## Pipeline facts
- Typical loop: script → build → frames → check → render → meta. About 1 min of render per min of video (airllm: 5:02 video, 3:38 render, 122 MB).
- A 5-minute video came out of ~750 words at ~148 wpm, 9 scenes, 3–7 beats each.
- Narration changes need `build`; scene-only changes do not. Re-run `meta` after any narration change (chapters are computed).
- `check` ends with 0 errors but a few "long beat" warnings are fine when a beat has several visual cues.

## Scene-writing gotchas (all hit for real)
- `kit.count` makes its element visible. Hide it first with `kit.reveal(..., { from: 'fade' })`, or "0 s" shows early.
- A block-level `from: 'up'/'down'` reveal overrides an anchor translate: use `by: 'words'` for anchored text.
- Wrapping text: set `nowrap: true` and reduce size (mega 138-150) for wide cards and equations; widen rungs/rows rather than letting text wrap.
- Centered multi-line kickers: `nowrap`, split into explicit lines, reveal per word, or they clip or sit off-centre.
- To fade part of a text, wrap it in a span and tween the span.
- Prefer an underline mark over a circle when the circle would cover the previous line.
- Bars near the frame edge: leave the 120 px margin (a bar of width 800 fit; wider clipped).
- Dead-air warnings are fixed with `kit.pulse`, `kit.mark`, small shakes: something must change every beat.
- Do not put `\n` inside strings via Python heredoc edits; use the Edit tool.
- Word cues are proportional estimates of when a phrase is spoken: start visuals 0.15-0.3 s early.

## Script and narration craft
- One thesis, said early and again at the end (airllm: "an honest trade of memory for time").
- Scene order that worked for an explainer: cold-open claim → title → why it spread → the fine print → the trick → the bottleneck → the loophole → what next → close with two questions the viewer can reuse.
- Lexicon respelling matters (`AirLLM: 'Air L L M'`, `NVMe: 'N V M E'`, `llama.cpp: 'llama C P P'`). The audio was never listened to; always ask the user to spot-check acronyms.
- Arithmetic shown on screen must be labelled illustrative unless sourced; unverifiable claims get an on-screen "UNVERIFIED" stamp rather than repetition.

## Research method (for topic videos)
- Read primary sources first (README, package page and changelog, the author's own post). Treat secondary blogs as leads, not facts.
- Keep a three-way split in the video and description: verified / illustrative arithmetic / unverified.
- Never invent links, stars, benchmarks or pronouns; leave them out and tell the user what to add.
- Virality "why" is synthesis, not data; say so.

## AirLLM findings (the content, in case the video is rebuilt)
- Layer-wise inference: one transformer layer in GPU memory at a time (≈1.6 GB per layer for 70B, ≈80 layers); weights re-sharded per layer on disk (safetensors, memory-mapped); model built empty on the meta device; the persisted attention cache is small (tens of MB for a short prompt) but grows per token.
- Real bottleneck: disk-bound decode. Seconds per token ≈ model size ÷ disk speed. Prefetching ≈10% (changelog v2.5). 4/8-bit block-wise compression gives "up to 3×" by reading fewer bytes. Batching amortises each layer read across prompts.
- Fine print: "4GB" is GPU memory only; disk holds the original plus shards (≈ 2 × 140 GB for 70B FP16); "without quantization" headline coexists with shipped 4/8-bit options; the author's own post says it is too slow for chatbots and better for offline analytics. llama.cpp offload is the better tool for interactive chat.
- Unverified: README claims about multi-trillion-parameter models (flagged in the video). README license badge links to another repo; the "292 s/token" figure came only from a secondary post and was not used.
- Sources: github.com/lyogavin/airllm, pypi.org/project/airllm/, huggingface.co/blog/lyogavin/airllm.

## Publishing metadata
- YouTube limits `meta` enforces: title ≤100 (warn >70), description ≤5000, tags ≤500 chars total, no `<` `>`, hashtags one word each, pitch in first ~150 chars, ≥3 chapters, chapters <10 s merged.
- Thumbnail: pick the biggest-shortest-text frame (the title/claim card); check the JPG is ≤2 MB and reads small.

## Variation across agents/LLMs (judgement, not measured)
- Expect high variation in script angle, scene ordering and visual metaphors; moderate in polish (overlaps, clipping); low in structure because the kit fixes timing, themes and helpers. The `frames` + `check` loop is what narrows the quality gap. An actual two-agent experiment was offered and declined.

## Not verified at the time of writing
- Audio by ear (voice, music, SFX taste); no fresh-agent test of the docs; saas-distribution was not re-rendered after later kit changes.

## Round 3: reading-brain and predictive-brain (2026-11-28)
- **Choose topics with `npm run topics` first.** Both were picked from a scored shortlist (reading: score 75, 1 strong rival in 2 years; predictive coding: competition gap 83). The earlier, unresearched videos got very few views; topic demand matters more than polish.
- **Research in parallel, then write.** Two background research agents produced claim ledgers (now `videos/<slug>/sources.md`); the script used only ledger claims, and on-screen visuals that are shapes rather than data are labelled "illustrative".
- **Anything you create is visible from frame 0 until revealed.** Cards, bars, custom divs: if you never call `kit.reveal`/`pop`/`stagger` on it, it shows through earlier beats. (Hit twice: a card behind earlier beats, a bar chart's axis lines.)
- **`anchor: 'tr'` with `nowrap` text can run off the right edge.** Place source/credit labels left-anchored (`x: 140, y: 950`).
- **`kit.card({ parent })` inside a flex row ignores `w`/`h`.** Use absolute cards for tiles that must be a fixed size.
- **CSS `zoom` scales a component and its `x`/`y` too.** Divide positions by the zoom factor (used to enlarge `kit.checklist`).
- **Lint's dead-air check ignores pulses.** Add a reveal, a mark or a new label to break a stretch of more than 4 s.
- **A strike-through means "not".** Striking a whole phrase can invert its meaning; strike only the word that is wrong.
- **Shared helpers work.** A scene folder can hold `_brain.js` and scenes `import { brain } from './_brain.js'` (icons used only inside a helper must also appear in a scene file or `export const icons`).
- **Illusions need exact pixels.** For "same grey" demos, compute colours so the two patches are identical on screen (e.g. light #d6d6d6 under a 45% black shadow = #767676) and show proof swatches.
- **Kokoro lexicon for names:** `Dehaene: 'Duh-ahn'`, `Changizi: 'Chan-gee-zee'`, `Rao: 'Rau'`, `Kanizsa: 'Kanitsa'`, `Helmholtz: 'Helm-holts'`, `yacht: 'yot'`. Unverified by ear.

## Round 4: viewer feedback on the published videos (2026-12-01)
- **"Some parts felt rushed."** Kokoro already leaves ~0.3–0.6 s between sentences inside one beat, so pacing needs more than that. The kit now voices each sentence separately and inserts `pacing.sentence` (0.55 s), plus `pacing.beat` 0.65, `question` +0.5, `chapter` +1.2. On the predictive-coding script this took 4:14 → 4:28 (149 → 142 wpm). Word cues are now measured per sentence, so sync got tighter, not looser.
- **Old videos keep old timing.** reading-brain and predictive-brain pin `pacing: { sentence: 0, question: 0, chapter: 0 }` so rebuilding reproduces the published MP4's timing and chapters exactly (verified: 254.338 s both ways). Do the same for any published video before changing pacing defaults.
- **"Thumbnails are plain and text-heavy."** A title-card still is a slide, not a thumbnail. Thumbnails are now designed in `thumbnail.js` (docs/thumbnails.md): one hero picture, 2–4 punch words, a curiosity gap, and a review sheet at feed and phone size. Strongest so far: the video's own hook as the picture (b|d mirrored; bump/dent discs; the same-grey checkerboard).

## Round 5: neurons (2026-12-05)
- **Framing test first.** Six phrasings of the same topic scored 57–69 (`research/neurons`); "action potential explained" is crowded (15 results from 1M+ channels) while "how synapses work" had no strong recent rival. One video covered both halves and led the title with "How neurons communicate".
- **Never round-trip a UTF-8 file through Windows PowerShell 5.1** (`Get-Content -Raw` + `WriteAllText`): it reads as ANSI and writes mojibake (`Na⁺` → `Naâº`, `≈` → `â‰ˆ`). Use the Edit tool or Node (`fs.readFileSync(f, 'utf8')`). Repair: decode the bad text as UTF-8, encode as cp1252, decode as UTF-8 again.
- **A block `from: 'pop'` reveal also overrides `anchor: 'center'`** (not only up/down). Put centred stats in a `kit.col({ align: 'center' })` box and reveal the box.
- **`fill: 'paper'` is not a token**; use `bg` for a background-coloured fill.
- **Moving dots need their start position kept** (`mpos`) so `kit.move` deltas land on target; mark deliberate pass-through overlaps with `data-overlap-ok`.
- Kokoro lexicon added: `Cajal: 'Kah-hahl'`, `Golgi: 'Goal-jee'`, `Loewi: 'Low-ee'`, `myelin: 'my-uh-lin'`. Unverified by ear.
