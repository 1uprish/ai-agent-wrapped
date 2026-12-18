#!/usr/bin/env python3
"""Generic, capability-aware collector for AI Agent Wrapped.

Reads whatever local usage ledgers exist for the requested year, normalizes them
into one canonical dataset, and records *what each tool can and cannot tell us*.
Nothing here assumes that a person uses Claude Code, Codex or OpenCode: a tool
is included only when it actually has local token data for the year.

Built-in sources (read-only, metadata only):
  - Claude Code  ~/.claude/projects/**/*.jsonl      per-message usage + cache split
  - Codex        ~/.codex/state_5.sqlite           threads.tokens_used, subagent flag
  - OpenCode     ~/.local/share/opencode/opencode.db session token + cost counters

Probed but not silently dropped:
  - Cursor, GitHub Copilot (local folders detected -> reported as "no token ledger")

Any other tool can be imported (repeatable --import file.json, or files dropped in
data/imports/*.json):
  {
    "tool": "windsurf", "label": "Windsurf", "color": "#5fe3ff",
    "sessions": [
      {"ts": "2026-04-02T10:00:00Z", "tokens": 120000, "model": "claude-sonnet-4",
       "project": "my-app", "cost_usd": 0.42, "input": 1000, "output": 300,
       "cache_read": 118000, "cache_write": 0, "reasoning": 0,
       "duration_minutes": 25, "subagent": false}
    ]
  }

Usage:
  python3 collect_any.py --year 2026 --out data/wrapped.json
  python3 collect_any.py --year 2026 --no-probe --no-builtins --import data/fixtures/codex_only.json
"""

import argparse
import collections
import datetime as dt
import glob
import html as _html
import json
import os
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
import wrapped_sources.readers as legacy  # noqa: E402  built-in read-only source readers

DAYMS = 86400000
HOME = Path.home()

CONFIG_DIR = ROOT / "config"
TOOL_REGISTRY = json.loads((CONFIG_DIR / "tool_registry.json").read_text())
TOOL_META = TOOL_REGISTRY["tools"]
FALLBACK_COLORS = TOOL_REGISTRY["palette"]
PERSONA_CFG = json.loads((CONFIG_DIR / "persona_traits.json").read_text())
ARCADE_CFG = json.loads((CONFIG_DIR / "arcade.json").read_text())
COUNTRIES_CFG = json.loads((CONFIG_DIR / "countries.json").read_text())
DEFAULT_PRICE_PER_M = float(ARCADE_CFG.get("default_price_per_million_usd", 3.0))
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# --------------------------------------------------------------------------- helpers
def _read_json(path):
    with open(path, "r", errors="ignore") as fh:
        return json.load(fh)


def _parse_ts(value):
    """Return an aware UTC datetime from ISO strings, epoch seconds/ms, or date strings."""
    if value is None or value == "":
        return None
    if isinstance(value, dt.datetime):
        return value.astimezone(dt.timezone.utc) if value.tzinfo else value.replace(tzinfo=dt.timezone.utc)
    if isinstance(value, (int, float)):
        v = float(value)
        if v > 1e11:
            v /= 1000.0
        return dt.datetime.fromtimestamp(v, tz=dt.timezone.utc)
    s = str(value).strip()
    try:
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        d = dt.datetime.fromisoformat(s)
        if d.tzinfo is None:
            d = d.replace(tzinfo=dt.timezone.utc)
        return d.astimezone(dt.timezone.utc)
    except Exception:
        try:
            return dt.datetime.strptime(s[:10], "%Y-%m-%d").replace(tzinfo=dt.timezone.utc)
        except Exception:
            return None


def safe_ratio(num, den, digits=1):
    return round(num / den * 100, digits) if den else 0.0


def fmt_tok(n):
    n = float(n or 0)
    if n >= 1e12:
        return f"{n / 1e12:.2f}T"
    if n >= 1e9:
        return f"{n / 1e9:.2f}B"
    if n >= 1e6:
        return f"{n / 1e6:.1f}M"
    if n >= 1e3:
        return f"{n / 1e3:.1f}K"
    return f"{int(n)}"


def fmt_pct(v):
    r = round(float(v), 1)
    return f"{r:g}%"


def fmt_money(v):
    if v is None:
        return None
    v = float(v)
    if abs(v - round(v)) < 0.005:
        return f"${v:,.0f}"
    return f"${v:,.2f}"


def month_key(d):
    return f"{d.year}-{d.month:02d}"


def short_date(iso_day, with_year=False):
    y, m, d = [int(x) for x in iso_day.split("-")]
    base = f"{MONTHS[m - 1]} {d}"
    return base + (f", {y}" if with_year else "")


def long_date(iso_day):
    y, m, d = [int(x) for x in iso_day.split("-")]
    return f"{MONTHS[m - 1]} {d}, {y}"


def empty_breakdown():
    return {"input": 0, "output": 0, "reasoning": 0, "cache_read": 0, "cache_write": 0}


# --------------------------------------------------------------------------- probes
def probe_cursor():
    """Detect Cursor local data. Cursor keeps transcripts/commit stats locally but
    typically does not persist token counters; probe honestly instead of ignoring it."""
    paths = []
    conversations = 0
    transcripts = 0
    commits = 0
    notes = []
    root = HOME / ".cursor"
    db = root / "ai-tracking" / "ai-code-tracking.db"
    if db.exists():
        paths.append(str(db))
        try:
            con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
            try:
                tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                if "conversation_summaries" in tables:
                    conversations = int(con.execute("SELECT COUNT(*) FROM conversation_summaries").fetchone()[0] or 0)
                    cols = [r[1].lower() for r in con.execute("PRAGMA table_info(conversation_summaries)")]
                    if any("token" in c or "usage" in c for c in cols):
                        notes.append("conversation_summaries has token-like columns; Cursor import not implemented yet")
                if "scored_commits" in tables:
                    commits = int(con.execute("SELECT COUNT(*) FROM scored_commits").fetchone()[0] or 0)
            finally:
                con.close()
        except Exception:
            pass
    tfiles = glob.glob(str(root / "projects" / "*" / "agent-transcripts" / "**" / "*.jsonl"), recursive=True)
    transcripts = len(tfiles)
    if transcripts:
        paths.append(str(root / "projects"))
    ws = glob.glob(str(HOME / "Library" / "Application Support" / "Cursor" / "User" / "workspaceStorage" / "*" / "state.vscdb"))
    if ws:
        paths.append(str(HOME / "Library" / "Application Support" / "Cursor" / "User"))
    if not paths:
        return None
    detail = []
    if conversations:
        detail.append(f"{conversations} chat summaries")
    if transcripts:
        detail.append(f"{transcripts} agent transcript file(s)")
    if commits:
        detail.append(f"{commits} scored commits")
    note = "Cursor files found"
    if detail:
        note += " (" + ", ".join(detail) + ")"
    note += ", but Cursor does not write token counters to these local files. Export usage from Cursor and import it to include it."
    return {"id": "cursor", "label": "Cursor", "status": "detected_no_usage", "has_tokens": False, "path": paths[0], "note": note}


def probe_copilot():
    root = HOME / ".copilot"
    if not root.exists():
        return None
    files = 0
    for base, _, names in os.walk(root):
        files += len(names)
    return {
        "id": "copilot", "label": "GitHub Copilot", "status": "detected_no_usage", "has_tokens": False,
        "path": str(root),
        "note": f"~/.copilot exists ({files} local files: config, logs, skills), but no local session token ledger. Use an imported usage export to include Copilot.",
    }


def probe_other_tools():
    """Cheap existence probes for other common agents. They are reported, not guessed."""
    probes = [
        ("gemini", "Gemini CLI", HOME / ".gemini"),
        ("windsurf", "Windsurf", HOME / ".codeium" / "windsurf"),
        ("cline", "Cline", HOME / ".cline"),
        ("aider", "Aider", HOME / ".aider.chat.history.md"),
        ("amp", "Amp", HOME / ".amp"),
    ]
    out = []
    for tid, label, path in probes:
        if path.exists():
            out.append({
                "id": tid, "label": label, "status": "detected_no_usage", "has_tokens": False, "path": str(path),
                "note": f"{path} exists, but no built-in token parser matched it. Import an exported usage file to include {label}.",
            })
    return out


# --------------------------------------------------------------------------- import adapter
def _import_files(paths):
    out = []
    for p in paths:
        p = Path(p)
        files = sorted(p.glob("*.json")) if p.is_dir() else [p]
        for f in files:
            try:
                out.append((str(f), _read_json(f)))
            except Exception as e:
                print(f"warning: could not read import {f}: {e}", file=sys.stderr)
    return out


