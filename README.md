# inkmotion

A self-contained kit that lets any coding agent make narrated, animated explainer videos **entirely from code**:
hand-drawn sketches, motion graphics, kinetic type, human-sounding narration, generated music and sound effects.
No image generation, no stock assets, no API keys required. Everything renders locally on your machine.

```bash
npm install
npm run doctor
npm run new -- my-first-video          # starter in videos/my-first-video/
```

Then open the folder in your agent and say: **"Read AGENTS.md and make a video about …"**

## Works with any agentic harness

The kit is plain Node, HTML and CLI commands, so any coding agent that can read files and run a terminal can drive it:

| Harness | Picks up |
|---|---|
| Claude Code | `CLAUDE.md` (→ `AGENTS.md`) and the `inkmotion` skill in `.claude/skills/` |
| Codex, Cursor, Antigravity, DeepSeek-based and other agents | `AGENTS.md` |
| Gemini CLI | `GEMINI.md` (→ `AGENTS.md`) |

The agent writes the script and scenes, runs `build`, looks at the contact sheets from `frames`, fixes what it sees,
runs `check` and `render`, then designs a thumbnail and writes the publishing metadata. Agents that can view images do
best, because the review loop depends on looking at frames.

## What's inside

| | |
|---|---|
| `AGENTS.md` | the workflow and rules |
| `docs/craft.md` | script structure, visual language, motion, the review loop |
| `docs/scene-api.md` | everything a scene can call |
| `docs/thumbnails.md` | designing thumbnails as stills built with the kit |
| `docs/research.md` | the topic finder: demand, competition and barrier to entry |
| `docs/lessons.md` | gotchas and insights from real productions |
| `engine/` | timeline, narration, audio synthesis, deterministic renderer, lint, contact sheets |
| `templates/` | starters copied by `npm run new` and the topic finder |

Your own videos live in `videos/<slug>/` and research in `research/<name>/`. Both folders are gitignored, so your
work stays local unless you choose to commit it.

Commands: `new · build · frames · check · dev · render · thumb · meta · topics · pack · doctor` (run `npm run ink` for flags).

**How it works.** Narration is synthesized per sentence (Kokoro locally by default; ElevenLabs/OpenAI/any CLI optional)
and measured, which fixes the timeline. Scenes are plain HTML/SVG animated on a paused GSAP timeline. Headless Chrome
seeks that timeline frame by frame in parallel and ffmpeg encodes the result with the mixed audio.

**Requirements.** Node 18+, Chrome or Edge (or `npx playwright install chromium`), ffmpeg (system or bundled).
The Kokoro voice model (~330 MB) downloads on the first build. The topic finder's competition data needs an optional
`YOUTUBE_API_KEY` in your environment; never commit it.

## Licence

inkmotion is released under the [MIT License](LICENSE). Videos you make with it are yours.

Third-party packages keep their own licences and are installed from npm, not bundled here: GSAP (GSAP Standard
"no charge" license), rough.js (MIT), lucide (ISC), Fontsource fonts (SIL OFL), Kokoro TTS (Apache-2.0) and
Playwright (Apache-2.0). Check them if you redistribute or build a product on top.
