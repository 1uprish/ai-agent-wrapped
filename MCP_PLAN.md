# MCP server — `wrapped-mcp`

`mcp_server.py` is an optional local **stdio MCP server** that wraps the same collector and renderer as the copy-paste prompt. Any MCP-capable coding agent can call it to generate your wrapped without pasting the prompt.

It runs next to your logs, makes no network calls and never returns raw logs, prompt text, message bodies, project paths or session titles.

## Run it

```bash
python3 mcp_server.py                      # stdio server (default)
python3 mcp_server.py --version
python3 mcp_server.py --print-config all   # configs for every supported client
```

Requirements: Python 3.9+ and the single dependency in `requirements.txt` (Jinja2). Transport is stdio, one JSON-RPC message per line; stdout carries MCP messages only and logs go to stderr.

## Tools

| Tool | What it does |
| --- | --- |
| `get_wrapped_prompt` | Returns the canonical `prompt.txt` text (optionally appending year/country/currency choices). Read-only, no log access. |
| `collect_wrapped_usage` | Runs `collect_any.py` locally and writes `data/wrapped.json` + `data/days.json`. Optional args: `year`, `country`, `currency_code`, `currency_symbol`, `currency_rate`, `no_auto_currency`, `price_per_million`, `player_name`, `imports`, `out`, `use_builtins`, `use_probes`, `use_auto_imports`. Returns a summary only (totals, tools, detected-not-counted notes, currency, persona highlights, paths, slide count) — never record-level data. |
| `render_wrapped_deck` | Renders `arcade-wrapped.html` from a dataset inside the project root (`data`, `out`). Validates that the dataset has `meta` + `totals`. Returns path and slide IDs. |
| `generate_wrapped` | One-call happy path: collect → render → summary. Accepts the same options as `collect_wrapped_usage`, plus `render` (default `true`) and `deck_out` (default `arcade-wrapped.html`). Empty ledgers return an honest empty-state page (`slides: 0`, `empty: true`). |

## Resources

- `wrapped://prompt` — canonical prompt (`text/plain`).
- `wrapped://latest/summary` — latest generated summary, or a summary of `data/wrapped.json` if present (`application/json`).

## Protocol support

- **Modern `2026-07-28`:** per-request `_meta["io.modelcontextprotocol/protocolVersion"]`; `server/discover` returns `DiscoverResult` (supported versions, capabilities, server info, instructions). Unsupported versions return a JSON-RPC `-32022` error with `{supported, requested}`.
- **Legacy handshake:** `initialize` + `notifications/initialized` for `2025-11-25`, `2025-06-18`, `2025-03-26` and `2024-11-05` (echoes the requested version when supported, otherwise the latest legacy version).
- `server/discover` without `_meta` also returns `DiscoverResult` so probing clients detect the server correctly.

## Client setup

Print the exact config for your machine (absolute path included):

```bash
python3 mcp_server.py --print-config claude-code   # codex | opencode | cursor | claude-desktop | windsurf | cline | gemini-cli | vscode | zed | all
```

- **Claude Code:** `claude mcp add wrapped -- python3 ~/.ai-agent-wrapped/mcp_server.py`
- **Codex CLI** (`~/.codex/config.toml`):
  ```toml
  [mcp_servers.wrapped]
  command = "python3"
  args = ["/path/to/ai-agent-wrapped/mcp_server.py"]
  ```
- **OpenCode** (`opencode.json`):
  ```json
  { "mcp": { "wrapped": { "type": "local", "command": ["python3", "/path/to/ai-agent-wrapped/mcp_server.py"] } } }
  ```
- **Cursor / Windsurf / Cline / Gemini CLI** — the standard `{"mcpServers": {"wrapped": {"command": "python3", "args": ["/path/to/ai-agent-wrapped/mcp_server.py"]}}}` block, placed in that client's MCP config file (the site's MCP card prints the exact path for each).
- **Claude Desktop** (`~/Library/Application Support/Claude/claude_desktop_config.json`) — same `mcpServers` block.
- **VS Code** (`.vscode/mcp.json`): `{"servers": {"wrapped": {"type": "stdio", "command": "python3", "args": ["/path/to/ai-agent-wrapped/mcp_server.py"]}}}`.
- **Zed** (`~/.config/zed/settings.json`): `{"context_servers": {"wrapped": {"command": {"path": "python3", "args": ["/path/to/ai-agent-wrapped/mcp_server.py"]}}}}`.

Restart the app, then ask:

> Use the wrapped MCP tools to generate my 2026 wrapped in local currency and tell me which cards were included and which tools were detected but not counted.

The landing page's MCP section has copyable tabs for all ten clients.

## Security & privacy

- **No network:** tests statically check `mcp_server.py` for network imports (`requests`, `urllib`, `http`, `socket`, `httpx`, `aiohttp`); the server never makes outbound calls.
- **Path jail:** every `out`, `data`, `deck_out` and `imports` path is resolved inside the project root; absolute paths, traversal and symlink escapes are rejected.
- **Metadata only:** summaries reuse the same collectors as the CLI and omit titles, project names and home paths.
- **No secrets in responses:** internal exceptions are reported as type names only to stderr; clients receive a generic error.
- **Explicit action:** scanning and rendering only run when a tool is called.
- **Strict inputs:** year range, country/currency code format, positive rates, boolean flags, existing in-root import files and `additionalProperties: false` schemas.

## Quick verification

```bash
python3 -m unittest tests.test_mcp -v   # 8 protocol / privacy / config / path-jail tests
```