def _color_for(idx, given=None):
    if isinstance(given, str) and re.fullmatch(r"#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?", given.strip()):
        return given.strip()
    return FALLBACK_COLORS[idx % len(FALLBACK_COLORS)]


def hesc(value):
    """Escape user-provided text before it is interpolated into HTML-ish persona copy."""
    return _html.escape(str(value), quote=True)


def plural_noun(n, noun):
    """Pluralize a ledger noun ('threads', 'tasks', 'sessions') for a given count."""
    base = str(noun or "sessions").strip() or "sessions"
    try:
        single = abs(float(n or 0)) == 1
    except (TypeError, ValueError):
        single = False
    if not single:
        return base
    if base.endswith("ies"):
        return base[:-3] + "y"
    if base.endswith("s") and not base.endswith("ss"):
        return base[:-1]
    return base


def normalize_import(raw, idx, year):
    """Turn an external usage export into the same adapter shape as built-ins."""
    tid = str(raw.get("tool") or raw.get("id") or f"tool_{idx + 1}").lower().replace(" ", "_")
    meta = TOOL_META.get(tid, {})
    label = raw.get("label") or meta.get("label") or tid.replace("_", " ").title()
    color = _color_for(idx, raw.get("color") or meta.get("color"))
    command = raw.get("command") or meta.get("command") or tid
    noun = raw.get("noun") or meta.get("noun") or "sessions"
    avatar = raw.get("avatar") or meta.get("avatar") or "codex"
    sessions_in = raw.get("sessions") or []
    records = []
    sessions = []
    has_cost_field = False
    has_breakdown_field = False
    has_subagent_field = False
    for s in sessions_in:
        when = _parse_ts(s.get("ts") or s.get("timestamp") or s.get("date") or s.get("start"))
        if not when or when.year != year:
            continue
        tokens = int(s.get("tokens") or 0)
        if tokens < 0:
            continue
        bd = None
        if any(k in s for k in ("input", "output", "reasoning", "cache_read", "cache_write", "input_tokens", "output_tokens")):
            has_breakdown_field = True
            bd = {
                "input": int(s.get("input", s.get("input_tokens", 0)) or 0),
                "output": int(s.get("output", s.get("output_tokens", 0)) or 0),
                "reasoning": int(s.get("reasoning", s.get("reasoning_tokens", 0)) or 0),
                "cache_read": int(s.get("cache_read", s.get("cache_read_tokens", 0)) or 0),
                "cache_write": int(s.get("cache_write", s.get("cache_write_tokens", 0)) or 0),
            }
            if not tokens:
                tokens = sum(bd.values())
        has_cost_field = has_cost_field or (s.get("cost_usd") is not None)
        is_sub = bool(s.get("subagent") or s.get("is_subagent"))
        has_subagent_field = has_subagent_field or ("subagent" in s or "is_subagent" in s)
        day = when.strftime("%Y-%m-%d")
        project = s.get("project") or s.get("cwd") or "(unknown)"
        model = s.get("model") or "unknown"
        sid = str(s.get("id") or s.get("session") or f"{tid}-{len(records)}")
        end = _parse_ts(s.get("end_ts") or s.get("end"))
        dur_min = s.get("duration_minutes")
        if not end and dur_min is not None:
            end = when + dt.timedelta(minutes=float(dur_min or 0))
        rec = {
            "ts": when, "_when": when, "month": month_key(when), "day": day, "tokens": tokens, "model": model,
            "project": project, "title": s.get("title"), "session": sid, "is_subagent": is_sub,
            "cost_usd": float(s["cost_usd"]) if s.get("cost_usd") is not None else None,
            "breakdown": bd, "end": end,
        }
        records.append(rec)
        sessions.append({
            "id": sid, "tokens": tokens, "project": project, "title": s.get("title"),
            "model": model, "month": month_key(when), "start": when, "end": end, "is_subagent": is_sub,
        })
    bd_total = empty_breakdown()
    if has_breakdown_field:
        for r in records:
            if r.get("breakdown"):
                for k in bd_total:
                    bd_total[k] += int(r["breakdown"].get(k) or 0)
    return {
        "id": tid, "label": label, "color": color, "command": command, "noun": noun, "avatar": avatar,
        "source": "import", "available": bool(records), "records": records, "sessions": sessions,
        "breakdown": bd_total if has_breakdown_field else None,
        "meta": {"imported_sessions": len(records)},
        "caps": {
            "tokens": bool(records), "timestamps": bool(records), "sessions": bool(records),
            "models": any(r["model"] != "unknown" for r in records),
            "projects": any(r["project"] != "(unknown)" for r in records),
            "daily": bool(records), "breakdown": has_breakdown_field, "cost": has_cost_field,
            "subagents": has_subagent_field, "span": any(r.get("end") for r in records),
        },
        "cost_usd": round(sum(r["cost_usd"] for r in records if r["cost_usd"] is not None), 6) if (records and has_cost_field and all(r["cost_usd"] is not None for r in records)) else None,
    }


# --------------------------------------------------------------------------- built-in adapters
def _filter_year(records, year):
    out = []
    for r in records:
        when = _parse_ts(r.get("ts"))
        if when and when.year == year:
            rr = dict(r)
            rr["_when"] = when
            out.append(rr)
    return out


LAST_READER_ERRORS = []


