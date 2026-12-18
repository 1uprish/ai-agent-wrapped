#!/usr/bin/env python3
"""wrapped-mcp — a local, stdio MCP server for AI Agent Wrapped.

It wraps the same local-first pipeline as the prompt:
  collect_any.py  (read metadata from local ledgers)
  render_arcade.py (render the 16-card arcade deck)

No network calls. No uploads. No prompt text, message bodies, project paths or
session titles are ever returned over MCP — only counts, labels and summaries.

Dual-era MCP support:
  - Modern (2026-07-28): per-request `_meta` protocol version + `server/discover`
  - Legacy (2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05): `initialize` handshake

Run as a stdio server:
  python3 mcp_server.py

Print a ready-to-paste client config:
  python3 mcp_server.py --print-config claude-code
  python3 mcp_server.py --print-config codex
  python3 mcp_server.py --print-config opencode
  python3 mcp_server.py --print-config cursor
  python3 mcp_server.py --print-config claude-desktop
  python3 mcp_server.py --print-config windsurf
  python3 mcp_server.py --print-config cline
  python3 mcp_server.py --print-config gemini-cli
  python3 mcp_server.py --print-config vscode
  python3 mcp_server.py --print-config zed
  python3 mcp_server.py --print-config all
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import collect_any  # noqa: E402
import open_wrapped  # noqa: E402
import render_arcade  # noqa: E402

SERVER_NAME = "wrapped"
SERVER_TITLE = "AI Agent Wrapped"
SERVER_VERSION = "0.1.0"

MODERN_VERSIONS = ["2026-07-28"]
LEGACY_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
ALL_VERSIONS = MODERN_VERSIONS + LEGACY_VERSIONS

META_VERSION = "io.modelcontextprotocol/protocolVersion"
META_CLIENT_INFO = "io.modelcontextprotocol/clientInfo"
META_CLIENT_CAPS = "io.modelcontextprotocol/clientCapabilities"
META_SERVER_INFO = "io.modelcontextprotocol/serverInfo"

INSTRUCTIONS = (
    "Local-first year-in-review generator. Ask the user for a year/currency if needed, then call "
    "generate_wrapped to scan local Claude Code / Codex / OpenCode ledgers (plus data/imports) and "
    "render arcade-wrapped.html. Metadata only; no network; no prompt or message bodies are read. "
    "After the user confirms, call generate_wrapped with open_browser=true so the deck opens in "
    "their real external browser (not an in-app preview). "
    "Report included tools, detected-but-uncounted tools, cards rendered and the deck path."
)

_LAST_SUMMARY = None


class ToolError(Exception):
    """User/model-fixable tool execution error."""


# --------------------------------------------------------------------------- helpers
def _rel(path):
    return Path(path).resolve().relative_to(ROOT).as_posix()


def _resolve_inside(value, default=None, must_exist=False):
    """Resolve a repo-relative (or in-repo absolute) path and reject anything outside ROOT."""
    if value is None or value == "":
        if default is None:
            raise ToolError("A path is required.")
        value = default
    if not isinstance(value, str):
        raise ToolError("Paths must be strings.")
    raw = Path(value).expanduser()
    candidate = raw if raw.is_absolute() else (ROOT / raw)
    try:
        resolved = candidate.resolve(strict=False)
    except OSError as exc:
        raise ToolError(f"Invalid path: {value!r}") from exc
    root = ROOT.resolve()
    try:
        resolved.relative_to(root)
    except ValueError as exc:
        raise ToolError(f"Path must stay inside the project folder: {value!r}") from exc
    if resolved == root:
        raise ToolError("Path must point to a file inside the project folder, not the folder itself.")
    if must_exist and not resolved.exists():
        raise ToolError(f"File not found inside the project folder: {value!r}")
    return resolved


def _year(value):
    if value is None:
        return dt.datetime.now(dt.timezone.utc).year
    if isinstance(value, bool) or not isinstance(value, int):
        raise ToolError("year must be an integer, e.g. 2026.")
    if value < 2000 or value > 2100:
        raise ToolError("year must be between 2000 and 2100.")
    return value


def _bool(value, name, default=False):
    if value is None:
        return default
    if not isinstance(value, bool):
        raise ToolError(f"{name} must be true or false.")
    return value


def _number(value, name, minimum=None, allow_none=True):
    if value is None and allow_none:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ToolError(f"{name} must be a number.")
    v = float(value)
    if not math.isfinite(v):
        raise ToolError(f"{name} must be finite.")
    if minimum is not None and v < minimum:
        raise ToolError(f"{name} must be >= {minimum}.")
    return v


def _text(value, name, max_len=64):
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip():
        raise ToolError(f"{name} must be a non-empty string.")
    if len(value) > max_len:
        raise ToolError(f"{name} is too long (max {max_len} characters).")
    return value.strip()


def _import_paths(args):
    out = []
    if _bool(args.get("use_auto_imports"), "use_auto_imports", True):
        auto_dir = ROOT / "data" / "imports"
        if auto_dir.is_dir():
            out.extend(sorted(auto_dir.glob("*.json")))
    raw = args.get("imports")
    if raw is not None:
        if not isinstance(raw, list) or not all(isinstance(x, str) for x in raw):
            raise ToolError("imports must be an array of file paths inside the project folder.")
        for item in raw:
            p = _resolve_inside(item, must_exist=True)
            out.append(p)
    # de-dupe while preserving order
    seen, result = set(), []
    for p in out:
        key = str(Path(p).resolve())
        if key not in seen:
            seen.add(key); result.append(str(p))
    return result


def _settings(args, year):
    country = _text(args.get("country"), "country", 16)
    code = _text(args.get("currency_code"), "currency_code", 16)
    if country is not None and not re.fullmatch(r"[A-Za-z]{2}", country):
        raise ToolError("country must be a 2-letter ISO code, e.g. IN, US, DE.")
    if code is not None and not re.fullmatch(r"[A-Za-z]{3}", code):
        raise ToolError("currency_code must be a 3-letter code, e.g. INR, USD, EUR.")
    symbol = args.get("currency_symbol")
    if symbol is not None:
        symbol = _text(symbol, "currency_symbol", 8)
    rate = _number(args.get("currency_rate"), "currency_rate", minimum=0)
    if rate is not None and rate == 0:
        raise ToolError("currency_rate must be greater than 0.")
    price = _number(args.get("price_per_million"), "price_per_million", minimum=0)
    player_name = _text(args.get("player_name"), "player_name", 64)
    settings = {
        "price_per_million": price if price is not None else collect_any.DEFAULT_PRICE_PER_M,
        "player_name": player_name,
        "country": country,
        "no_auto_currency": _bool(args.get("no_auto_currency"), "no_auto_currency", False),
        "currency_code": code,
        "currency_symbol": symbol,
        "currency_rate": rate,
    }
    try:
        return collect_any.resolve_currency(settings)
    except ValueError as exc:
        raise ToolError(str(exc)) from exc


def _currency_view(pricing):
    if not pricing:
        return None
    return {
        "code": pricing.get("currency_code"),
        "symbol": pricing.get("currency_symbol"),
        "rate": pricing.get("currency_rate"),
        "decimals": pricing.get("currency_decimals"),
        "source": pricing.get("currency_source"),
        "rates_as_of": pricing.get("rates_as_of"),
    }


def _summary_from_data(data, data_path, deck_path=None, days_path=None, slides=None, cards=None):
    """Compact, privacy-safe summary: counts, labels, coverage — never titles/projects/paths outside repo."""
    t = data.get("totals") or {}
    meta = data.get("meta") or {}
    lb = data.get("leaderboards") or {}
    pricing = t.get("pricing") or {}
    tokens = int(t.get("tokens") or 0)
    empty = tokens <= 0
    money = None
    money_local = None
    if not empty:
        price = float(pricing.get("price_per_million_usd") or collect_any.DEFAULT_PRICE_PER_M)
        value = tokens / 1e6 * price
        money = render_arcade.fmt_usd(value)
        money_local, _rate = render_arcade.local_currency(value, pricing)
    tools = []
    if not empty:
        bt = t.get("by_tool") or {}
        for tid in render_arcade.tool_order(data):
            tools.append(bt[tid]["label"])
    detected = []
    for p in meta.get("detected") or []:
        if not isinstance(p, dict):
            continue
        detected.append({"id": p.get("id"), "label": p.get("label"), "status": p.get("status")})
    traits = []
    for tr in (data.get("persona") or {}).get("traits") or []:
        traits.append({"name": tr.get("name"), "short": tr.get("short"), "pct": tr.get("pct")})
    sub = data.get("subagents")
    subagent = None
    if sub:
        pd = sub.get("peak_day") or {}
        pm = sub.get("peak_month") or {}
        subagent = {
            "tool": sub.get("tool"), "label": sub.get("label"), "threads": sub.get("threads"),
            "tokens": sub.get("tokens"), "direct_threads": sub.get("direct_threads"),
            "active_days": sub.get("active_days"),
            "peak_day": {"date": pd.get("date"), "count": pd.get("count"), "tokens": pd.get("tokens")},
            "peak_month": {"month": pm.get("month"), "count": pm.get("count"), "tokens": pm.get("tokens")},
        }
    warnings = []
    for err in meta.get("reader_errors") or []:
        if isinstance(err, dict):
            warnings.append({"source": err.get("id"), "label": err.get("label"), "message": "Local reader failed; this tool was omitted from the wrapped."})
    summary = {
        "ok": True,
        "empty": empty,
        "warnings": warnings,
        "year": meta.get("year"),
        "title": meta.get("title"),
        "tokens": tokens,
        "sessions": int(t.get("sessions") or 0),
        "active_days": int(t.get("active_days") or 0),
        "active_months": int(t.get("active_months") or 0),
        "tools": tools,
        "detected": detected,
        "currency": _currency_view(pricing),
        "player_name": (data.get("player") or {}).get("name"),
        "money": money,
        "money_local": money_local,
        "persona_count": len(traits),
        "top_traits": traits[:3],
        "subagents": subagent,
        "model_count": lb.get("model_count"),
        "project_count": lb.get("project_count"),
        "data": _rel(data_path) if data_path else None,
        "days": _rel(days_path) if days_path else None,
        "deck": _rel(deck_path) if deck_path else None,
        "slides": slides,
        "cards": cards,
    }
    if empty:
        names = [d["label"] for d in detected if d.get("label")]
        msg = f"No local token ledgers found for {meta.get('year')}."
        if names:
            msg += " Detected without local token counters: " + ", ".join(names) + ". Export usage to data/imports/ to include them."
        else:
            msg += " Add usage exports to data/imports/ or run on a machine with Claude Code / Codex / OpenCode ledgers."
        summary["message"] = msg
    return summary


def _do_collect(args):
    year = _year(args.get("year"))
    out = _resolve_inside(args.get("out"), default="data/wrapped.json")
    settings = _settings(args, year)
    imports = _import_paths(args)
    data = collect_any.build(
        year, imports, settings,
        probe=_bool(args.get("use_probes"), "use_probes", True),
        builtins=_bool(args.get("use_builtins"), "use_builtins", True),
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    days = collect_any.sync_days_export(data, out)
    summary = _summary_from_data(data, out, days_path=days)
    return data, out, days, summary


# --------------------------------------------------------------------------- tools
def tool_get_wrapped_prompt(args):
    text = (ROOT / "prompt.txt").read_text(encoding="utf-8").strip()
    extras = []
    if args.get("year") is not None:
        extras.append(f"year = {_year(args.get('year'))}")
    if args.get("country") is not None:
        c = _text(args.get("country"), "country", 16)
        if not re.fullmatch(r"[A-Za-z]{2}", c):
            raise ToolError("country must be a 2-letter ISO code.")
        extras.append(f"country = {c.upper()}")
    if args.get("currency_code") is not None:
        c = _text(args.get("currency_code"), "currency_code", 16)
        if not re.fullmatch(r"[A-Za-z]{3}", c):
            raise ToolError("currency_code must be a 3-letter code.")
        extras.append(f"currency_code = {c.upper()}")
    if extras:
        text += "\n\nSESSION CHOICES (already chosen by the user — apply these in step 3): " + ", ".join(extras)
    return {"text": text, "chars": len(text), "year": args.get("year"), "country": (args.get("country") or "").upper() or None}


def tool_collect_wrapped_usage(args):
    _data, _out, _days, summary = _do_collect(args)
    return summary


def tool_render_wrapped_deck(args):
    data_path = _resolve_inside(args.get("data"), default="data/wrapped.json", must_exist=True)
    out = _resolve_inside(args.get("out"), default="arcade-wrapped.html")
    try:
        data = json.loads(data_path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise ToolError("Dataset is not valid JSON.") from exc
    if not isinstance(data, dict) or "meta" not in data or "totals" not in data:
        raise ToolError("Dataset is not a canonical wrapped dataset (missing meta/totals). Run collect_wrapped_usage first.")
    page, ids = render_arcade.render(data)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    return _summary_from_data(data, data_path, deck_path=out, slides=len(ids), cards=ids)


def tool_generate_wrapped(args):
    do_render = _bool(args.get("render"), "render", True)
    do_open = _bool(args.get("open_browser"), "open_browser", True)
    # Validate every output path before collecting so a bad deck_out can never clobber the dataset.
    deck_out = _resolve_inside(args.get("deck_out"), default="arcade-wrapped.html") if do_render else None
    data, data_path, days, _ = _do_collect(args)
    if not do_render:
        return _summary_from_data(data, data_path, days_path=days)
    page, ids = render_arcade.render(data)
    deck_out.parent.mkdir(parents=True, exist_ok=True)
    deck_out.write_text(page, encoding="utf-8")
    summary = _summary_from_data(data, data_path, deck_path=deck_out, days_path=days, slides=len(ids), cards=ids)
    if do_open and not summary.get("empty"):
        result = open_wrapped.open_target(deck_out)
        summary["opened"] = bool(result.get("opened"))
        if result.get("opened") and result.get("command"):
            summary["browser_command"] = " ".join(str(part) for part in result["command"])
        elif not result.get("opened"):
            summary["open_error"] = "Could not launch the external browser automatically; open the deck file directly."
    return summary


_PATH_PROP = {"type": "string", "description": "Repo-relative path inside this project folder (paths outside are rejected)."}
_IMPORTS_PROP = {"type": "array", "items": {"type": "string"}, "description": "Optional extra import JSON files inside the project folder (data/imports/*.json is picked up automatically)."}

TOOLS = [
    {
        "name": "get_wrapped_prompt",
        "title": "Get the wrapped prompt",
        "description": "Return the canonical copy-paste prompt (prompt.txt) for agents that prefer instructions. Optionally append session choices (year, country, currency_code).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "year": {"type": "integer", "minimum": 2000, "maximum": 2100, "description": "Year to wrap (defaults to current UTC year)."},
                "country": {"type": "string", "description": "2-letter ISO country code for local currency (e.g. IN, US, DE)."},
                "currency_code": {"type": "string", "description": "3-letter currency code override (e.g. INR, EUR, USD)."},
            },
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
    },
    {
        "name": "collect_wrapped_usage",
        "title": "Collect local wrapped data",
        "description": "Read local coding-agent ledgers (Claude Code, Codex, OpenCode + imports) and write data/wrapped.json + days.json. Returns a compact privacy-safe summary; never returns prompts, project paths or titles.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "year": {"type": "integer", "minimum": 2000, "maximum": 2100, "description": "Year to wrap (defaults to current UTC year)."},
                "country": {"type": "string", "description": "2-letter ISO country code (e.g. IN); default auto-detects from timezone/locale."},
                "player_name": {"type": "string", "maxLength": 32, "description": "Optional display name (stored as player.name; first name is shown on the wrapped cover/clip/picture and prefills the leaderboard; never infer from logs)."},
                "no_auto_currency": {"type": "boolean", "description": "Skip auto currency detection and stay USD-only."},
                "currency_code": {"type": "string", "description": "3-letter currency override (e.g. EUR)."},
                "currency_symbol": {"type": "string", "description": "Currency symbol override (e.g. €)."},
                "currency_rate": {"type": "number", "description": "Units of local currency per 1 USD."},
                "price_per_million": {"type": "number", "description": "Flat reference price per 1M tokens in USD for the estimate (default 3; illustrative, not a bill)."},
                "out": {**_PATH_PROP, "description": "Output dataset path inside the project (default data/wrapped.json). days.json is written beside it."},
                "use_builtins": {"type": "boolean", "description": "Read built-in Claude Code / Codex / OpenCode ledgers (default true)."},
                "use_probes": {"type": "boolean", "description": "Report detected-but-uncounted tools (default true)."},
                "use_auto_imports": {"type": "boolean", "description": "Pick up data/imports/*.json automatically (default true)."},
                "imports": _IMPORTS_PROP,
            },
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": False},
    },
    {
        "name": "render_wrapped_deck",
        "title": "Render the wrapped deck",
        "description": "Render a canonical wrapped dataset into a self-contained 16-card HTML deck. Returns slide count, card IDs and summary.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "data": {**_PATH_PROP, "description": "Input dataset path inside the project (default data/wrapped.json)."},
                "out": {**_PATH_PROP, "description": "Output HTML path inside the project (default arcade-wrapped.html)."},
            },
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": False},
    },
    {
        "name": "generate_wrapped",
        "title": "Generate my wrapped",
        "description": "One-call happy path: collect local usage metadata, render arcade-wrapped.html, open it in the user's real external browser (Chrome preferred, system default fallback), and return a compact summary with included tools, detected-but-uncounted tools, cards and headline numbers.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "year": {"type": "integer", "minimum": 2000, "maximum": 2100, "description": "Year to wrap (defaults to current UTC year)."},
                "country": {"type": "string", "description": "2-letter ISO country code (e.g. IN, US, DE)."},
                "player_name": {"type": "string", "maxLength": 32, "description": "Optional display name (stored as player.name; first name is shown on the wrapped cover/clip/picture and prefills the leaderboard; never infer from logs)."},
                "no_auto_currency": {"type": "boolean", "description": "Stay USD-only."},
                "currency_code": {"type": "string", "description": "3-letter currency code override."},
                "currency_symbol": {"type": "string", "description": "Currency symbol override."},
                "currency_rate": {"type": "number", "description": "Units of local currency per 1 USD."},
                "price_per_million": {"type": "number", "description": "Flat reference price per 1M tokens in USD for the estimate (default 3; illustrative, not a bill)."},
                "render": {"type": "boolean", "description": "Render the deck after collecting (default true)."},
                "open_browser": {"type": "boolean", "description": "Open the rendered deck in the user's real external browser, not an in-app preview (default true). Set false to skip launching a browser."},
                "out": {**_PATH_PROP, "description": "Output dataset path inside the project (default data/wrapped.json)."},
                "deck_out": {**_PATH_PROP, "description": "Output deck path inside the project (default arcade-wrapped.html)."},
                "use_builtins": {"type": "boolean", "description": "Read built-in ledgers (default true)."},
                "use_probes": {"type": "boolean", "description": "Report detected-but-uncounted tools (default true)."},
                "use_auto_imports": {"type": "boolean", "description": "Pick up data/imports/*.json automatically (default true)."},
                "imports": _IMPORTS_PROP,
            },
            "additionalProperties": False,
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": False},
    },
]

RESOURCES = [
    {"uri": "wrapped://prompt", "name": "Wrapped prompt", "title": "The copy-paste prompt", "description": "Canonical prompt from prompt.txt.", "mimeType": "text/plain"},
    {"uri": "wrapped://latest/summary", "name": "Latest wrapped summary", "title": "Latest wrapped summary", "description": "Compact summary of the most recent collection/rendering (or data/wrapped.json).", "mimeType": "application/json"},
]


def _call_tool(name, arguments):
    if name == "get_wrapped_prompt":
        return tool_get_wrapped_prompt(arguments)
    if name == "collect_wrapped_usage":
        return tool_collect_wrapped_usage(arguments)
    if name == "render_wrapped_deck":
        return tool_render_wrapped_deck(arguments)
    if name == "generate_wrapped":
        return tool_generate_wrapped(arguments)
    raise KeyError(name)


# --------------------------------------------------------------------------- MCP protocol
def _tool_result(payload, modern, is_error=False):
    global _LAST_SUMMARY
    if not is_error and isinstance(payload, dict) and payload.get("ok") is True:
        _LAST_SUMMARY = payload
    text = payload.get("text") if isinstance(payload, dict) and "text" in payload and isinstance(payload.get("text"), str) else json.dumps(payload, ensure_ascii=False, indent=2)
    result = {
        "content": [{"type": "text", "text": text}],
        "isError": bool(is_error),
    }
    if modern:
        result["resultType"] = "complete"
    if isinstance(payload, dict):
        # structuredContent is part of MCP 2025-06-18+; harmless extra field for older clients.
        result["structuredContent"] = payload
    return result


def _error(msg_id, code, message, data=None):
    err = {"code": code, "message": message}
    if data is not None:
        err["data"] = data
    return {"jsonrpc": "2.0", "id": msg_id, "error": err}


def _result(msg_id, result):
    return {"jsonrpc": "2.0", "id": msg_id, "result": result}


def _discover_result():
    return {
        "resultType": "complete",
        "supportedVersions": ALL_VERSIONS,
        "capabilities": {"tools": {}, "resources": {}},
        "_meta": {META_SERVER_INFO: {"name": SERVER_NAME, "title": SERVER_TITLE, "version": SERVER_VERSION}},
        "instructions": INSTRUCTIONS,
        "ttlMs": 300000,
        "cacheScope": "public",
    }


def _read_resource(uri):
    if uri == "wrapped://prompt":
        return {"contents": [{"uri": uri, "mimeType": "text/plain", "text": (ROOT / "prompt.txt").read_text(encoding="utf-8").strip()}]}
    if uri == "wrapped://latest/summary":
        summary = _LAST_SUMMARY
        if summary is None:
            data_path = ROOT / "data" / "wrapped.json"
            if data_path.is_file():
                try:
                    summary = _summary_from_data(json.loads(data_path.read_text(encoding="utf-8")), data_path)
                except Exception:
                    summary = None
            if summary is None:
                summary = {"available": False, "hint": "Call generate_wrapped or collect_wrapped_usage first."}
        return {"contents": [{"uri": uri, "mimeType": "application/json", "text": json.dumps(summary, ensure_ascii=False, indent=2)}]}
    raise LookupError(uri)


def handle_message(msg):
    if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0" or not isinstance(msg.get("method"), str):
        return _error(msg.get("id") if isinstance(msg, dict) else None, -32600, "Invalid Request")
    method = msg["method"]
    params = msg.get("params") if isinstance(msg.get("params"), dict) else {}
    has_id = "id" in msg
    msg_id = msg.get("id")
    meta = params.get("_meta") if isinstance(params.get("_meta"), dict) else None
    modern = bool(meta and META_VERSION in meta)

    # Modern per-request version gate
    if modern:
        requested = meta.get(META_VERSION)
        if requested not in MODERN_VERSIONS:
            if not has_id:
                return None
            return _error(msg_id, -32022, "Unsupported protocol version", {"supported": ALL_VERSIONS, "requested": requested})

    # server/discover — mandatory for modern servers; always answers with DiscoverResult (also serves as stdio probe)
    if method == "server/discover":
        if meta is not None and META_VERSION in meta and meta.get(META_VERSION) not in MODERN_VERSIONS:
            if not has_id:
                return None
            return _error(msg_id, -32022, "Unsupported protocol version", {"supported": ALL_VERSIONS, "requested": meta.get(META_VERSION)})
        return _result(msg_id, _discover_result()) if has_id else None

    # Notifications never receive responses
    if not has_id:
        return None

    if method == "initialize":
        requested = params.get("protocolVersion")
        version = requested if requested in LEGACY_VERSIONS else LEGACY_VERSIONS[0]
        return _result(msg_id, {
            "protocolVersion": version,
            "capabilities": {"tools": {"listChanged": False}, "resources": {"subscribe": False, "listChanged": False}},
            "serverInfo": {"name": SERVER_NAME, "title": SERVER_TITLE, "version": SERVER_VERSION},
            "instructions": INSTRUCTIONS,
        })

    if method == "ping":
        return _result(msg_id, {})

    if method == "tools/list":
        if modern:
            return _result(msg_id, {"resultType": "complete", "tools": TOOLS, "ttlMs": 300000, "cacheScope": "public"})
        return _result(msg_id, {"tools": TOOLS})

    if method == "tools/call":
        name = params.get("name")
        arguments = params.get("arguments")
        if arguments is None:
            arguments = {}
        if not isinstance(name, str) or not name:
            return _error(msg_id, -32602, "Missing tool name")
        if not any(t["name"] == name for t in TOOLS):
            return _error(msg_id, -32602, f"Unknown tool: {name}")
        if not isinstance(arguments, dict):
            return _result(msg_id, _tool_result({"ok": False, "error": "Tool arguments must be an object."}, modern, True))
        try:
            payload = _call_tool(name, arguments)
            return _result(msg_id, _tool_result(payload, modern, False))
        except ToolError as exc:
            return _result(msg_id, _tool_result({"ok": False, "error": str(exc)}, modern, True))
        except Exception as exc:  # never leak tracebacks/file contents to the client
            print(f"wrapped-mcp tool error ({name}): {type(exc).__name__}", file=sys.stderr)
            return _result(msg_id, _tool_result({"ok": False, "error": "Internal error while running the tool. Run collect_any.py / render_arcade.py directly for details."}, modern, True))

    if method == "resources/list":
        if modern:
            return _result(msg_id, {"resultType": "complete", "resources": RESOURCES, "ttlMs": 300000, "cacheScope": "public"})
        return _result(msg_id, {"resources": RESOURCES})

    if method == "resources/read":
        uri = params.get("uri")
        if not isinstance(uri, str):
            return _error(msg_id, -32602, "Missing resource uri")
        try:
            res = _read_resource(uri)
        except LookupError:
            return _error(msg_id, -32002, f"Resource not found: {uri}")
        if modern:
            res["resultType"] = "complete"
        return _result(msg_id, res)

    return _error(msg_id, -32601, f"Method not found: {method}")


# --------------------------------------------------------------------------- CLI / config helpers
def client_config(client):
    server = str(Path(__file__).resolve())
    if client == "claude-code":
        return f"claude mcp add wrapped -- python3 {server}"
    if client == "codex":
        return f"[mcp_servers.wrapped]\ncommand = \"python3\"\nargs = [\"{server}\"]"
    if client == "opencode":
        return json.dumps({"mcp": {"wrapped": {"type": "local", "command": ["python3", server]}}}, indent=2)
    if client in ("cursor", "claude-desktop", "windsurf", "cline", "gemini-cli"):
        return json.dumps({"mcpServers": {"wrapped": {"command": "python3", "args": [server]}}}, indent=2)
    if client == "vscode":
        return json.dumps({"servers": {"wrapped": {"type": "stdio", "command": "python3", "args": [server]}}}, indent=2)
    if client == "zed":
        return json.dumps({"context_servers": {"wrapped": {"command": {"path": "python3", "args": [server]}}}}, indent=2)
    raise ValueError(client)


CLIENT_LABELS = {
    "claude-code": "Claude Code (run in terminal)",
    "codex": "Codex CLI (~/.codex/config.toml)",
    "opencode": "OpenCode (opencode.json)",
    "cursor": "Cursor (.cursor/mcp.json or ~/.cursor/mcp.json)",
    "claude-desktop": "Claude Desktop (claude_desktop_config.json)",
    "windsurf": "Windsurf (~/.codeium/windsurf/mcp_config.json)",
    "cline": "Cline (cline_mcp_settings.json)",
    "gemini-cli": "Gemini CLI (~/.gemini/settings.json)",
    "vscode": "VS Code (.vscode/mcp.json)",
    "zed": "Zed (~/.config/zed/settings.json)",
}
CLIENTS = list(CLIENT_LABELS)


def print_config(client):
    if client == "all":
        blocks = [(CLIENT_LABELS[c], client_config(c)) for c in CLIENTS]
        return "\n\n".join(f"# {title}\n{body}" for title, body in blocks)
    return client_config(client)


def main(argv=None):
    ap = argparse.ArgumentParser(description="wrapped-mcp — local, stdio MCP server for AI Agent Wrapped")
    ap.add_argument("--version", action="store_true", help="print server version and exit")
    ap.add_argument("--print-config", choices=CLIENTS + ["all"],
                    help="print a ready-to-paste MCP client config and exit")
    ap.add_argument("--stdio", action="store_true", help="run the stdio server (default)")
    args = ap.parse_args(argv)
    if args.version:
        print(f"{SERVER_NAME} {SERVER_VERSION}")
        return 0
    if args.print_config:
        print(print_config(args.print_config))
        return 0

    # stdio JSON-RPC loop: one JSON message per line; stdout carries MCP messages only.
    stdin = sys.stdin.buffer
    stdout = sys.stdout.buffer
    for raw in stdin:
        line = raw.decode("utf-8", errors="replace").strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except Exception:
            response = _error(None, -32700, "Parse error")
        else:
            try:
                response = handle_message(msg)
            except Exception as exc:
                print(f"wrapped-mcp internal error: {type(exc).__name__}", file=sys.stderr)
                response = _error(msg.get("id") if isinstance(msg, dict) else None, -32603, "Internal error")
        if response is not None:
            data = json.dumps(response, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n"
            try:
                stdout.write(data); stdout.flush()
            except (BrokenPipeError, OSError):
                return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
