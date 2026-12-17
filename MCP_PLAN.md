# MCP — local `wrapped-mcp` server

**Goal:** let any MCP-capable agent app (Claude Code, Codex, Cursor, Claude Desktop…) generate someone's wrapped without copy-pasting the prompt — while keeping the promise: **local-only, metadata-only, no network, no uploads.**

The website is the instruction layer. A hosted page cannot read local log files. **`mcp_server.py` runs locally next to the logs** and wraps the same collector + renderer. The agent app talks to it over stdio; nothing leaves the computer.

---

## Status

| Phase | What | Status |
|---|---|---|
| **0** | One-page website + copy-paste prompt (`index.html`, `prompt.txt`) | **Live** |
| **1** | `mcp_server.py` — local stdio server, 4 tools + 2 resources, dual-era protocol, path jail | **Live** |
| **2** | One-block install for Claude Code / Codex / OpenCode / Cursor / Claude Desktop / Windsurf / Cline / Gemini CLI / VS Code / Zed + website install tabs | **Live** (`--print-config`, website MCP section) |
| **3** | Hosted one-click / desktop wrapper / PyPI `uvx` packaging | Later |

---

## Architecture

```
Claude Code / Codex / OpenCode / Cursor / Claude Desktop / Windsurf / Cline / Gemini CLI / VS Code / Zed
                   │  MCP over stdio (local process)
                   ▼
              wrapped-mcp  (mcp_server.py)
   get_wrapped_prompt · collect_wrapped_usage
   render_wrapped_deck · generate_wrapped
                   │  local Python calls
                   ▼
        collect_any.py · render_arcade.py
                   │
                   ▼
   data/wrapped.json · data/days.json · arcade-wrapped.html
```

- **Transport:** stdio, one JSON-RPC message per line; stdout carries MCP messages only, logs go to stderr.
- **Runtime:** Python 3.9+; stdlib protocol loop + existing Jinja2 dependency.
- **Location:** `mcp_server.py` at repo root; every file path is resolved inside the repo root (traversal/absolute/symlink escapes rejected).
- **Privacy invariant:** the server never returns raw logs, prompt text (except `get_wrapped_prompt` / `wrapped://prompt`, which return the public prompt), message bodies, project paths or session titles. Tool summaries contain counts, labels and coverage notes only.

### Protocol versions (dual-era)

- **Modern `2026-07-28`:** per-request `_meta["io.modelcontextprotocol/protocolVersion"]`; `server/discover` returns `DiscoverResult` (`supportedVersions`, capabilities, `serverInfo`, instructions). Unsupported version → JSON-RPC error `-32022` with `{supported, requested}`.
- **Legacy handshake:** `initialize` + `notifications/initialized` for `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05` (echoes the requested version if supported, else latest legacy).
- `server/discover` without `_meta` also returns `DiscoverResult`, which lets modern clients probing a stdio server detect it as modern.

---

## Tools (implemented)

### 1. `get_wrapped_prompt`
- **Input:** `{ year?, country?, currency_code? }` (all optional; appends a `SESSION CHOICES` line when provided).
- **Output:** text = canonical `prompt.txt` (+ optional session choices); `structuredContent = {text, chars, year, country}`.
- **Read-only**, no local log access.

### 2. `collect_wrapped_usage`
Runs the collector locally and writes the dataset + `days.json`.

- **Input (all optional):**
  ```json
  {
    "year": 2026,
    "country": "IN",
    "no_auto_currency": false,
    "currency_code": null,
    "currency_symbol": null,
    "currency_rate": null,
    "price_per_million": 3.0,
    "player_name": "optional leaderboard handle (stored as player.name)",
    "out": "data/wrapped.json",
    "use_builtins": true,
    "use_probes": true,
    "use_auto_imports": true,
    "imports": ["data/imports/my-export.json"]
  }
  ```
- Reads Claude Code / Codex / OpenCode when `use_builtins` is true, probes detected tools when `use_probes` is true, picks up `data/imports/*.json` when `use_auto_imports` is true.
- **Output summary:** `ok, empty, year, title, tokens, sessions, active_days, active_months, tools, detected[{id,label,status}], currency{code,symbol,rate,decimals,source,rates_as_of}, money, money_local, persona_count, top_traits[3], subagents{...}, model_count, project_count, data, days, deck, slides, cards`.
- **Never returns:** record-level data, titles, prompts, project names.

### 3. `render_wrapped_deck`
- **Input:** `{ "data": "data/wrapped.json", "out": "arcade-wrapped.html" }` (optional defaults).
- Validates the dataset JSON has `meta` + `totals`; renders using the same Jinja template engine.
- **Output:** summary + `deck` path, `slides`, `cards` (slide IDs).