def collect_builtins(year, probe_only=False):
    """Collect the three supported local ledgers via collect.py's readers."""
    adapters = []
    LAST_READER_ERRORS.clear()
    if probe_only:
        return adapters

    # ---- Claude Code
    try:
        c = legacy.collect_claude()
        recs = _filter_year(c["records"], year)
        for r in recs:
            r["_when"] = _parse_ts(r["ts"])
            r["is_subagent"] = False
        sessions = []
        for sid, s in (c.get("sessions") or {}).items():
            toks = sum(r["tokens"] for r in recs if r.get("session") == sid)
            if any(r.get("session") == sid for r in recs):
                first = min(r["_when"] for r in recs if r.get("session") == sid)
                last = max(r["_when"] for r in recs if r.get("session") == sid)
                sessions.append({
                    "id": sid, "tokens": toks, "project": s.get("project") or "(unknown)",
                    "title": None, "model": (s.get("models") or {}).most_common(1)[0][0] if s.get("models") else "unknown",
                    "month": month_key(first), "start": first, "end": max(last, first + dt.timedelta(seconds=1)),
                })
        bd = empty_breakdown()
        for r in recs:
            bd["input"] += int(r.get("input") or 0)
            bd["output"] += int(r.get("output") or 0)
            bd["cache_read"] += int(r.get("cache_read") or 0)
            bd["cache_write"] += int(r.get("cache_write") or 0)
        adapters.append({
            "id": "claude_code", "label": TOOL_META["claude_code"]["label"], "color": TOOL_META["claude_code"]["color"],
            "command": TOOL_META["claude_code"]["command"], "noun": "sessions", "avatar": "claude", "source": "claude_code",
            "available": bool(recs), "records": recs, "sessions": sessions,
            "meta": {**(c.get("meta") or {}), "path": "~/.claude/projects/**/*.jsonl"},
            "caps": {"tokens": bool(recs), "timestamps": bool(recs), "sessions": bool(sessions),
                     "models": any(r.get("model") and r.get("model") != "unknown" for r in recs),
                     "projects": any(r.get("project") for r in recs), "daily": bool(recs),
                     "breakdown": bool(recs), "cost": False, "subagents": False,
                     "span": any(s.get("end") and s["end"] > s.get("start", s["end"]) for s in sessions)},
            "breakdown": bd if recs else None, "cost_usd": None,
            "_note": "Per-message usage, deduped by message.id + requestId. Cache split reported; no dollar cost logged.",
        })
    except Exception as e:
        print(f"warning: Claude Code reader failed: {e}", file=sys.stderr)
        LAST_READER_ERRORS.append({"id": "claude_code", "label": TOOL_META["claude_code"]["label"], "error": type(e).__name__})

    # ---- Codex
    try:
        x = legacy.collect_codex()
        recs = _filter_year(x["records"], year)
        for r in recs:
            r["_when"] = _parse_ts(r["ts"])
        sessions = [{
            "id": r.get("session"), "tokens": r["tokens"], "project": r.get("project") or "(unknown)",
            "title": r.get("title"), "model": r.get("model") or "unknown", "month": r["month"],
            "start": r["_when"], "is_subagent": bool(r.get("is_subagent")),
        } for r in recs]
        adapters.append({
            "id": "codex", "label": TOOL_META["codex"]["label"], "color": TOOL_META["codex"]["color"],
            "command": TOOL_META["codex"]["command"], "noun": "threads", "avatar": "codex", "source": "codex",
            "available": bool(recs), "records": recs, "sessions": sessions,
            "meta": {**(x.get("meta") or {}), "path": "~/.codex/state_5.sqlite (threads)"},
            "caps": {"tokens": bool(recs), "timestamps": bool(recs), "sessions": bool(sessions),
                     "models": any(r.get("model") and r.get("model") != "unknown" for r in recs),
                     "projects": any(r.get("project") for r in recs), "daily": bool(recs),
                     "breakdown": False, "cost": False,
                     "subagents": any(r.get("is_subagent") for r in recs),
                     "span": bool(sessions)},
            "breakdown": None, "cost_usd": None,
            "_note": "Thread lifetime tokens_used attributed to thread creation day. Reports a single total per thread — no input/output/cache split, no dollar cost. Flags subagent threads.",
        })
    except Exception as e:
        print(f"warning: Codex reader failed: {e}", file=sys.stderr)
        LAST_READER_ERRORS.append({"id": "codex", "label": TOOL_META["codex"]["label"], "error": type(e).__name__})

    # ---- OpenCode
    try:
        o = legacy.collect_opencode()
        recs = _filter_year(o["records"], year)
        for r in recs:
            r["_when"] = _parse_ts(r["ts"])
            r["is_subagent"] = False
        sessions = [{
            "id": r.get("session"), "tokens": r["tokens"], "project": r.get("project") or "(unknown)",
            "title": r.get("title"), "model": r.get("model") or "unknown", "month": r["month"],
            "start": r["_when"], "cost_usd": float(r.get("cost") or 0),
        } for r in recs]
        bd = empty_breakdown()
        for r in recs:
            bd["input"] += int(r.get("input") or 0)
            bd["output"] += int(r.get("output") or 0)
            bd["reasoning"] += int(r.get("reasoning") or 0)
            bd["cache_read"] += int(r.get("cache_read") or 0)
            bd["cache_write"] += int(r.get("cache_write") or 0)
        adapters.append({
            "id": "opencode", "label": TOOL_META["opencode"]["label"], "color": TOOL_META["opencode"]["color"],
            "command": TOOL_META["opencode"]["command"], "noun": "sessions", "avatar": "opencode", "source": "opencode",
            "available": bool(recs), "records": recs, "sessions": sessions,
            "meta": {**(o.get("meta") or {}), "path": "~/.local/share/opencode/opencode.db (session_v2)"},
            "caps": {"tokens": bool(recs), "timestamps": bool(recs), "sessions": bool(sessions),
                     "models": any(r.get("model") and r.get("model") != "unknown" for r in recs),
                     "projects": any(r.get("project") for r in recs), "daily": bool(recs),
                     "breakdown": bool(recs), "cost": bool(recs),
                     "subagents": False, "span": bool(sessions)},
            "breakdown": bd if recs else None,
            "cost_usd": round(sum(float(r.get("cost") or 0) for r in recs), 2) if recs else None,
            "_note": "Session token counters attributed to session start day. Cache split and logged cost included.",
        })
    except Exception as e:
        print(f"warning: OpenCode reader failed: {e}", file=sys.stderr)
        LAST_READER_ERRORS.append({"id": "opencode", "label": TOOL_META["opencode"]["label"], "error": type(e).__name__})

    return adapters


# --------------------------------------------------------------------------- normalization
# --------------------------------------------------------------------------- local personalization
_LOCALE_REGION_RE = re.compile(r"(?:^|[_.-])([A-Za-z]{2})(?:[.@]|$)")


def _extract_locale_region(text):
    """Pull a country/region code out of a locale string like en_IN.UTF-8 or en_US@rg=inzzzz."""
    if not text:
        return None
    t = str(text).strip()
    m = re.search(r"@rg=([A-Za-z]{2})", t)
    if m:
        return m.group(1).upper()
    m = _LOCALE_REGION_RE.search(t)
    return m.group(1).upper() if m else None


def _system_timezone_name():
    """Best-effort IANA timezone name from TZ, /etc/localtime or /etc/timezone."""
    candidates = []
    tz_env = (os.environ.get("TZ") or "").strip().lstrip(":")
    if tz_env:
        candidates.append(tz_env.split("zoneinfo/", 1)[1] if "zoneinfo/" in tz_env else tz_env)
    for link in ("/etc/localtime", "/private/etc/localtime"):
        try:
            if os.path.lexists(link):
                target = os.path.realpath(link)
                if "zoneinfo/" in target:
                    candidates.append(target.split("zoneinfo/", 1)[1])
        except OSError:
            pass
    try:
        p = Path("/etc/timezone")
        if p.is_file():
            candidates.append(p.read_text(errors="ignore").strip())
    except OSError:
        pass
    mapped = COUNTRIES_CFG["timezones"]
    for c in candidates:
        if c in mapped:
            return c
    return next((c for c in candidates if c), None)


def _system_locale_values():
    vals = []
    for key in ("LC_ALL", "LC_MONETARY", "LC_CTYPE", "LANG"):
        v = os.environ.get(key)
        if v:
            vals.append(v)
    if sys.platform == "darwin":
        try:
            r = subprocess.run(["defaults", "read", "-g", "AppleLocale"], capture_output=True, text=True, timeout=2)
            if r.returncode == 0 and r.stdout.strip():
                vals.append(r.stdout.strip())
        except Exception:
            pass
    return vals


def _locale_country_from_values(values):
    countries = COUNTRIES_CFG["countries"]
    for v in values or []:
        region = _extract_locale_region(v)
        if region in countries:
            return region
    return None


def detect_location():
    """Infer country from timezone first, then locale region; never uses the network."""
    tz_name = _system_timezone_name()
    tz_country = COUNTRIES_CFG["timezones"].get(tz_name) if tz_name else None
    if tz_country not in COUNTRIES_CFG["countries"]:
        tz_country = None
    locale_country = _locale_country_from_values(_system_locale_values())
    if tz_country:
        country, source = tz_country, "timezone"
    elif locale_country:
        country, source = locale_country, "locale"
    else:
        country, source = COUNTRIES_CFG.get("default_country", "US"), "default"
    return {"country": country, "country_source": source, "timezone": tz_name,
            "timezone_country": tz_country, "locale_country": locale_country}


def resolve_currency(settings, geo=None):
    """Resolve currency from explicit flags, else the detected country; safe to call offline."""
    settings = dict(settings or {})
    geo = geo or detect_location()
    countries = COUNTRIES_CFG["countries"]
    currencies = COUNTRIES_CFG["currencies"]
    explicit_country = (settings.get("country") or "").strip().upper() or None
    if explicit_country and explicit_country not in countries:
        raise ValueError(f"unknown country code {explicit_country!r}; choose one of: {', '.join(sorted(countries))}")
    explicit_code = (settings.get("currency_code") or "").strip().upper() or None
    code, source = explicit_code, ("manual" if explicit_code else None)
    if not code and explicit_country:
        code, source = countries[explicit_country]["currency"], "manual_country"
    if not code and not settings.get("no_auto_currency"):
        auto_country = geo.get("country")
        if auto_country in countries:
            code = countries[auto_country]["currency"]
            source = geo.get("country_source") or "auto"
    sym = settings.get("currency_symbol")
    rate = settings.get("currency_rate")
    if code:
        cfg = currencies.get(code) or {}
        if sym is None:
            sym = cfg.get("symbol", code)
        if rate is None:
            rate = cfg.get("rate")
    if code == "USD":
        sym = sym or "$"
        rate = float(rate) if rate is not None else 1.0
    if not code:
        sym, rate = None, None
    country = explicit_country or geo.get("country")
    out = dict(settings)
    zero_dec = set(COUNTRIES_CFG.get("zero_decimal") or [])
    out.update({
        "country": country,
        "country_name": countries.get(country, {}).get("name") if country else None,
        "currency_code": code,
        "currency_symbol": sym,
        "currency_rate": float(rate) if rate is not None else None,
        "currency_decimals": (0 if code in zero_dec else 2) if code else None,
        "rates_as_of": COUNTRIES_CFG.get("rates_as_of"),
        "currency_source": source or "none",
        "timezone": geo.get("timezone"),
        "timezone_country": geo.get("timezone_country"),
        "locale_country": geo.get("locale_country"),
    })
    return out


