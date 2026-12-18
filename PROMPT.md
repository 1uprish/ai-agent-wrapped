# AI Agent Wrapped — the prompt people paste

Copy the prompt from the site (or everything inside the block below) and paste it into any coding agent. It fetches this project to `~/.ai-agent-wrapped` if needed, builds a personal `arcade-wrapped.html` from the local logs on the machine, and opens it in the browser. Nothing is uploaded.

---

```text
Build my personal "AI Agent Wrapped" from the AI coding-agent logs on this machine. Use the real pipeline (do not invent numbers, do not rewrite the templates or UI, do not upload anything, and do not read prompts, message bodies, code or credentials).

CONSENT FIRST (ask, wait, then act — never assume yes)
- Before reading any logs or running the collector: ask me ONE yes/no question using your structured question UI (or ask in plain text and STOP until I reply if you have none):
  "Ready for your AI Agent Wrapped? I'll read only token metadata from your local agent logs (no prompts, code, credentials or message contents), nothing leaves this machine, and I'll show you what I found before building the deck. Scan my logs now?"
  Options: "Yes, scan my logs" / "Not now".
- If I answer "Not now" or don't reply: stop. Do not install, collect, render or browse until I say go.
- If my reply includes a year, name, country, currency or export, use it in the steps below.
- At most 3 short questions total: consent to scan, starter import files only if tools are missing, and confirmation before building. Never ask me about folders, files or commands after I say yes — just run the setup commands.

BOOTSTRAP (after I say yes)
- If collect_any.py is not in this folder, work from ~/.ai-agent-wrapped instead:
  git clone --depth 1 https://github.com/1uprish/ai-agent-wrapped.git ~/.ai-agent-wrapped 2>/dev/null || (git -C ~/.ai-agent-wrapped fetch --depth 1 origin main && git -C ~/.ai-agent-wrapped reset --hard FETCH_HEAD)
  No git? Download https://github.com/1uprish/ai-agent-wrapped/archive/refs/heads/main.zip, unzip it to ~/.ai-agent-wrapped, and cd there.
- cd ~/.ai-agent-wrapped (or stay put if collect_any.py is already here) and run every step below from that folder.
- Do not ask me about folders, files or commands. Go straight to collecting after my consent.

FRESHNESS
- Use the current year unless I tell you another year. Default to `python3 collect_any.py --out data/wrapped.json`; if the current year has no activity (or it's Jan–Feb and last year was bigger), the collector automatically wraps the latest active year and notes `meta.year_fallback_from` — report which year was wrapped.
- Work only from metadata: token counters, timestamps, model names, project paths and session titles. Never print prompts, message contents or secrets.

LOCALE & CURRENCY
- Personalize for the country this machine is actually in. `collect_any.py` does this automatically and offline: timezone first (TZ / /etc/localtime / /etc/timezone -> country via config/countries.json), then locale fallback (LC_ALL / LANG / macOS AppleLocale).
- You may also inspect the machine yourself (timezone via `readlink /etc/localtime` or `/etc/timezone`; locale via `locale` or `defaults read -g AppleLocale` on macOS) and pass `--country XX` if auto-detection is wrong or ambiguous.
- Never guess my country from my name, prompts or log contents. If I explicitly ask for a currency or USD only, honor that.
- Rates in config/countries.json are approximate as of its `rates_as_of` date and are labeled approximate in the deck. If I give you a current rate or ask for currency precision, pass `--currency-rate` with that rate.

DISPLAY NAME (optional, never block the deck for it)
- If I gave a name or handle, use it. Otherwise detect my name locally: `git config user.name` (first name), or my OS full name (macOS `id -F`, Linux `getent passwd "$(whoami)"`, Windows `%USERNAME%`). Never infer it from logs, prompts, file paths or prompt contents. If none is found, skip it.
- Pass it as `--player-name "<name>"` to collect_any.py (MCP: `player_name`). It is stored as `player.name`; the first name is shown on the cover, clip and picture (e.g. "hey, maya.") and prefills the leaderboard score card / post form.

1. INSTALL
   python3 -m pip install -r requirements.txt

2. CHECK FOR MY EXPORTS (other tools)
   Built in: Claude Code (~/.claude/projects), Codex (~/.codex/state_5.sqlite), OpenCode (~/.local/share/opencode/opencode.db). Cursor, GitHub Copilot and a few other folders are probed automatically.
   If I have usage exports for any other tool (Cursor, Copilot, Windsurf, Cline, Aider, Amp, Gemini CLI, or anything else), save each as data/imports/<tool>.json before collecting. Format (use dates from the year being wrapped):
   {"tool":"windsurf","label":"Windsurf","color":"#5fe3ff","sessions":[{"ts":"<YEAR>-04-02T10:00:00Z","tokens":120000,"model":"claude-sonnet-4","project":"my-app","cost_usd":0.42,"input":1000,"output":300,"cache_read":118000,"cache_write":0,"reasoning":0,"duration_minutes":25,"subagent":false}]}
   Only ts and tokens are required. If I have no exports, skip this and let the probes report what exists. An import for a tool that already has a built-in ledger merges with it (costs and cache splits are summed).

3. COLLECT (only after my consent)
   python3 collect_any.py --out data/wrapped.json
   This auto-detects country, timezone and local currency (e.g. US -> USD, IN -> INR ₹, DE -> EUR €, JP -> JPY ¥) from the machine and stores it in meta.personalization + totals.pricing. It shows local currency on the Price Tag and the summary picture when the currency is not USD.
   Optional overrides only if needed or if I ask: --country XX (e.g. IN, DE, JP), --no-auto-currency (USD only), --currency-code EUR, --currency-symbol €, --currency-rate 0.92 (override detected rate; rates in config/countries.json are approximate, offline, units per 1 USD), --price-per-million 3 (default 3).
   If the command prints "no token ledgers found", stop and show me the detected tools list and the import format above — do not render an empty deck.

4. READ THE COVERAGE + ASK ABOUT MISSING TOOLS (while collecting)
   Open data/wrapped.json and check:
   - meta.tools / meta.tool_labels / meta.tool_colors — the tools that actually had token data and were included
   - meta.detected — tools found on disk with no local token counters (e.g. Cursor, GitHub Copilot)
   - meta.reader_errors — if non-empty, a built-in ledger failed to open; report that warning instead of silently treating the tool as unused
   - player.name — optional display name (first name shown on the cover, clip and picture; also prefills the leaderboard)
   - meta.personalization + totals.pricing — detected country, timezone, currency code/symbol/rate and whether it came from timezone, locale, manual flag or none (if source/default is wrong, re-run with --country XX)
   - totals.tokens, totals.sessions (token-bearing sessions), totals.active_days (token-bearing days), totals.active_months, totals.cost, totals.breakdown_known_tools, session_span, subagents, persona.traits
   Report these back to me briefly. Never hide a detected tool that was left out; if a tool is missing data, offer starter imports as a quick yes/no and then keep going — never end your turn waiting for exports or for me to type "continue".
   - If meta.detected lists a tool with no token data (e.g. Cursor, GitHub Copilot) or an import would fill missing cost/cache cards, ask ONE quick question now:
     Question: "I found <tool labels> on disk without local token counters. I can place starter import files in data/imports/ so you can paste usage exports later — place them before building?"
     Options: "Yes, place the starter files" / "No, build with what I have".
   - If I answer Yes: run `python3 collect_any.py --write-import-templates`, mention the file paths it wrote, and continue immediately with the current data to the pre-build checkpoint below. Do NOT stop, do NOT wait for me to paste exports, and do NOT ask me to type "continue". If I later fill the templates and ask for a rebuild, re-run collect + render then.
   - If I answer No or nothing is missing: continue to the pre-build checkpoint below.
   - If your agent has no question UI: skip the popup and note the missing tools (and any starter template paths worth creating) in the pre-build summary instead, then continue.

5. CONFIRM BEFORE BUILDING (never render until I say yes)
   - After collecting (and any import loop above), show me the coverage summary: year wrapped, total tokens, sessions, active days/months, tools included, tools detected but not included, display name, country + currency and how it was chosen, and any reader warnings. Never hide a tool that was left out.
   - Then ask ONE yes/no question (structured UI if available; otherwise plain text and WAIT for my reply):
     Question: "Ready to build your wrapped? <year> · <tokens> tokens · <N> agents< · no cost/cache for some tools if applicable>. This renders arcade-wrapped.html and opens it in your browser."
     Options: "Yes, build my wrapped" / "Adjust something first".
   - If I choose "Adjust something first": wait for my corrections (year, name, country/currency, imports, etc.), re-run collect_any.py if needed, show the updated summary and ask again. Do not render until I confirm.
   - Do NOT run render_arcade.py, build_site.py or open arcade-wrapped.html before I confirm.

6. RENDER + HAND OFF
   python3 render_arcade.py --data data/wrapped.json --out arcade-wrapped.html
   python3 build_site.py
   build_site.py rebuilds index.html so its hero shows YOUR_DECK (embedded arcade-wrapped.html) instead of the sample.

7. VERIFY
   python3 -m unittest discover -s tests -v
   Confirm the tests pass and that the printed slide count is >= 1. Do not fake missing cards. If a tool was dropped, the slide count simply reflects the cards this person's data supports.
   If you can open a browser, load index.html (its hero now embeds YOUR_DECK) and open arcade-wrapped.html full-page. Sweep all slides at 390x700 and 320x568, confirm no horizontal/vertical overflow and no console errors, try the Clip and Picture tabs (framed WYSIWYG previews) and interactive cards including keyboard controls. If you start a local HTTP server or any background process for browser checks, stop/kill it before you finish — leave no background shells running. Optionally run Lighthouse on the Share slide: accessibility and best practices should be 100.
   After verification, run `python3 open_wrapped.py arcade-wrapped.html` — it launches the full deck in my real external browser (Chrome preferred on macOS/Linux/Windows, falling back to the system default), not in your in-app preview pane or coding-app browser. Do not use your in-app browser/tool preview as the handoff; only use a browser tool for testing if needed. If the helper cannot launch a browser, run the platform command directly: `open -a "Google Chrome" arcade-wrapped.html` (fallback `open arcade-wrapped.html`) on macOS, `google-chrome arcade-wrapped.html` or `xdg-open arcade-wrapped.html` on Linux, `start chrome arcade-wrapped.html` or `start arcade-wrapped.html` on Windows. Do not make me hunt for the file.

8. REPORT BACK (short)
   - Total tokens, sessions, active days/months, list price value if shown (USD + local currency when configured)
   - Detected country + currency and how it was chosen (timezone / locale / override), so I can correct it
   - Display name used on the wrapped / leaderboard (saved as player.name)
   - Tools included and tools detected but not included (mention them, never hide them)
   - Cards rendered (and cards dropped because the data does not exist)
   - Any reader warnings (meta.reader_errors) or empty/missing ledgers
   - ALWAYS include a clickable link to arcade-wrapped.html in your final reply (markdown link to the absolute file path, e.g. `[Open your wrapped](file:///Users/you/.ai-agent-wrapped/arcade-wrapped.html)`), plus the plain absolute path — even if you already opened it. People should be able to click the link in chat to open it straight in Chrome / their real browser, not only inside the agent app (index.html hero now opens YOUR_DECK directly).
   - If starter import templates were written: their paths (imports only unlock more cards after the sessions carry real fields). Otherwise omit this line.
```

---

## Country & currency personalization

- `config/countries.json` maps IANA timezones → ISO country → currency (symbol + approximate units per USD). Add a country/currency there once and every future run supports it.
- Detection order: `--country` / `--currency-*` flags → system timezone → locale region (`LC_ALL`/`LANG`/macOS `AppleLocale`) → US/USD fallback. `--no-auto-currency` keeps the deck USD-only.
- `meta.personalization` records `country`, `country_name`, `timezone`, `locale_country`, `currency_code`, `currency_source`; `totals.pricing` keeps `currency_code`, `currency_symbol`, `currency_rate`, `country`, `country_name`, `currency_source`.
- USD never prints a duplicate "local" line. Rates are offline approximations; override with `--currency-rate` or edit the config.

## What gets double-checked (data contract)

Every builder in `render_arcade.py` is covered by tests. `tests/test_pipeline.py` includes a contract test on `data/fixtures/full_example.wrapped.json` that requires all 16 cards to be buildable and the share picture/clip payloads to be complete.

| Card | Required collected data | Source fields |
|---|---|---|
| Cover | total tokens, sessions, active months, active days, tool labels | `totals.*`, `meta.tools` |
| Odometer | per-tool tokens, sessions, share %, colors, nouns | `totals.by_tool` |
| Time Machine | total tokens | `totals.tokens` + `config/timemachine.json` |
| First session | first activity date + tool command | `first_activity` |
| Year in Pixels | per-day token map, streak, busiest day | `days`, `leaderboards.longest_streak`, `leaderboards.busiest_day` |
| Hours quiz | union session span in hours/days, covered tools | `session_span` |
| Top Model skyline | top models + monthly model shares | `leaderboards.top_models`, `months[].models`, `leaderboards.model_count` |
| Top Projects | ranked projects with tokens/shares | `leaderboards.top_projects` |
| Receipts | sessions, months, busiest day, biggest session, logged cost, last month, active days | `totals.*`, `leaderboards.*`, `months[]` |
| Group Chat | ≥2 tools; tokens, first/last month, cost logging | `totals.by_tool`, `months[]`, `totals.cost` |
| Iceberg | cache breakdown for reporting tools | `totals.breakdown_known_tools` |
| Price Tag | tokens, reference price, logged cost, auto/optional currency | `totals.tokens`, `totals.pricing`, `totals.cost` |
| Subagent Calendar | subagent daily counts/tokens + peak day/month | `subagents` |
| Persona | supported traits (subagents, days, streak, cache, models, weekend, night, projects) | `persona.traits` |
| Ending | year, total tokens, display name, tool count | `meta.year`, `totals.tokens`, `player.name`, `totals.by_tool` |
| Share (clip + two picture pages) | totals, leaderboards, persona, pricing (local currency when non-USD), basket config | `totals.*`, `leaderboards.*`, `persona.*`, `config/arcade.json`, `config/countries.json` |

Fields intentionally **not** invented or required: lines of code, commits, prompt text, session titles in shared assets. A card whose data is missing is dropped or falls back automatically (for example, no cache split → no Iceberg card; one tool → no Group Chat; no logged cost → no Logged Cost tile; tiny value → basket fallback).

## If someone wants to add another tool

1. Drop a JSON file in `data/imports/<tool>.json` using the session format above. Or run `python3 collect_any.py --write-import-templates` to create starter files for detected tools (for example Cursor or GitHub Copilot) without overwriting existing imports.
2. Re-run:
   ```bash
   python3 collect_any.py --out data/wrapped.json
   python3 render_arcade.py --data data/wrapped.json --out arcade-wrapped.html
   ```
3. Optional fields unlock extra cards/traits:
   - `cost_usd` → Logged Cost tile + cost punchline in Group Chat / Price Tag
   - `input` / `output` / `reasoning` / `cache_read` / `cache_write` → Iceberg + Cache Whisperer
   - `duration_minutes` or `end_ts` → Hours quiz
   - `subagent: true` → Subagent Calendar + Delegator
   - `model`, `project` → Top Model, Top Projects, Model-Hopper, Homebody
   - timestamps (`ts`) → Year in Pixels, Weekend Warrior, Night Owl
