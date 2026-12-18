# AI Agent Wrapped

**Your year in AI, wrapped.** A 16-card pixel-arcade year-in-review built from the coding-agent logs already on your machine — then a 12-second clip and a brag card for the group chat.

**Live site:** https://ai-agent-wrapped.pages.dev (also mirrored at https://1uprish.github.io/ai-agent-wrapped/ without the live board API).

Local-first: no accounts, no API keys, no uploads. The optional leaderboard posts only the public score card you choose to submit.

## The flow (two steps)

1. Open the site (`index.html`, or your hosted copy) and click **Copy prompt**.
2. Paste it into any coding agent on your machine. That agent fetches this project to `~/.ai-agent-wrapped` if it isn't already there, reads local ledgers, renders the deck and **opens `arcade-wrapped.html` in your browser** — your wrapped, right away.

Then tap through the 16 cards — or hit **Play / P** on the deck HUD to auto-advance the story — and share from the final slide: **Clip** (12s vertical), **Picture** (1080×1920 PNG), or **Post to board** (when the hosted leaderboard is configured). Shared clip/picture include the site URL and a “beat my score” line. The Share slide adds one-tap **X** and **IG** buttons: X opens a prewritten post with your tokens, persona and leaderboard link; IG saves a 1080×1920 Story-ready Picture, copies a caption with the leaderboard link and hashtags, and opens Instagram (or the native share sheet on mobile). If you run the prompt in January, the collector falls back to the latest year with activity instead of showing an empty new year.

If someone runs a local copy of this site, `index.html` automatically swaps its sample-deck hero for **YOUR_DECK** after `python3 build_site.py` finds a generated `arcade-wrapped.html`.

## Run it manually

```bash
python3 -m pip install -r requirements.txt   # Jinja2 only
python3 collect_any.py --out data/wrapped.json
python3 render_arcade.py --data data/wrapped.json --out arcade-wrapped.html
python3 build_site.py                        # rebuilds index.html + leaderboard.html
python3 -m unittest discover -s tests -v     # 46 guard-rail tests
```

Open `arcade-wrapped.html` (deck) or `index.html` (landing + live sample/your deck).

- **Local ledgers read automatically:** Claude Code (`~/.claude/projects`), Codex (`~/.codex/state_5.sqlite`), OpenCode (`~/.local/share/opencode/opencode.db`). Other tools (Cursor, Copilot, Windsurf, Cline, Aider, Amp, Gemini CLI, …) can be added by dropping export JSON in `data/imports/` — format in `PROMPT.md`. Run `python3 collect_any.py --write-import-templates` to create starter files for detected tools without overwriting existing imports.
- **Metadata only:** token counts, timestamps, models and project paths. Never prompt text, message bodies, code or secrets. Shared assets omit prompts, project names and session titles. The optional display name (first name) appears as a greeting on the cover, clip and picture when provided.
- **Any year / currency:** current year by default (`--year`); local currency auto-detected offline from timezone/locale (`--country`, `--currency-code`, `--currency-rate` to override).

## What's in the box

| Path | What it is |
| --- | --- |
| `prompt.txt` / `PROMPT.md` | The canonical copy-paste prompt (website embeds `prompt.txt` verbatim). |
| `open_wrapped.py` | Opens the rendered deck in the user's real external browser (Chrome preferred, system default fallback) for the prompt and MCP handoff. |
| `collect_any.py` | Reads local agent ledgers + `data/imports/*.json` → `data/wrapped.json`. WAL-safe read-only SQLite, reader warnings, optional `--player-name`. |
| `render_arcade.py` + `arcade_assets/` + `templates/arcade/` | Renders the self-contained 16-card deck (`arcade-wrapped.html`) with inlined CSS/JS/music; Share slide in `templates/arcade/slides/share.html` + `arcade_assets/reel.js`. |
| `build_site.py` + `templates/site/` | Rebuilds `index.html` and `leaderboard.html`; injects the exact prompt, embedded pixel font, sample deck, and YOUR_DECK handoff when a real deck exists. |
| `index.html`, `leaderboard.html` | Generated pages: landing (sample live deck hero, prompt panel, how-it-works, what-you-get, MCP, FAQ) and the token leaderboard (podium, filters, local `wrapped.json` rank checker, copyable score card, live board fetch). |
| `builds/*.html` | Synthetic sample decks (`multitool` is the hero sample); `data/fixtures/` holds the matching synthetic datasets. |
| `functions/api/` | Free Cloudflare Pages Functions for the live leaderboard (`GET /api/board`, `POST /api/score`), KV binding `BOARD`. |
| `config/leaderboard.json` | `api_base` for "Post to board" inside generated decks + `max_entries`. |
| `mcp_server.py` | Optional local stdio MCP server (`wrapped-mcp`): modern `2026-07-28` + legacy clients, tools `get_wrapped_prompt`, `collect_wrapped_usage`, `render_wrapped_deck`, `generate_wrapped`; `--print-config <client>` for ten clients or `all`. |
| `data/leaderboard.json` | Bundled demo roster (clearly labelled) used when no live board is reachable. |
| `tests/` | 38 pipeline/website tests + 8 MCP protocol tests. |
| `DEPLOY.md` | Free hosting + live leaderboard setup (Cloudflare Pages + KV), step by step. |

## Leaderboard

- **Hall of Tokens**: top-three podium with deterministic pixel avatars, tool filters, persona labels; “you” row computed locally from a dropped `data/wrapped.json` (parsed in-browser, never uploaded).
- **Live board**: when the site is served with `functions/api/` and KV bound, `leaderboard.html` reads `/api/board`; the deck's Ending card can post the score card to `/api/score` when `config/leaderboard.json` has `api_base`.
- **Rules**: self-reported, optional X username (`^[A-Za-z0-9_]{1,15}$`, linked to `x.com/<handle>`) or plain handle (2–32 chars), no accounts, scores public, bragging rights only. Only well-formed score fields are accepted and stored.

## MCP (optional upgrade)

```bash
python3 mcp_server.py                      # stdio server
python3 mcp_server.py --print-config all   # Claude Code, Codex, OpenCode, Cursor, Claude Desktop, Windsurf, Cline, Gemini CLI, VS Code, Zed
```

The site's MCP card has copyable config tabs for all ten clients; connect once, restart the app, then ask **“Generate my wrapped.”** The generator renders the deck and launches it in your real external browser (pass `open_browser: false` to skip the launch).

## Privacy

Everything runs on your machine. Network calls exist only for: fetching this project when the prompt bootstraps it, and — if you explicitly tap **Post to board** or load the hosted leaderboard — the public score card. `data/wrapped.json`, generated decks, project names and session titles never leave your computer.

## Hosting

See **[DEPLOY.md](DEPLOY.md)**. All free tiers: static site on GitHub Pages/Cloudflare Pages/Vercel/Netlify, live leaderboard via Cloudflare Pages Functions + Workers KV.

## License & credits

- Original code, copy, pixel art and layout: **MIT** (see [LICENSE](LICENSE)).
- Pixel display font embedded for accent labels: **Geist Pixel** by The Geist Project Authors (Vercel), used under the **SIL Open Font License 1.1** — license text in [licenses/Geist-OFL.txt](licenses/Geist-OFL.txt); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- No third-party logos, brand assets, copy, templates or code are included. All sample decks and fixture data are synthetic, generated in this repo.
