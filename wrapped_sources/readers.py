"""Read-only local source readers for built-in agent ledgers.

These parsers only ever read metadata: timestamps, token counters, model names,
project paths and (internal, never rendered) session titles. Prompts, message
bodies, code and credentials are not read or stored.

Paths are resolved from the current HOME at import time (so tests can point HOME
at a fixture directory). Each reader returns empty structures when its source is
absent; nothing is assumed about which tools a person uses.
"""
import collections
import datetime as dt
import glob
import json
import os
import re
import shutil
import sqlite3
import tempfile
from pathlib import Path

HOME = Path.home()
HOME_STR = str(HOME)
CLAUDE_DIR = HOME / ".claude" / "projects"
CODEX_DB = HOME / ".codex" / "state_5.sqlite"
OPENCODE_DB = HOME / ".local" / "share" / "opencode" / "opencode.db"



class _ROConnection:
    """Thin wrapper so a temp-snapshot fallback connection can clean up on close()."""
    def __init__(self, con, tmpdir=None):
        object.__setattr__(self, "_con", con)
        object.__setattr__(self, "_tmpdir", tmpdir)

    def __getattr__(self, name):
        return getattr(self._con, name)

    def __setattr__(self, name, value):
        if name in ("_con", "_tmpdir"):
            object.__setattr__(self, name, value)
        else:
            setattr(self._con, name, value)

    def close(self):
        try:
            self._con.close()
        finally:
            td = self._tmpdir
            if td:
                shutil.rmtree(td, ignore_errors=True)


def connect_ro(db_path):
    """Open a local SQLite ledger read-only without modifying it.

    WAL-mode databases without a -shm/-wal sidecar can refuse a pure `mode=ro` open
    ('unable to open database file'). We then try `immutable=1` when there is no live
    WAL, and finally fall back to a temporary snapshot copy (db + sidecars) so the
    original ledger is never written to.
    """
    p = Path(db_path)
    con = None
    try:
        con = sqlite3.connect(f"file:{p}?mode=ro", uri=True, timeout=5)
        con.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
        return con
    except sqlite3.Error:
        if con is not None:
            try:
                con.close()
            except Exception:
                pass
    wal = Path(str(p) + "-wal")
    if not wal.exists() or wal.stat().st_size == 0:
        con = None
        try:
            con = sqlite3.connect(f"file:{p}?mode=ro&immutable=1", uri=True, timeout=5)
            con.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
            return con
        except sqlite3.Error:
            if con is not None:
                try:
                    con.close()
                except Exception:
                    pass
    td = tempfile.mkdtemp(prefix="wrapped-db-")
    try:
        dst = Path(td) / p.name
        shutil.copy2(p, dst)
        for suffix in ("-wal", "-shm"):
            side = Path(str(p) + suffix)
            if side.exists():
                shutil.copy2(side, str(dst) + suffix)
        con = sqlite3.connect(str(dst), timeout=5)
        con.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
        return _ROConnection(con, td)
    except Exception:
        shutil.rmtree(td, ignore_errors=True)
        raise


def utc_from_ts(ts):
    return dt.datetime.fromtimestamp(float(ts), tz=dt.timezone.utc)


def project_name(path):
    """Reduce an absolute workdir to a stable project label."""
    p = (path or "").strip().rstrip("/")
    if not p:
        return "(unknown)"
    for root in (f"{HOME_STR}/Desktop/", f"{HOME_STR}/Downloads/"):
        if p.startswith(root):
            first = p[len(root):].split("/")[0]
            return first.split(":")[0] if ":" in first else first
    home_root = f"{HOME_STR}/"
    if p.startswith(home_root):
        first = p[len(home_root):].split("/")[0]
        return first.split(":")[0] if ":" in first else first
    if p == HOME_STR:
        return "~"
    base = os.path.basename(p)
    return base or p


