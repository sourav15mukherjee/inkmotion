# Choosing topics

A well-made video on a topic nobody searches for, or one that twenty big channels already covered, gets few views.
The topic finder ranks candidate topics before any script is written. Do this step before `npm run new`.

## The loop

```bash
npm run topics -- expand "neuroscience of memory" --deep     # what people actually type → research/<name>/suggestions.txt
# write research/<name>/topics.js  (copy templates/research/topics.js)
npm run topics -- score <name>                               # → research/<name>/report.md and report.json
```

1. **Expand.** Run `expand` on 3-6 seeds in the field. It collects YouTube search suggestions (plain, plus "how", "why",
   "what is", "what if"; `--deep` adds seed + a..z). Suggestions are phrases real people type, ranked by popularity.
2. **Write candidates.** 20-60 entries in `research/<name>/topics.js`. Each `q` is a search phrase a viewer would type, not
   a clickbait title. Mix: phrases straight from `suggestions.txt`, and your own angles on them. Give each a `barrier`
   (rubric below) and a one-line `why`: the angle nobody is taking. Add 2-3 obviously saturated topics as controls; if
   they don't score low on supply gap, distrust the run.
3. **Score.** Read `report.md`, not just the table. Open the top competitors and outliers it links.
4. **Choose.** Prefer: score in the top third, an angle you can state in one sentence, a barrier of 3+, and a topic
   that fits this kit (something that can be *shown moving*: a mechanism, a simulation, a process, a number that grows).
   Tell the user the top 3-5 with the evidence and let them pick.

## What the score means

With `YOUTUBE_API_KEY` set: **40 × demand + 30 × supply gap + 15 × small-channel outliers + 15 × barrier**. Without it:
**70 × demand + 30 × barrier**, and the report says competition was not measured. Never present a demand-only run as a
competition analysis.

| Signal | Source | Why it matters |
|---|---|---|
| Demand | median views of the top 10 YouTube results; Wikipedia monthly pageviews; number of YouTube search suggestions | people look for this |
| Supply gap | long-form videos in the top 25 from the last 2 years with 50k+ views; channels with 1M+ subscribers in the results | fewer strong recent videos = room for a new one |
| Outliers | long-form videos (3+ min) with ≥ 3× more views than their channel has subscribers, channel ≤ 100k | the clearest sign of demand that big channels are not meeting; also what a small channel can achieve |
| Barrier | your judgement, 1-5 | hard-to-make videos stay uncopied longer |
| Context only | Wikipedia 3-month trend; Hacker News stories (12 months) | rising interest; tech-audience buzz |

All of these are proxies. YouTube does not publish search volume. The ranking says what to research next, not how many
views a video will get.

### Barrier rubric

1. A summary of the Wikipedia page would do.
2. Needs a good textbook and careful explanation.
3. Needs papers, maths, or reading a codebase.
4. Needs a simulation or visual built from scratch (this kit's edge: real algorithms running on screen).
5. Needs original analysis, data, or expert synthesis across fields.

## The YouTube API key (for competition data)

Free, made by the user, not by the agent:
Google Cloud console → create a project → enable "YouTube Data API v3" → Credentials → Create API key (restrict it to
that API). Then set it for the session: `$env:YOUTUBE_API_KEY = '…'` (PowerShell) or `export YOUTUBE_API_KEY=…`.
Never write the key into a file in this kit.

Quota (per Google's docs): 100 searches a day; each scored topic uses 1 search plus 2 cheap calls. Results are cached
for 7 days in `research/.cache/`, so re-running a report costs nothing; `--fresh` ignores the cache, `--limit N` scores
only the first N, `--no-youtube` skips competition.

## Researching a chosen topic (the claim ledger)

Once a topic is picked, research it before writing a word of script; a background research agent works well. Ask for
`videos/<slug>/sources.md` with:

- **Verified claims**: claim, source (DOI or URL), and a label: `[V]` read in the source itself, `[S]` reliable
  secondary, `[U]` unverified. Exact numbers in the source's own wording.
- **Insight candidates**, ranked by surprise × solidity, sorted into the categories of the insight bar in
  `docs/craft.md` (primary-source detail, how we know, worked number, misconception, live demo, frontier, cross-link,
  scale shift). Ask specifically for the original experiments, what is still disputed, and numbers that can be
  worked on screen.
- **Unverified or contested**: what not to state as fact, and how to word it if used ("he later said…").
- **Myths to avoid**, with the evidence against each.
- **Uniqueness check**: what the top results in the topic report promise, and which insights they don't.

Prefer primary papers, then textbooks and university or society pages. Never invent a citation; mark it `[U]`.

## Honesty rules

- Report numbers as the tool found them, with the date. Do not round a demand-only run into "low competition".
- Barrier scores are your judgement; say so.
- A high score is a reason to research a topic, not proof it will work. After publishing, the real signal is the video's
  click-through rate and retention in YouTube Studio; ask the user for them and update the next round of candidates.