def _pricing_from_settings(settings):
    return {
        "price_per_million_usd": float(settings.get("price_per_million", 3.0)),
        "currency_code": settings.get("currency_code"),
        "currency_symbol": settings.get("currency_symbol") or (settings.get("currency_code") or ""),
        "currency_rate": float(settings["currency_rate"]) if settings.get("currency_rate") is not None else None,
        "currency_decimals": settings.get("currency_decimals"),
        "rates_as_of": settings.get("rates_as_of") or COUNTRIES_CFG.get("rates_as_of"),
        "country": settings.get("country"),
        "country_name": settings.get("country_name"),
        "currency_source": settings.get("currency_source"),
    }


def clean_player_name(value):
    """Optional display name: trim, strip control chars, cap at 32 chars."""
    if value is None:
        return None
    s = re.sub(r"[\x00-\x1f\x7f]+", " ", str(value))
    s = re.sub(r"\s+", " ", s).strip()
    return s[:32] if s else None


def _personalization_meta(settings):
    return {
        "country": settings.get("country"),
        "country_name": settings.get("country_name"),
        "timezone": settings.get("timezone"),
        "locale_country": settings.get("locale_country"),
        "currency_code": settings.get("currency_code"),
        "currency_source": settings.get("currency_source"),
    }


def build(year, import_paths=None, settings=None, probe=True, builtins=True):
    settings = settings or {}
    adapters = collect_builtins(year, probe_only=not builtins)
    idx0 = len(adapters)
    imports = _import_files(import_paths or [])
    import_probes = []
    for i, (path, raw) in enumerate(imports):
        a = normalize_import(raw, idx0 + i, year)
        has_tokens = any(int(r.get("tokens") or 0) > 0 for r in a["records"])
        import_probes.append({"id": a["id"], "label": a["label"], "status": "imported" if has_tokens else "import_empty",
                              "has_tokens": has_tokens, "path": path,
                              "note": (f"Imported {len(a['records'])} {year} sessions." if has_tokens
                                       else f"Imported file had no {year} sessions with tokens.")})
        if has_tokens:
            adapters.append(a)
    # Only tools that actually contribute tokens become part of the wrapped.
    usable = [a for a in adapters if a.get("available") and any(int(r.get("tokens") or 0) > 0 for r in a["records"])]
    # Deduplicate by tool id: an import for the same tool id is merged into the built-in
    # (records/sessions appended, cache breakdowns and cost summed, imported spans kept).
    by_id = {}
    for a in usable:
        if a["id"] in by_id:
            old = by_id[a["id"]]
            old["records"] += a["records"]
            old["sessions"] += a["sessions"]
            all_caps = set(old.get("caps", {})) | set(a.get("caps", {}))
            old["caps"] = {k: bool(old.get("caps", {}).get(k) or a.get("caps", {}).get(k)) for k in all_caps}
            if a.get("breakdown"):
                if old.get("breakdown"):
                    keys = set(old["breakdown"]) | set(a["breakdown"])
                    old["breakdown"] = {k: int(old["breakdown"].get(k) or 0) + int(a["breakdown"].get(k) or 0) for k in keys}
                else:
                    old["breakdown"] = {k: int(v or 0) for k, v in a["breakdown"].items()}
            if a.get("cost_usd") is not None:
                old["cost_usd"] = round(float(old.get("cost_usd") or 0.0) + float(a["cost_usd"]), 6)
            if a.get("source") == "import":
                old.setdefault("import_sessions", []).extend(a["sessions"])
                note = old.get("_note") or ""
                if "+ imported usage export" not in note:
                    old["_note"] = (note + " + imported usage export").strip()
        else:
            by_id[a["id"]] = a
    usable = list(by_id.values())

    probes = []
    if probe:
        for p in (probe_cursor(), probe_copilot()) + tuple(probe_other_tools()):
            if p and p["id"] not in by_id:
                probes.append(p)
    probes += [p for p in import_probes if p["status"] == "import_empty"]
    probes += [p for p in probes if p["id"] in by_id]  # no-op; keeps order

    # years present in records
    if not usable:
        return empty_dataset(year, settings, probes)

    all_months = [f"{year}-{m:02d}" for m in range(1, 13)]
    totals_tokens = 0
    total_sessions = 0
    by_tool = {}
    months = {m: {"month": m, "active": False, "tokens": 0, "sessions": 0, "by_tool": {}, "projects": collections.Counter(),
                  "models": collections.Counter(), "cost_usd": 0.0} for m in all_months}
    all_projects = collections.Counter()
    all_models = collections.Counter()
    days = collections.Counter()
    day_present = set()
    first_rec = None
    last_rec = None
    known_bd = empty_breakdown()
    known_tokens = 0
    logged_cost = None
    cost_tools = []
    month_wins = collections.Counter()
    subagent_info = None

    for a in usable:
        tid = a["id"]
        recs = a["records"]
        pos_recs = [r for r in recs if int(r["tokens"]) > 0]
        pos_sessions = [sess for sess in a["sessions"] if int(sess.get("tokens") or 0) > 0]
        tokens = sum(int(r["tokens"]) for r in pos_recs)
        nc = len(pos_sessions)
        totals_tokens += tokens
        total_sessions += len(pos_sessions)
        tool_months = sorted({r["month"] for r in pos_recs})
        firsts = [r["_when"] for r in pos_recs]
        first_d, last_d = min(firsts), max(firsts)
        sub = None
        if a["caps"].get("subagents"):
            sub_recs = [r for r in recs if r.get("is_subagent") and int(r["tokens"]) > 0]
            if sub_recs:
                s_tokens = sum(int(r["tokens"]) for r in sub_recs)
                daily = collections.defaultdict(lambda: {"count": 0, "tokens": 0})
                for r in sub_recs:
                    daily[r["_when"].strftime("%Y-%m-%d")]["count"] += 1
                    daily[r["_when"].strftime("%Y-%m-%d")]["tokens"] += int(r["tokens"])
                peak_day = max(daily.items(), key=lambda kv: (kv[1]["count"], kv[1]["tokens"]))
                by_m = collections.Counter()
                by_m_tok = collections.Counter()
                for r in sub_recs:
                    by_m[r["month"]] += 1
                    by_m_tok[r["month"]] += int(r["tokens"])
                pm = max(by_m.items(), key=lambda kv: kv[1])
                sub = {
                    "threads": len(sub_recs), "tokens": s_tokens,
                    "direct_threads": len(pos_sessions) - len(sub_recs),
                    "direct_tokens": tokens - s_tokens,
                    "first_date": min(r["_when"] for r in sub_recs).strftime("%Y-%m-%d"),
                    "last_date": max(r["_when"] for r in sub_recs).strftime("%Y-%m-%d"),
                    "active_days": len(daily),
                    "daily": {k: {"count": v["count"], "tokens": v["tokens"]} for k, v in sorted(daily.items())},
                    "peak_month": {"month": pm[0], "count": pm[1], "tokens": by_m_tok[pm[0]]},
                    "peak_day": {"date": peak_day[0], "count": peak_day[1]["count"], "tokens": peak_day[1]["tokens"]},
                }
                if subagent_info is None or s_tokens > subagent_info["tokens"]:
                    subagent_info = {"tool": tid, "label": a["label"], "color": a["color"], **sub}
        if a.get("breakdown"):
            known_tokens += tokens
            for k in known_bd:
                known_bd[k] += int(a["breakdown"].get(k) or 0)
        cost = a.get("cost_usd")
        if cost is not None:
            logged_cost = (logged_cost or 0.0) + float(cost)
            cost_tools.append(tid)
        by_tool[tid] = {
            "label": a["label"], "color": a["color"], "command": a["command"], "noun": a["noun"], "avatar": a["avatar"],
            "tokens": tokens, "share_pct": 0.0, "sessions": len(pos_sessions), "active_sessions": nc,
            "cost_usd": round(float(cost), 2) if cost is not None else None,
            "breakdown": a.get("breakdown"), "subagents": sub,
            "first_date": first_d.strftime("%Y-%m-%d"), "last_date": last_d.strftime("%Y-%m-%d"),
            "months": tool_months, "caps": a["caps"],
        }
        for r in recs:
            # Zero-token ledger rows (e.g. empty threads) never make a day/month/project active.
            if int(r["tokens"]) <= 0:
                continue
            when = r["_when"]
            mk = r["month"]
            if mk not in months:
                continue
            m = months[mk]
            m["active"] = True
            m["tokens"] += int(r["tokens"])
            if tid not in m["by_tool"]:
                m["by_tool"][tid] = {"tokens": 0, "sessions": 0}
            m["by_tool"][tid]["tokens"] += int(r["tokens"])
            if r.get("project"):
                m["projects"][r["project"]] += int(r["tokens"])
                all_projects[r["project"]] += int(r["tokens"])
            if r.get("model") and r.get("model") != "unknown":
                m["models"][r["model"]] += int(r["tokens"])
                all_models[r["model"]] += int(r["tokens"])
            day = when.strftime("%Y-%m-%d")
            days[day] += int(r["tokens"])
            day_present.add(day)
            m["active_days_set"] = m.get("active_days_set", set()) | {day}
            if cost is not None:
                m["cost_usd"] += float(r.get("cost_usd") if r.get("cost_usd") is not None else (float(r["tokens"]) / tokens * float(cost) if tokens else 0))
            if first_rec is None or when < first_rec[0]:
                first_rec = (when, tid)
            if last_rec is None or when > last_rec[0]:
                last_rec = (when, tid)
        for s in pos_sessions:
            mk = s.get("month") or (s["start"].strftime("%Y-%m") if s.get("start") else None)
            if mk in months:
                months[mk]["sessions"] += 1
    # per-tool month sessions (token-bearing sessions only, matching the headline count)
    for a in usable:
        for s in a["sessions"]:
            if int(s.get("tokens") or 0) <= 0:
                continue
            mk = s.get("month") or (s["start"].strftime("%Y-%m") if s.get("start") else None)
            if mk in months and a["id"] in months[mk]["by_tool"]:
                months[mk]["by_tool"][a["id"]]["sessions"] += 1

    for tid, t in by_tool.items():
        t["share_pct"] = safe_ratio(t["tokens"], totals_tokens)
    # month wins by tool (months with tokens)
    for m in months.values():
        if m["tokens"] > 0 and m["by_tool"]:
            w = max(m["by_tool"].items(), key=lambda kv: kv[1]["tokens"])[0]
            month_wins[w] += 1

    active_months = [months[m] for m in all_months if months[m]["tokens"] > 0]
    out_months = []
    for m in all_months:
        mm = months[m]
        top_projects = [{"name": k, "tokens": v, "share_pct": safe_ratio(v, mm["tokens"])} for k, v in mm["projects"].most_common(5)]
        top_models = [{"name": k, "tokens": v, "share_pct": safe_ratio(v, mm["tokens"])} for k, v in mm["models"].most_common(6)]
        out_months.append({
            "month": m, "active": mm["tokens"] > 0, "tokens": mm["tokens"], "sessions": mm["sessions"],
            "share_of_year_pct": safe_ratio(mm["tokens"], totals_tokens), "active_days": len(mm.get("active_days_set", set())),
            "by_tool": mm["by_tool"], "projects": top_projects, "models": top_models,
            "cost_usd": round(mm["cost_usd"], 2) if cost_tools else None,
        })

    # leaderboards
    day_sorted = sorted(day_present)
    days_out = {d: int(days.get(d, 0)) for d in day_sorted}
    busiest_day = None
    if days_out:
        bd_day = max(days_out.items(), key=lambda kv: kv[1])
        busiest_day = {"date": bd_day[0], "tokens": bd_day[1]}
    # longest streak over recorded days (consecutive calendar days present)
    best_streak = {"days": 0, "start": None, "end": None}
    if day_sorted:
        ds = [dt.date.fromisoformat(d) for d in day_sorted]
        s = p = ds[0]
        best = (1, s, p)
        for d in ds[1:]:
            if (d - p).days == 1:
                p = d
            else:
                s = p = d
            if (p - s).days + 1 > best[0]:
                best = ((p - s).days + 1, s, p)
        best_streak = {"days": best[0], "start": best[1].isoformat(), "end": best[2].isoformat()}
    active_out = [m for m in out_months if m["active"]]
    peak = max(active_out, key=lambda m: m["tokens"]) if active_out else None
    second = sorted(active_out, key=lambda m: -m["tokens"])[1] if len(active_out) > 1 else None
    biggest_session = None
    for a in usable:
        for s in a["sessions"]:
            if s["tokens"] > 0 and (biggest_session is None or s["tokens"] > biggest_session["tokens"]):
                biggest_session = {"tool": a["id"], "project": s.get("project"), "tokens": s["tokens"], "model": s.get("model"), "month": s.get("month")}

    project_list = [{"name": k, "tokens": v, "share_pct": safe_ratio(v, totals_tokens)} for k, v in all_projects.most_common(10) if k and k != "(unknown)"]
    model_list = [{"name": k, "tokens": v, "share_pct": safe_ratio(v, totals_tokens)} for k, v in all_models.most_common(12) if k and k != "unknown"]

    # session span (wall-clock union where a ledger exposes first/last activity)
    span = None
    total_hours = 0.0
    by_tool_hours = {}
    counted = {}
    first_activity = None
    last_activity = None
    if any(a.get("source") in ("claude_code", "codex", "opencode") for a in usable):
        try:
            ls = legacy.collect_session_span(year=year) if builtins else {}
        except Exception:
            ls = {}
        for tid, h in (ls.get("by_tool_hours_union") or {}).items():
            if tid in by_id:
                by_tool_hours[tid] = h
        total_hours += float(ls.get("hours_union") or 0)
        for tid, n in (ls.get("sessions_counted") or {}).items():
            if tid in by_id:
                counted[tid] = n
        first_activity = ls.get("first_activity")
        last_activity = ls.get("last_activity")
    # imported spans: union of sessions with an explicit end (pure imports and imports merged into a built-in)
    for a in usable:
        if a.get("source") == "import":
            imp_sessions = a["sessions"]
        else:
            imp_sessions = a.get("import_sessions") or []
        ivals = [(s["start"].timestamp(), s["end"].timestamp()) for s in imp_sessions if s.get("start") and s.get("end") and s["end"] > s["start"]]
        if ivals:
            counted[a["id"]] = counted.get(a["id"], 0) + len(imp_sessions)
            merged = []
            for st, en in sorted(ivals):
                if merged and st <= merged[-1][1]:
                    merged[-1] = (merged[-1][0], max(merged[-1][1], en))
                else:
                    merged.append((st, en))
            secs = sum(en - st for st, en in merged)
            by_tool_hours[a["id"]] = round(float(by_tool_hours.get(a["id"], 0.0)) + secs / 3600.0, 1)
            total_hours += secs / 3600.0
            fa = dt.datetime.fromtimestamp(min(x[0] for x in ivals), tz=dt.timezone.utc).isoformat()
            la = dt.datetime.fromtimestamp(max(x[1] for x in ivals), tz=dt.timezone.utc).isoformat()
            if not first_activity or fa < first_activity:
                first_activity = fa
            if not last_activity or la > last_activity:
                last_activity = la
    if total_hours > 0:
        span = {
            "hours_union": round(total_hours, 1), "days_union": round(total_hours / 24.0, 1),
            "by_tool_hours_union": {k: round(v, 1) for k, v in by_tool_hours.items()},
            "sessions_counted": counted, "first_activity": first_activity, "last_activity": last_activity,
            "covered_tools": sorted(by_tool_hours.keys()),
            "definition": "Union of [first activity, last activity] per session, summed across ledgers that expose duration. Wall-clock time with a session open — not focused work time.",
        }

    # first + last activity dates
    first_date = min(days_out) if days_out else None
    last_date = max(days_out) if days_out else None
    first_tool = None
    if first_rec:
        first_tool = first_rec[1]
    fa = {"date": first_date, "ts": first_rec[0].isoformat() if first_rec else None, "tool": first_tool,
          "label": by_tool[first_tool]["label"] if first_tool in by_tool else None,
          "command": by_tool[first_tool]["command"] if first_tool in by_tool else None}
    last_info = {"date": last_date, "tool": last_rec[1] if last_rec else None,
                 "label": by_tool[last_rec[1]]["label"] if last_rec and last_rec[1] in by_tool else None}

    # cost / cache
    known_fresh = known_bd["input"] + known_bd["output"] + known_bd["reasoning"]
    bd_known = {
        "total": known_tokens, **known_bd,
        "cache_read_share_pct": safe_ratio(known_bd["cache_read"], known_tokens),
        "fresh_share_pct": safe_ratio(known_fresh, known_tokens),
        "share_of_year_pct": safe_ratio(known_tokens, totals_tokens),
        "reporting_tools": [tid for tid, t in by_tool.items() if t.get("breakdown")],
        "non_reporting_tools": [tid for tid, t in by_tool.items() if not t.get("breakdown")],
    }
    if known_tokens <= 0:
        bd_known = None

    # days per tool (for tool-colored charts if ever needed)
    days_by_tool = {}
    for a in usable:
        for r in a["records"]:
            dd = r["_when"].strftime("%Y-%m-%d")
            days_by_tool.setdefault(dd, {})[a["id"]] = days_by_tool.get(dd, {}).get(a["id"], 0) + int(r["tokens"])

    # coverage + notes
    field_coverage = {}
    for tid, t in by_tool.items():
        field_coverage[tid] = {
            "tokens": True, "sessions": True, "timestamps": bool(t["caps"].get("timestamps")),
            "models": bool(t["caps"].get("models")), "projects": bool(t["caps"].get("projects")),
            "daily": bool(t["caps"].get("daily")), "cache": bool(t["caps"].get("breakdown")),
            "cost": t["cost_usd"] is not None, "subagents": bool(t["subagents"]), "span": bool(t["caps"].get("span")),
        }
    coverage_notes = []
    for a in usable:
        coverage_notes.append(f"{a['label']}: {a.get('_note', 'imported usage export')}")
    for p in probes:
        coverage_notes.append(f"{p['label']}: {p['note']}")

    total_days_span = None
    if first_date and last_date:
        total_days_span = (dt.date.fromisoformat(last_date) - dt.date.fromisoformat(first_date)).days + 1
    active_days = len(days_out)

    cost_info = None
    if logged_cost is not None:
        per_tool_costs = {tid: t["cost_usd"] for tid, t in by_tool.items() if t["cost_usd"] is not None}
        cost_info = {
            "total_usd": round(logged_cost, 2), "tools": cost_tools,
            "non_logging_tools": [tid for tid in by_tool if tid not in cost_tools],
            "by_tool": per_tool_costs,
            "last_month": out_months[-1]["month"] if out_months else None,
            "last_month_usd": out_months[-1]["cost_usd"] if out_months and out_months[-1]["active"] else None,
        }

    pricing = _pricing_from_settings(settings)
    data = {
        "meta": {
            "title": f"AI Agent Wrapped {year}", "year": year,
            "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "snapshot_date": last_date, "timezone": "UTC",
            "tools": list(by_tool.keys()),
            "tool_labels": {tid: t["label"] for tid, t in by_tool.items()},
            "tool_colors": {tid: t["color"] for tid, t in by_tool.items()},
            "tool_commands": {tid: t["command"] for tid, t in by_tool.items()},
            "detected": probes,
            "reader_errors": list(LAST_READER_ERRORS),
            "personalization": _personalization_meta(settings),
        },
        "totals": {
            "tokens": totals_tokens, "sessions": total_sessions,
            "active_months": len(active_months), "active_days": active_days,
            "date_range": [first_date, last_date], "span_days": total_days_span,
            "by_tool": by_tool, "breakdown_known_tools": bd_known,
            "logged_cost_usd": round(logged_cost, 2) if logged_cost is not None else None,
            "cost": cost_info, "pricing": pricing,
        },
        "months": out_months,
        "leaderboards": {
            "top_projects": project_list, "top_models": model_list,
            "peak_month": {"month": peak["month"], "tokens": peak["tokens"], "share_of_year_pct": peak["share_of_year_pct"]} if peak else None,
            "second_month": {"month": second["month"], "tokens": second["tokens"], "share_of_year_pct": second["share_of_year_pct"]} if second else None,
            "busiest_day": busiest_day,
            "active_days": active_days,
            "longest_streak": best_streak,
            "biggest_session": biggest_session,
            "month_wins_by_tool": {tid: month_wins.get(tid, 0) for tid in by_tool},
            "model_count": len([k for k, v in all_models.items() if k and k not in ("unknown", "codex-auto-review") and v > 0]),
            "project_count": len([k for k in all_projects if k and k != "(unknown)"]),
        },
        "days": days_out,
        "days_by_tool": days_by_tool,
        "days_meta": {
            "year": year, "days_recorded": active_days, "total_tokens": sum(days_out.values()),
            "first_day": first_date, "last_day": last_date,
            "by_tool": {tid: int(sum(days_by_tool.get(d, {}).get(tid, 0) for d in days_out)) for tid in by_tool},
            "attribution": {tid: t["caps"].get("daily") for tid, t in by_tool.items()},
        },
        "first_activity": fa, "last_activity": last_info,
        "session_span": span,
        "subagents": subagent_info,
        "coverage": {
            "tools_with_usage": list(by_tool.keys()), "detected_no_usage": [p["id"] for p in probes],
            "field_coverage": field_coverage, "notes": coverage_notes,
        },
        "data_quality": {"notes": coverage_notes},
    }
    pn = clean_player_name(settings.get("player_name"))
    if pn:
        data["player"] = {"name": pn}
    data["persona"] = compute_persona(data, usable, year)
    return data