def clean_title(title, max_len=112):
    """Return a readable session title, or None if it is noise/private-ish junk."""
    t = re.sub(r"\s+", " ", (title or "").strip())
    low = t.lower()
    if len(t) < 8 or len(low) < 8:
        return None
    if t.startswith("#") or "files mentioned by the user" in low:
        return None
    if low.startswith("reply with exactly") or "<in-app-browser-context" in low:
        return None
    if low.startswith("new session -") or low in {"fix", "done implement it", "casual greeting", "greeting", "hi", "hello", "test"}:
        return None
    if len(t) > max_len:
        t = t[: max_len - 1].rstrip() + "…"
    return t


def fallback_title(title):
    t = re.sub(r"\s+", " ", (title or "").strip())
    if not t:
        return "(untitled)"
    if t.startswith("#") or "files mentioned by the user" in t.lower():
        return "(attachment-heavy session)"
    return t[:96]


def collect_claude():
    """Parse Claude Code transcripts, deduping streamed assistant usage records.

    Claude Code writes several assistant entries for the same streamed message
    (same message.id + requestId) with growing usage. Keeping the final record
    per key avoids double counting. Synthetic/zero-usage entries are dropped.
    """
    files = sorted(glob.glob(str(CLAUDE_DIR / "**" / "*.jsonl"), recursive=True))
    groups = {}
    raw_records = 0
    for f in files:
        with open(f, "r", errors="ignore") as fh:
            for line_no, line in enumerate(fh, 1):
                try:
                    o = json.loads(line)
                except Exception:
                    continue
                msg = o.get("message")
                if o.get("type") != "assistant" or not isinstance(msg, dict):
                    continue
                usage = msg.get("usage")
                if not isinstance(usage, dict):
                    continue
                raw_records += 1
                mid = msg.get("id")
                # Messages without an id must not collapse into one None/None bucket.
                key = (mid, o.get("requestId")) if mid else (f, line_no)
                # later record for the same streamed message wins (file order == timestamp order)
                groups[key] = (o, msg, usage)

    records = []
    for (_, _), (o, msg, usage) in groups.items():
        model = msg.get("model") or "unknown"
        if model == "<synthetic>":
            continue
        inp = int(usage.get("input_tokens") or 0)
        out = int(usage.get("output_tokens") or 0)
        cache_write = int(usage.get("cache_creation_input_tokens") or 0)
        cache_read = int(usage.get("cache_read_input_tokens") or 0)
        total = inp + out + cache_write + cache_read
        if total <= 0:
            continue
        ts = str(o.get("timestamp") or "")
        if len(ts) < 10:
            continue
        records.append({
            "ts": ts,
            "month": ts[:7],
            "day": ts[:10],
            "tokens": total,
            "input": inp,
            "output": out,
            "cache_read": cache_read,
            "cache_write": cache_write,
            "model": model,
            "project": project_name(o.get("cwd")),
            "session": o.get("sessionId") or "unknown",
        })

    sessions = {}
    for r in records:
        s = sessions.setdefault(r["session"], {
            "id": r["session"], "tool": "claude_code", "project": r["project"],
            "tokens": 0, "messages": 0, "models": collections.Counter(),
            "months": collections.Counter(), "first": r["ts"], "last": r["ts"],
        })
        s["tokens"] += r["tokens"]
        s["messages"] += 1
        s["models"][r["model"]] += r["tokens"]
        s["months"][r["month"]] += r["tokens"]
        s["first"] = min(s["first"], r["ts"])
        s["last"] = max(s["last"], r["ts"])

    month_data = collections.defaultdict(lambda: {
        "tokens": 0, "input": 0, "output": 0, "cache_read": 0, "cache_write": 0,
        "messages": 0, "projects": collections.Counter(), "models": collections.Counter(),
        "sessions": set(),
    })
    for r in records:
        m = month_data[r["month"]]
        m["tokens"] += r["tokens"]
        for k in ("input", "output", "cache_read", "cache_write"):
            m[k] += r[k]
        m["messages"] += 1
        m["projects"][r["project"]] += r["tokens"]
        m["models"][r["model"]] += r["tokens"]
        m["sessions"].add(r["session"])

    return {
        "records": records, "sessions": sessions, "month_data": month_data,
        "meta": {
            "files": len(files), "raw_records": raw_records,
            "deduped_records": len(records), "sessions": len(sessions),
            "months": sorted({r["month"] for r in records}),
            "date_range": [min(r["ts"] for r in records), max(r["ts"] for r in records)] if records else None,
        },
    }