### 4. `generate_wrapped`
One-call happy path: collect → render → summary.

- **Input:** same as `collect_wrapped_usage` (including optional `player_name`), plus `render` (default true) and `deck_out` (default `arcade-wrapped.html`).
- **Output:** full summary with `deck`, `slides`, `cards`, tools, detected-but-uncounted tools, money/local and currency.
- **Empty ledgers:** writes the dataset + honest empty-state page (`slides: 0`, `empty: true`, `message` names detected-but-uncounted tools). Not an invented deck.
- **Tool errors:** `isError: true` with an actionable message (path outside project, missing import/dataset, unknown country, invalid rate, etc.). Unknown tool name is a JSON-RPC `-32602` protocol error.

### Resources
- `wrapped://prompt` — canonical prompt (`text/plain`).
- `wrapped://latest/summary` — latest generated summary, or a summary of `data/wrapped.json` if present (`application/json`).

---

## Client setup

Run one command to print the config with your real path filled in:

```bash
python3 mcp_server.py --print-config claude-code   # codex | opencode | cursor | claude-desktop | windsurf | cline | gemini-cli | vscode | zed | all
```

**Claude Code**
```bash
claude mcp add wrapped -- python3 /path/to/iota/mcp_server.py
```

**Codex CLI** — `~/.codex/config.toml`
```toml
[mcp_servers.wrapped]
command = "python3"
args = ["/path/to/iota/mcp_server.py"]
```

**Cursor** — `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global)
```json
{
  "mcpServers": {
    "wrapped": {
      "command": "python3",
      "args": ["/path/to/iota/mcp_server.py"]
    }
  }
}
```

**Claude Desktop** — `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS)
```json
{
  "mcpServers": {
    "wrapped": {
      "command": "python3",
      "args": ["/path/to/iota/mcp_server.py"]
    }
  }
}
```

Restart the app, then ask:
> Use the wrapped MCP tools to generate my 2026 wrapped in local currency and tell me which cards were included and which tools were detected but not counted.

The website's MCP section has the same configs in copyable tabs.

---

## Security & trust

- **No network:** server source is statically checked in tests for no requests/urllib/http/socket/httpx/aiohttp imports; no outbound calls.
- **Path jail:** `_resolve_inside()` resolves every `out`/`data`/`deck_out`/`imports` path and rejects anything outside the repo root (including absolute paths and symlink escapes).
- **Metadata only:** reuses the same readers/filters as `collect_any.py`; summaries omit titles, project names and absolute home paths.
- **No secrets in responses:** internal exceptions are logged as type names only to stderr; clients get a generic error plus "run directly for details".
- **Explicit action:** scanning/rendering only runs when a tool is called; no background work.
- **Input validation:** year range, country/currency code regex, positive currency rate, strict booleans, import paths must exist inside root; unknown args rejected by schema (`additionalProperties: false`).

---

## Tests (`tests/test_mcp.py`, 8 tests)

- Legacy handshake → ping → tools/list (4 tools, strict schemas) → resources/list/read → prompt resource; legacy version fallback; unknown method/tool errors.
- `get_wrapped_prompt` returns exact `prompt.txt`; session choices append; invalid country/arguments return `isError`.
- Malformed JSON → `-32700`; server keeps running.
- Modern `server/discover`, supported versions, `-32022` on unsupported version, modern `tools/list`, `tools/call`, `resources/list`, `resources/read` (`resultType: complete` + `structuredContent`).
- `generate_wrapped` on a temporary fixture import (builtins/probes off) writes dataset + days + deck, returns cards/summary, and **never leaks fixture project/title strings** in the protocol response; `resources/read wrapped://latest/summary` reflects it.
- Empty ledgers → `empty: true`, `slides: 0`, honest empty-state HTML.
- Path jail rejects traversal/outside-root paths for all three write tools; missing imports/datasets and bad country/rate are clean tool errors.
- `--print-config` for all clients + `--version`; no-network-import static guard; stdout cleanliness.

---

## Phase 3 notes

- A hosted page still cannot read local files. Any website "Generate" button must call the **local MCP server** (or a local helper); do not add a server-side upload path.
- Later polish: PyPI/`uvx` packaging (`ai-agent-wrapped-mcp`?), optional `open arcade-wrapped.html` behavior (currently file side-effect only; agent reports path), MCP Apps UI preview of the deck, and per-tool rate limiting if ever exposed beyond stdio.