def empty_dataset(year, settings, probes):
    pricing = _pricing_from_settings(settings)
    data = {
        "meta": {"title": f"AI Agent Wrapped {year}", "year": year, "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                 "snapshot_date": None, "timezone": "UTC", "tools": [], "tool_labels": {}, "tool_colors": {}, "tool_commands": {},
                 "detected": probes, "reader_errors": list(LAST_READER_ERRORS), "personalization": _personalization_meta(settings)},
        "totals": {"tokens": 0, "sessions": 0, "active_months": 0, "active_days": 0, "date_range": [None, None], "span_days": None,
                   "by_tool": {}, "breakdown_known_tools": None, "logged_cost_usd": None, "cost": None, "pricing": pricing},
        "months": [{"month": f"{year}-{m:02d}", "active": False, "tokens": 0, "sessions": 0, "share_of_year_pct": 0.0, "active_days": 0,
                    "by_tool": {}, "projects": [], "models": [], "cost_usd": None} for m in range(1, 13)],
        "leaderboards": {"top_projects": [], "top_models": [], "peak_month": None, "second_month": None, "busiest_day": None, "active_days": 0,
                         "longest_streak": {"days": 0, "start": None, "end": None}, "biggest_session": None, "month_wins_by_tool": {}},
        "days": {}, "days_by_tool": {}, "days_meta": {"year": year, "days_recorded": 0, "total_tokens": 0, "first_day": None, "last_day": None, "by_tool": {}},
        "first_activity": None, "last_activity": None, "session_span": None, "subagents": None,
        "coverage": {"tools_with_usage": [], "detected_no_usage": [p["id"] for p in probes], "field_coverage": {}, "notes": [p.get("note", p.get("path", "")) for p in probes]},
        "data_quality": {"notes": [p.get("note", p.get("path", "")) for p in probes]},
        "persona": {"traits": [], "top": None},
    }
    pn = clean_player_name(settings.get("player_name"))
    if pn:
        data["player"] = {"name": pn}
    return data