def collect_codex():
    """Read the Codex local state DB (threads metadata + tokens_used per thread)."""
    if not CODEX_DB.exists():
        return {"records": [], "sessions": {}, "month_data": {}, "meta": {"missing": True}}
    con = connect_ro(CODEX_DB)
    con.row_factory = sqlite3.Row
    cols = {r[1] for r in con.execute("PRAGMA table_info(threads)")}
    want = ["id", "created_at", "updated_at", "source", "cwd", "title", "tokens_used",
            "model", "reasoning_effort", "archived", "rollout_path"]
    select = ", ".join([c for c in want if c in cols])
    rows = con.execute(f"SELECT {select} FROM threads").fetchall()
    con.close()

    records = []
    sessions = {}
    month_data = collections.defaultdict(lambda: {
        "tokens": 0, "threads": 0, "threads_with_tokens": 0,
        "projects": collections.Counter(), "models": collections.Counter(),
        "subagent_tokens": 0, "subagent_threads": 0,
    })
    source_tokens = collections.Counter()
    source_threads = collections.Counter()
    rollout_exists = 0

    for r in rows:
        d = dict(r)
        created = d.get("created_at") or 0
        when = utc_from_ts(created)
        month, day = when.strftime("%Y-%m"), when.strftime("%Y-%m-%d")
        tokens = int(d.get("tokens_used") or 0)
        source = (d.get("source") or "unknown").strip()
        is_subagent = source.startswith("{")
        src_key = "subagent" if is_subagent else source
        project = project_name(d.get("cwd"))
        model = d.get("model") or "unknown"
        title_raw = d.get("title") or ""
        title_clean = clean_title(title_raw)
        title_fallback = fallback_title(title_raw)
        rp = d.get("rollout_path") or ""
        if rp and (os.path.exists(rp) or os.path.exists(rp + ".zst")):
            rollout_exists += 1

        source_tokens[src_key] += tokens
        source_threads[src_key] += 1

        records.append({
            "ts": when,
            "month": month, "day": day,
            "tokens": tokens, "model": model, "project": project,
            "title": title_clean, "title_fallback": title_fallback,
            "source": src_key, "is_subagent": is_subagent,
            "session": d.get("id") or "unknown",
        })

        m = month_data[month]
        m["tokens"] += tokens
        m["threads"] += 1
        if tokens > 0:
            m["threads_with_tokens"] += 1
        m["projects"][project] += tokens
        m["models"][model] += tokens
        if is_subagent:
            m["subagent_tokens"] += tokens
            m["subagent_threads"] += 1

        sessions[d.get("id") or "unknown"] = {
            "id": d.get("id") or "unknown", "tool": "codex", "project": project,
            "tokens": tokens, "title": title_clean or title_fallback,
            "title_clean": title_clean, "model": model, "source": src_key,
            "month": month,
        }

    nonzero = [r for r in records if r["tokens"] > 0]
    return {
        "records": records, "sessions": sessions, "month_data": month_data,
        "meta": {
            "threads": len(records), "threads_with_tokens": len(nonzero),
            "months": sorted({r["month"] for r in records}),
            "date_range": [min(r["ts"] for r in records).isoformat(), max(r["ts"] for r in records).isoformat()] if records else None,
            "source_threads": dict(source_threads), "source_tokens": dict(source_tokens),
            "rollout_files_present": rollout_exists,
        },
    }


