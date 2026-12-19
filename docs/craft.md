# Craft — what makes these videos good

The engine guarantees sharp pixels and exact sync. Whether the video is *good* is decided here.

## 1. Script (do this first, and spend real time on it)

- **One thesis.** Write it as a sentence before anything else ("Distribution is the product"). Every scene serves it.
- **Shape for 4–8 minutes** (≈ 600–1,100 words; the default voice lands near 150 words/min overall):
  1. *Cold open* (10–20 s): a tension or a surprising claim. No "in this video".
  2. *Title card* (≤ 10 s): the thesis and the promise.
  3. *The problem / the trap* (20–30 s).
  4. *3–7 numbered moves*, 20–40 s each: claim → concrete example → how to do it.
  5. *The system* — how the moves connect.
  6. *The caveat* — where this breaks. It buys credibility.
  7. *A dated action plan*, then a one-line close that echoes the open.
- **Write for the ear.** Short sentences. Concrete nouns. Second person. Practitioner voice ("a rule I use"), not a
  textbook. Numbers as words when it reads better aloud ("twenty thousand a year").
- **One beat = one thought = one visual moment.** Keep beats under ~9 s; split long sentences into several beats.
  Lists are great for sync: "Listen. Create. Distribute." gives you three cue points.
- **Be honest.** No invented statistics. If you illustrate with numbers, make them obviously illustrative.
- Add anything the voice may mangle to `lexicon` (acronyms, product names).

## 1b. The insight bar: go beyond the standard explainer

Most explainers on a popular topic say the same textbook things. A viewer should leave with something they could not
have got from the top three search results. Before writing the script, pick **at least four** of these from the claim
ledger (every one sourced, labelled in `sources.md`), and build scenes around them, not around the textbook summary:

1. **The primary-source detail.** A number, method or sentence from the original paper that summaries leave out
   (Hodgkin & Huxley's equations predicted 18.8 m/s; they measured 21.2).
2. **How we know.** The experiment that settled it, told so the viewer could imagine running it, and what it could not
   prove (Loewi's two frog hearts; Helmholtz timing a frog nerve).
3. **The worked number.** Compute something on screen from sourced quantities, in human terms (a signal from toe to
   brain at ~50 m/s takes tens of milliseconds; light would take a few nanoseconds). Label the arithmetic as yours.
4. **The misconception, dissected.** Not just "myth: false", but why it is believable and what the evidence shows.
5. **The live demo.** Something the viewer tests on themselves while watching (an illusion, a mirror-letter trick,
   a timing test). It turns a claim into an experience.
6. **The frontier.** What is still unknown or disputed, who disagrees, and what result would settle it. Say
   "nobody knows yet" when that is true; it is rarer and more interesting than false certainty.
7. **The cross-link.** A real connection to another field (nerve fibres and telegraph cables share the same equation;
   predictive coding and language models share a goal). Only if a source makes the link.
8. **The scale shift.** Make a number felt (86 billion neurons: counting one per second takes about 2,700 years).

**Uniqueness check.** Read the titles and descriptions of the top results in the topic report. Write one line in
`sources.md` saying which of your insights they don't promise. If the answer is "none", dig further before scripting.

**Never fake depth.** An insight that cannot be sourced is cut, not softened into a vague claim. Synthesis and
analogies are allowed, labelled as such.

## 2. Visual language

- **Show, don't caption.** The screen must never be a transcript of the narration. Put 3–7 words on screen and let the
  picture carry the idea: a diagram, a mock UI, a sketch, a number.
- **One idea on screen at a time.** When the idea changes, clear the stage (`kit.exit`) and build the next layout.
  A 30 s scene usually has 3–4 distinct layouts.
- **A consistent frame.** Kicker + headline top-left (`x:140, y:150 / 196`), content below from `y≈350`. Break the
  frame deliberately for big moments (centred statements, title cards).
- **Mix three registers** — this is the kit's signature:
  - *Motion graphics*: cards, chips, windows, charts, counters. Crisp, confident.
  - *Sketch*: `kit.sketch()` shapes drawn on with `kit.draw()`, `kit.mark()` underlines/circles, `kit.hand()` notes.
    Human, opinionated. Use it for commentary and emphasis.
  - *Kinetic type*: one sentence, huge, revealed word by word. Use it for the lines people should remember.
- **Themes carry structure.** Alternate `night` (default), `paper` (sketch-heavy), `chalk`, `dawn` between chapters so
  the viewer feels progress. Never mix themes inside a scene.
- **Colour means something.** Pick one accent per concept and keep it (e.g. a4 = content, a3 = outbound). a1 is the
  universal highlight; a2 is warning/negation.
- **Scale contrast.** Headline 80–110 px, body 30–40 px, one hero number 150–250 px. Timid sizes look amateur.
- **Fill the frame.** Content should span most of the 1680 × 880 safe area. A small diagram floating in empty space
  is the most common failure — check the contact sheet for it.

## 3. Motion

- **Sync to the words.** Each new noun in the narration should make something appear, ~0.2 s early
  (`cue('beat', 'word') - 0.2`). This is what makes it feel edited by a human.
- **Entrances are quick, exits quicker.** 0.5–0.8 s in, 0.35–0.45 s out. Defaults are tuned; don't slow them.
- **Stagger groups** (`kit.stagger`, `kit.pop(list)`), never everything at once.
- **Keep it alive between beats:** `kit.float`, `kit.spin`, a `kit.particles` layer, `kit.camera(...).drift()`,
  `kit.pulse` on the thing being discussed.
- **Sound is half the polish.** `sfx('pop')` on pop-ins, `{ sfx: true }` on sketch draws, `sfx('chime')` /
  `'success'` on payoffs, `'thud'` on a big headline. Sparingly — a few per beat at most.
- **Vary transitions** (`wipe`, `push`, `rise`, `zoom`, `iris`) at chapter changes; use `fade` inside a chapter.

## 4. The review loop (non-negotiable)

After writing or changing a scene: `npm run frames -- <slug> --scene <id>`, then **read the JPG**. Ask of every tile:

1. Is anything overlapping, cut off, or too small to read on a phone?
2. Is the frame balanced, or is everything huddled in one corner?
3. Does this tile look different from the previous one? (If not, the beat has no visual.)
4. Would a stranger understand the idea with the sound off?
5. Is it *beautiful*? If it looks like a slide, add depth: a sketch annotation, an icon, a glow, a bigger number.

Then `npm run check`. Then render.