# --------------------------------------------------------------------------- persona traits
def compute_persona(d, adapters, year):
    """Only emit traits whose underlying data actually exists for this person."""
    totals = d["totals"]
    bt = totals["by_tool"]
    lb = d["leaderboards"]
    total = totals["tokens"]
    C = PERSONA_CFG
    traits = []

    def add(tid, fields, pct, score=None):
        c = C[tid]
        traits.append({
            "id": tid, "name": c["name"], "short": c["short"], "score": pct if score is None else score,
            "pct": fmt_pct(pct), "color": c["color"], "sprite": c["sprite"],
            "copy": fields["copy"].format(**fields.get("fmt", {})),
            "evidence": fields["evidence"],
        })

    # 1. Delegator — only when a tool reports subagents
    sa = d.get("subagents")
    if sa and sa["threads"] > 0 and bt[sa["tool"]]["tokens"] > 0:
        tool = bt[sa["tool"]]
        pct = round(sa["tokens"] / tool["tokens"] * 100, 1)
        single_thread = sa["threads"] == 1
        thread_noun = hesc(plural_noun(sa["threads"], tool["noun"]))
        fmt = {"threads": f"{sa['threads']:,}", "sessions": f"{tool['sessions']:,}", "label": hesc(tool["label"]),
               "noun": hesc(plural_noun(tool["sessions"], tool["noun"])), "pct": fmt_pct(pct).rstrip("%"),
               "was": "was" if single_thread else "were", "mission": "a subagent mission" if single_thread else "subagent missions"}
        add("delegator", {"copy": C["delegator"]["copy"], "fmt": fmt,
                          "evidence": C["delegator"]["evidence"].format(threads=f"{sa['threads']:,}", noun=thread_noun, tokens=fmt_tok(sa["tokens"]))}, pct)

    # 2. Marathoner — active days / calendar span
    span_days = totals.get("span_days") or 0
    active_days = totals["active_days"]
    if span_days >= 7 and active_days >= 1:
        pct = round(active_days / span_days * 100, 1)
        key = "copy_high" if pct >= 50 else "copy_low"
        add("marathoner", {"copy": C["marathoner"][key], "fmt": {"active": active_days, "span": span_days, "pct": fmt_pct(pct)},
                           "evidence": C["marathoner"]["evidence"].format(active=active_days, span=span_days)}, pct)

    # 3. Finisher — longest streak share of active days
    st = lb.get("longest_streak") or {}
    if st.get("days", 0) >= 2 and active_days:
        pct = round(st["days"] / active_days * 100, 1)
        a, b = st["start"], st["end"]
        span_txt = f"{short_date(a)} → {short_date(b)}" if a and b else f"{st['days']} days"
        add("finisher", {"copy": C["finisher"]["copy"], "fmt": {"days": st["days"], "span": span_txt, "pct": fmt_pct(pct), "active": active_days},
                         "evidence": C["finisher"]["evidence"].format(days=st["days"], span=span_txt)}, pct)

    # 4. Cache Whisperer — only where a cache split is reported
    bk = totals.get("breakdown_known_tools")
    if bk and bk["total"] > 0 and bk["cache_read"] > 0:
        pct = round(bk["cache_read_share_pct"], 1)
        known_ids = bk["reporting_tools"]
        unknown_ids = bk["non_reporting_tools"]
        ccfg = C["cache"]
        if len(known_ids) == 1:
            t = bt[known_ids[0]]
            copy = ccfg["copy_single"].format(label=hesc(t["label"]), pct=fmt_pct(pct), tokens=fmt_tok(t["tokens"]))
        else:
            parts = []
            for tid in known_ids[:2]:
                t = bt[tid]
                share = round(t["breakdown"]["cache_read"] / t["tokens"] * 100, 1) if t["tokens"] else 0
                parts.append(f"{hesc(t['label'])} <b>{fmt_pct(share)} cache reads</b> ({fmt_tok(t['tokens'])})")
            if len(known_ids) > 2:
                parts.append(f"+{len(known_ids) - 2} more")
            parts_txt = parts[0] if len(parts) == 1 else ccfg["copy_parts_join"].format(lead=", ".join(parts[:-1]), last=parts[-1])
            copy = ccfg["copy_multi"].format(parts=parts_txt, pct=fmt_pct(pct), known_total=fmt_tok(bk["total"]))
        if unknown_ids:
            names = [bt[t]["label"] for t in unknown_ids]
            who = names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]
            unk_tok = sum(bt[t]["tokens"] for t in unknown_ids)
            tpl = ccfg["copy_unknown_one"] if len(names) == 1 else ccfg["copy_unknown_many"]
            copy += tpl.format(who=hesc(who), tokens=fmt_tok(unk_tok))
        traits.append({"id": "cache", "name": ccfg["name"], "short": ccfg["short"], "score": pct, "pct": fmt_pct(pct),
                       "color": ccfg["color"], "sprite": ccfg["sprite"], "copy": copy,
                       "evidence": ccfg["evidence"].format(pct=fmt_pct(pct), total=fmt_tok(bk["total"]))})

    # 5. Model-Hopper — monthly model leader changes
    mseries = []
    for m in d["months"]:
        if m["active"] and m.get("models"):
            mseries.append((m["month"], m["models"][0]["name"]))
    nm_models = int(lb.get("model_count") or 0)
    if len(mseries) >= 2 and nm_models >= 2:
        switches = len(mseries) - 1
        changes = sum(1 for i in range(1, len(mseries)) if mseries[i][1] != mseries[i - 1][1])
        pct = round(changes / switches * 100, 1)
        hcfg = C["hopper"]
        if changes > 0:
            best = (1, mseries[0][1], mseries[0][0], mseries[0][0]); run = 1
            for i in range(1, len(mseries)):
                run = run + 1 if mseries[i][1] == mseries[i - 1][1] else 1
                if run > best[0]:
                    best = (run, mseries[i][1], mseries[i - run + 1][0], mseries[i][0])
            rlen, rmodel, rstart, rend = best
            when = f"{MONTHS[int(rstart[5:7]) - 1]} to {MONTHS[int(rend[5:7]) - 1]}" if rlen > 1 else MONTHS[int(rstart[5:7]) - 1]
            add("hopper", {"copy": hcfg["copy"], "fmt": {"changes": changes, "switches": switches, "models": nm_models, "reign_model": hesc(rmodel), "reign_when": when},
                           "evidence": hcfg["evidence"].format(changes=changes, switches=switches, models=nm_models)}, pct)
    elif nm_models >= 3:
        hcfg = C["hopper"]
        add("hopper", {"copy": hcfg["copy_many_models"], "fmt": {"models": nm_models},
                       "evidence": f"{nm_models} different models"}, 100.0)

    # 6. Weekend Warrior — weekend share of tokens
    days = d["days"]
    if days and total > 0:
        wk_tok, wk_days = 0, 0
        for day, tok in days.items():
            if dt.date.fromisoformat(day).weekday() >= 5:
                wk_tok += tok; wk_days += 1
        pct = round(wk_tok / total * 100, 1)
        if wk_tok > 0:
            c = C["weekend"]
            add("weekend", {"copy": c["copy"], "fmt": {"pct": fmt_pct(pct), "tokens": fmt_tok(wk_tok), "days": wk_days},
                            "evidence": c["evidence"].format(tokens=fmt_tok(wk_tok), days=wk_days)}, pct)

    # 7. Night Owl — share of tokens in sessions started 21:00–05:00 local time
    tz = dt.datetime.now().astimezone().tzinfo
    night_tok, hour0_tok, seen_tok = 0, 0, 0
    for a in adapters:
        for r in a["records"]:
            when = r.get("_when")
            if not when:
                continue
            loc = when.astimezone(tz); tok = int(r["tokens"]); seen_tok += tok
            if loc.hour >= 21 or loc.hour < 5:
                night_tok += tok
            if loc.hour == 0:
                hour0_tok += tok
    if seen_tok > 0 and night_tok > 0:
        pct = round(night_tok / seen_tok * 100, 1)
        c = C["night"]
        add("night", {"copy": c["copy"], "fmt": {"pct": fmt_pct(pct), "midnight": fmt_tok(hour0_tok)},
                      "evidence": c["evidence"].format(night_tokens=fmt_tok(night_tok))}, pct)

    # 8. Homebody — share in top three projects
    projects = lb.get("top_projects") or []
    if projects and total > 0:
        hb = C["homebody"]
        top3 = projects[:3]
        share = round(sum(p["share_pct"] for p in top3), 1)
        key = "copy_one" if len(projects) == 1 else ("copy_few" if len(top3) < 3 else "copy_three")
        add("homebody", {"copy": hb[key], "fmt": {"pct": fmt_pct(share), "count": len(top3), "project": hesc(projects[0]["name"]), "project_pct": fmt_pct(projects[0]["share_pct"])},
                         "evidence": hb["evidence"].format(count=min(3, len(projects)), pct=fmt_pct(share))}, share)

    order = ["delegator", "marathoner", "finisher", "cache", "hopper", "weekend", "night", "homebody"]
    traits.sort(key=lambda t: order.index(t["id"]) if t["id"] in order else 99)
    return {"traits": traits, "top": traits[0]["id"] if traits else None, "order": order}