def collect_opencode():
    """Read OpenCode's local SQLite DB, preferring session_v2 when present."""
    if not OPENCODE_DB.exists():
        return {"records": [], "sessions": {}, "month_data": {}, "meta": {"missing": True}}
    con = connect_ro(OPENCODE_DB)
    con.row_factory = sqlite3.Row
    tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    table = "session_v2" if "session_v2" in tables else "session"
    cols = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
    want = ["id", "directory", "title", "model", "time_created", "time_updated", "cost",
            "tokens_input", "tokens_output", "tokens_reasoning", "tokens_cache_read",
            "tokens_cache_write"]
    select = ", ".join([c for c in want if c in cols])
    rows = con.execute(f"SELECT {select} FROM {table}").fetchall()
    con.close()

    def model_name(raw):
        if not raw:
            return "unknown"
        try:
            obj = json.loads(raw)
            return obj.get("id") or raw
        except Exception:
            return str(raw)

    records = []
    sessions = {}
    month_data = collections.defaultdict(lambda: {
        "tokens": 0, "input": 0, "output": 0, "reasoning": 0, "cache_read": 0,
        "cache_write": 0, "cost": 0.0, "sessions": 0,
        "projects": collections.Counter(), "models": collections.Counter(),
    })
    for r in rows:
        d = dict(r)
        ts_ms = d.get("time_created") or 0
        when = utc_from_ts(float(ts_ms) / 1000.0)
        month, day = when.strftime("%Y-%m"), when.strftime("%Y-%m-%d")
        inp = int(d.get("tokens_input") or 0)
        out = int(d.get("tokens_output") or 0)
        reasoning = int(d.get("tokens_reasoning") or 0)
        cr = int(d.get("tokens_cache_read") or 0)
        cw = int(d.get("tokens_cache_write") or 0)
        total = inp + out + reasoning + cr + cw
        cost = float(d.get("cost") or 0.0)
        model = model_name(d.get("model"))
        project = project_name(d.get("directory"))
        title_raw = d.get("title") or ""
        title_clean = clean_title(title_raw)
        title_fallback = fallback_title(title_raw)
        rec = {
            "ts": when, "month": month, "day": day,
            "tokens": total, "input": inp, "output": out, "reasoning": reasoning,
            "cache_read": cr, "cache_write": cw, "cost": cost,
            "model": model, "project": project,
            "title": title_clean, "title_fallback": title_fallback,
            "session": d.get("id") or "unknown",
        }
        records.append(rec)
        m = month_data[month]
        m["tokens"] += total
        for k in ("input", "output", "reasoning", "cache_read", "cache_write"):
            m[k] += rec[k]
        m["cost"] += cost
        m["sessions"] += 1
        m["projects"][project] += total
        m["models"][model] += total
        sessions[rec["session"]] = {
            "id": rec["session"], "tool": "opencode", "project": project,
            "tokens": total, "title": title_clean or title_fallback,
            "title_clean": title_clean, "model": model, "month": month,
            "cost": cost,
        }

    nonzero = [r for r in records if r["tokens"] > 0]
    return {
        "records": records, "sessions": sessions, "month_data": month_data,
        "meta": {
            "table": table, "sessions": len(records), "sessions_with_tokens": len(nonzero),
            "months": sorted({r["month"] for r in records}),
            "date_range": [min(r["ts"] for r in records).isoformat(), max(r["ts"] for r in records).isoformat()] if records else None,
            "cost_usd": round(sum(r["cost"] for r in records), 2),
        },
    }