def sync_days_export(data, out_path):
    """Keep the standalone days.json beside wrapped.json in sync with the canonical dataset."""
    out_path = Path(out_path)
    days = {}
    by_day_tool = data.get("days_by_tool") or {}
    for day, tok in (data.get("days") or {}).items():
        row = {"tokens": int(tok)}
        per = by_day_tool.get(day) or {}
        for tid in data["meta"].get("tools", []):
            row[tid] = int(per.get(tid, 0))
        for tid, v in per.items():
            row.setdefault(tid, int(v))
        days[day] = row
    dm = data.get("days_meta") or {}
    payload = {"year": data["meta"]["year"], "days": days,
               "meta": {k: dm.get(k) for k in ("year", "days_recorded", "total_tokens", "first_day", "last_day", "by_tool", "attribution")}}
    target = out_path.parent / "days.json"
    target.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
    return target


# --------------------------------------------------------------------------- main
def select_data_year(requested_year, imports, settings, probe, builtins, now=None):
    """Build for the requested year, or default to the latest active year (so New Year runs never show an empty deck)."""
    now = now or dt.datetime.now(dt.timezone.utc)
    if requested_year is not None:
        return build(requested_year, imports, settings, probe=probe, builtins=builtins), requested_year
    year = now.year
    data = build(year, imports, settings, probe=probe, builtins=builtins)
    if not data["totals"]["tokens"]:
        candidates = [year - 1, year - 2, year - 3]
    elif now.month <= 2:
        candidates = [year - 1]
    else:
        candidates = []
    for cy in candidates:
        cand = build(cy, imports, settings, probe=probe, builtins=builtins)
        if not cand["totals"]["tokens"]:
            continue
        if data["totals"]["tokens"] and now.month <= 2 and cand["totals"]["tokens"] <= data["totals"]["tokens"]:
            continue
        data, year = cand, cy
        break
    if year != now.year:
        data["meta"]["year_fallback_from"] = now.year
    return data, year



# --------------------------------------------------------------------------- import templates
def _detected_from_saved(out_path):
    """Read detected tools from an existing wrapped.json; returns (list|None, used_ids, year)."""
    try:
        raw = _read_json(out_path)
    except Exception:
        return None, set(), None
    if not isinstance(raw, dict):
        return None, set(), None
    meta = raw.get("meta") or {}
    detected = meta.get("detected")
    if not isinstance(detected, list):
        return None, set(), meta.get("year")
    return detected, {str(t).lower() for t in (meta.get("tools") or [])}, meta.get("year")


def write_import_templates(out_path=None, import_dir=None, year=None):
    """Write starter data/imports/<tool>.json files for detected-but-unused tools.

    Never overwrites an existing template and never invents usage: each file carries an
    empty sessions list plus a format example to fill from the app's real usage export.
    """
    out_path = Path(out_path) if out_path else ROOT / "data" / "wrapped.json"
    import_dir = Path(import_dir) if import_dir else ROOT / "data" / "imports"
    detected, used_ids, saved_year = _detected_from_saved(out_path)
    if year is not None:
        wrapped_year = int(year)
    elif saved_year:
        wrapped_year = int(saved_year)
    else:
        wrapped_year = dt.datetime.now(dt.timezone.utc).year
    if detected is None:
        detected = [p for p in (probe_cursor(), probe_copilot()) + tuple(probe_other_tools()) if p]

    seen, targets = set(), []
    for probe in detected:
        if not isinstance(probe, dict):
            continue
        tid = re.sub(r"[^a-z0-9_\-]+", "", str(probe.get("id") or "").strip().lower())
        if not tid or tid in seen or tid in used_ids:
            continue
        seen.add(tid)
        meta = TOOL_META.get(tid, {})
        targets.append({
            "id": tid,
            "label": str(probe.get("label") or meta.get("label") or tid.replace("_", " ").title()),
            "color": meta.get("color") or FALLBACK_COLORS[len(targets) % len(FALLBACK_COLORS)],
        })

    written, skipped = [], []
    if targets:
        import_dir.mkdir(parents=True, exist_ok=True)
    for t in targets:
        dest = import_dir / (t["id"] + ".json")
        if dest.exists():
            skipped.append(str(dest))
            continue
        payload = {
            "tool": t["id"],
            "label": t["label"],
            "color": t["color"],
            "_how_to_fill": (
                f"Export your {t['label']} usage for {wrapped_year} and paste sessions into the sessions array. "
                "Only ts and tokens are required per session; see _example_session for the optional fields that "
                "unlock more cards. Delete this note when done, then run: python3 collect_any.py --out data/wrapped.json"
            ),
            "_example_session": {
                "ts": f"{wrapped_year}-04-02T10:00:00Z",
                "tokens": 120000,
                "model": "claude-sonnet-4",
                "project": "my-app",
                "cost_usd": 0.42,
                "input": 1000,
                "output": 300,
                "cache_read": 118000,
                "cache_write": 0,
                "reasoning": 0,
                "duration_minutes": 25,
                "subagent": False,
            },
            "sessions": [],
        }
        dest.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        written.append(str(dest))
    return {
        "ok": True, "year": wrapped_year, "dir": str(import_dir),
        "written": written, "skipped": skipped,
        "targets": [{"id": t["id"], "label": t["label"]} for t in targets],
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--year", type=int, default=None, help="year to wrap (default: latest active year, starting from the current UTC year)")
    ap.add_argument("--out", default=str(ROOT / "data" / "wrapped.json"))
    ap.add_argument("--import", dest="imports", action="append", default=[], help="import JSON file or directory (repeatable)")
    ap.add_argument("--no-probe", action="store_true", help="do not probe detected-but-unsupported tools")
    ap.add_argument("--no-builtins", action="store_true", help="skip built-in Claude Code / Codex / OpenCode readers (use with --import)")
    ap.add_argument("--price-per-million", type=float, default=DEFAULT_PRICE_PER_M, help="flat reference price per 1M tokens for the Price Tag estimate (USD; illustrative, not a bill)")
    ap.add_argument("--player-name", default=None, help="optional display name (stored as player.name; first name shown on the wrapped cover/clip/picture and prefills the leaderboard)")
    ap.add_argument("--country", default=None, help="ISO country code to personalize currency (e.g. IN, DE, JP); auto-detected when omitted")
    ap.add_argument("--no-auto-currency", action="store_true", help="skip locale/timezone currency detection and stay USD-only")
    ap.add_argument("--currency-code", default=None, help="override local currency code, e.g. EUR")
    ap.add_argument("--currency-symbol", default=None, help="override local currency symbol, e.g. €")
    ap.add_argument("--currency-rate", type=float, default=None, help="override units of local currency per 1 USD")
    ap.add_argument("--write-import-templates", action="store_true", help="write starter data/imports/<tool>.json templates for detected-but-unused tools (e.g. Cursor, GitHub Copilot) and exit")
    ap.add_argument("--import-dir", default=None, help="directory for --write-import-templates (default: data/imports)")
    args = ap.parse_args()

    if args.write_import_templates:
        res = write_import_templates(out_path=args.out, import_dir=args.import_dir or (ROOT / "data" / "imports"), year=args.year)
        if res["written"]:
            print(f"Wrote {len(res['written'])} import template{'s' if len(res['written']) != 1 else ''} for {res['year']} in {res['dir']}:")
            for path in res["written"]:
                print("  " + path)
            print(f"Fill sessions[] with real usage (ts + tokens required), then run: python3 collect_any.py --out {args.out}")
        elif res["skipped"]:
            print("Import templates already exist; left untouched:")
            for path in res["skipped"]:
                print("  " + path)
        else:
            print("No detected tools need import templates; nothing to place.")
        if res["written"] and res["skipped"]:
            print("Left existing template(s) untouched:")
            for path in res["skipped"]:
                print("  " + path)
        return

    imports = list(args.imports)
    auto_dir = ROOT / "data" / "imports"
    if auto_dir.is_dir():
        for p in sorted(auto_dir.glob("*.json")):
            if str(p) not in imports:
                imports.append(str(p))
    settings = {
        "price_per_million": args.price_per_million,
        "player_name": args.player_name,
        "country": args.country,
        "no_auto_currency": args.no_auto_currency,
        "currency_code": args.currency_code,
        "currency_symbol": args.currency_symbol,
        "currency_rate": args.currency_rate,
    }
    try:
        settings = resolve_currency(settings)
    except ValueError as exc:
        ap.error(str(exc))
    now = dt.datetime.now(dt.timezone.utc)
    data, wrapped_year = select_data_year(args.year, imports, settings, probe=not args.no_probe, builtins=not args.no_builtins, now=now)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    sync_days_export(data, out)
    t = data["totals"]
    print(f"Wrote {out}")
    if wrapped_year != now.year and args.year is None:
        print(f"  no/little activity in {now.year}; wrapped {wrapped_year} instead (pass --year {now.year} to force it)")
    if not t["tokens"]:
        print("  no token ledgers found" + (f"; detected: {', '.join(p['label'] for p in data['meta']['detected'])}" if data["meta"]["detected"] else ""))
        return
    print(f"  tokens   : {t['tokens']:,}")
    print(f"  sessions : {t['sessions']:,}")
    print("  tools    : " + ", ".join(f"{v['label']} {fmt_tok(v['tokens'])} ({v['share_pct']}%)" for v in t["by_tool"].values()))
    pz = data["meta"].get("personalization") or {}
    if pz.get("country"):
        cur = pz.get("currency_code") or "USD only"
        print(f"  locale   : {pz.get('country_name') or pz['country']} ({pz['country']}) · {cur} · via {pz.get('currency_source')} · timezone {pz.get('timezone') or 'unknown'}")
    if data["meta"]["detected"]:
        print("  detected (no token ledger): " + ", ".join(p["label"] for p in data["meta"]["detected"]))
    if data["persona"]["traits"]:
        print("  persona  : " + ", ".join(f"{tr['short']} {tr['pct']}" for tr in data["persona"]["traits"]))


if __name__ == "__main__":
    main()