def collect_session_span(year=None):
    """Union of [first, last] activity per session/thread, across all three tools.

    Wall-clock time during which at least one agent session was open. Pass a year to
    restrict the span to sessions/activity in that calendar year (UTC). This is NOT
    focused work time — sessions can stay open between turns — so label it honestly
    ("hours with a session open").
    """
    intervals = []
    year_start = year_end = None
    if year is not None:
        year_start = dt.datetime(int(year), 1, 1, tzinfo=dt.timezone.utc).timestamp()
        year_end = dt.datetime(int(year) + 1, 1, 1, tzinfo=dt.timezone.utc).timestamp()

    def in_year(ts):
        return year_start is None or (year_start <= ts < year_end)

    codex_count = 0
    if CODEX_DB.exists():
        try:
            con = connect_ro(CODEX_DB)
            try:
                sql = "SELECT created_at, updated_at FROM threads WHERE tokens_used > 0"
                params = ()
                if year_start is not None:
                    sql += " AND created_at >= ? AND created_at < ?"
                    params = (year_start, year_end)
                for a, b in con.execute(sql, params):
                    if b and b > a and in_year(float(a)):
                        intervals.append((float(a), float(b), "codex")); codex_count += 1
            finally:
                con.close()
        except Exception:
            pass
    oc_count = 0
    if OPENCODE_DB.exists():
        try:
            con = connect_ro(OPENCODE_DB)
            try:
                tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                table = "session_v2" if "session_v2" in tables else ("session" if "session" in tables else None)
                if table:
                    cols = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
                    if {"time_created", "time_updated"} <= cols:
                        tok_cols = [c for c in ("tokens_input", "tokens_output", "tokens_reasoning", "tokens_cache_read", "tokens_cache_write") if c in cols]
                        where = ["time_updated > time_created"]
                        params = []
                        if tok_cols:
                            where.append("(" + " + ".join(f"COALESCE({c}, 0)" for c in tok_cols) + ") > 0")
                        if year_start is not None:
                            where.append("time_created >= ? AND time_created < ?")
                            params += [year_start * 1000.0, year_end * 1000.0]
                        sql = f"SELECT time_created, time_updated FROM {table} WHERE " + " AND ".join(where)
                        for a, b in con.execute(sql, params):
                            if b and b > a and in_year(a / 1000.0):
                                intervals.append((a / 1000.0, b / 1000.0, "opencode")); oc_count += 1
            finally:
                con.close()
        except Exception:
            pass
    claude_count = 0
    if CLAUDE_DIR.exists():
        spans = {}
        for f in sorted(CLAUDE_DIR.glob("**/*.jsonl")):
            try:
                fh = open(f, "r", errors="ignore")
            except OSError:
                continue
            with fh:
                for line in fh:
                    try:
                        o = json.loads(line)
                    except Exception:
                        continue
                    ts, sid = o.get("timestamp"), o.get("sessionId")
                    if not ts or not sid:
                        continue
                    try:
                        t = dt.datetime.fromisoformat(str(ts).replace("Z", "+00:00")).timestamp()
                    except Exception:
                        continue
                    if not in_year(t):
                        continue
                    lo, hi = spans.get(sid, (t, t))
                    spans[sid] = (min(lo, t), max(hi, t))
        for a, b in spans.values():
            if b > a:
                intervals.append((a, b, "claude_code")); claude_count += 1

    def union_hours(items):
        out = []
        for a, b in sorted((x[0], x[1]) for x in items):
            if out and a <= out[-1][1]:
                out[-1] = (out[-1][0], max(out[-1][1], b))
            else:
                out.append((a, b))
        return sum(b - a for a, b in out), out

    total_secs, merged = union_hours(intervals)
    by_tool = {}
    for tool in ("codex", "opencode", "claude_code"):
        secs, _ = union_hours([(a, b) for a, b, t in intervals if t == tool])
        by_tool[tool] = round(secs / 3600.0, 1)
    first = dt.datetime.fromtimestamp(min(a for a, _, _ in intervals), tz=dt.timezone.utc).isoformat() if intervals else None
    last = dt.datetime.fromtimestamp(max(b for _, b, _ in intervals), tz=dt.timezone.utc).isoformat() if intervals else None
    return {
        "hours_union": round(total_secs / 3600.0, 1),
        "days_union": round(total_secs / 86400.0, 1),
        "by_tool_hours_union": by_tool,
        "sessions_counted": {"codex": codex_count, "opencode": oc_count, "claude_code": claude_count},
        "first_activity": first,
        "last_activity": last,
        "definition": "Union of [first activity, last activity] per session/thread across Claude Code, Codex and OpenCode. Wall-clock time with at least one agent session open — not focused work time.",
    }
