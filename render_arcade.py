#!/usr/bin/env python3
"""Render a canonical wrapped dataset into a self-contained, capability-aware deck.

All markup lives in templates/arcade/ (Jinja2). All narrative constants that are
not user data live in config/*.json. This script only:
  1. turns the dataset into per-slide view models,
  2. picks the cards whose data preconditions are met,
  3. renders the template and inlines CSS + runtime JS + JSON into one HTML file.

Usage:
  python3 render_arcade.py --data data/wrapped.json --out arcade-wrapped.html
"""

import argparse
import base64
import datetime as dt
import html
import json
import math
import os
import re
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape
from markupsafe import Markup

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "arcade_assets"
TEMPLATES = ROOT / "templates" / "arcade"
CONFIG_DIR = ROOT / "config"

ARCADE_CFG = json.loads((CONFIG_DIR / "arcade.json").read_text())
TM_CFG = json.loads((CONFIG_DIR / "timemachine.json").read_text())
CHAT_CFG = json.loads((CONFIG_DIR / "chat_copy.json").read_text())
COUNTRIES_CFG = json.loads((CONFIG_DIR / "countries.json").read_text())
ICONS = json.loads((ASSETS / "icons.json").read_text())

SMON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
FMON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
NUMWORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"]


def env():
    return Environment(loader=FileSystemLoader(str(TEMPLATES)), autoescape=select_autoescape(["html", "xml"]), trim_blocks=True, lstrip_blocks=True)


# --------------------------------------------------------------------------- format helpers
def esc(s):
    return html.escape(str(s if s is not None else ""), quote=True)


def fmt_int(n):
    return f"{int(round(float(n or 0))):,}"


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
    return str(int(round(n)))


def fmt_pct(v):
    r = round(float(v or 0), 1)
    return f"{int(round(r))}%" if abs(r - round(r)) < 0.05 else f"{r:.1f}%"


def fmt_usd(v, compact=False):
    v = float(v or 0)
    if compact:
        if v >= 1e12:
            return f"${v / 1e12:.2f}T"
        if v >= 1e9:
            return f"${v / 1e9:.2f}B"
        if v >= 1e6:
            return f"${v / 1e6:.2f}M"
        if v >= 1e5:
            return f"${v / 1e3:.0f}K"
    if v >= 100 or abs(v - round(v)) < 0.005:
        return f"${v:,.0f}"
    return f"${v:,.2f}"


def list_names(arr):
    arr = list(arr)
    if not arr:
        return ""
    if len(arr) == 1:
        return arr[0]
    if len(arr) == 2:
        return arr[0] + " and " + arr[1]
    return ", ".join(arr[:-1]) + " and " + arr[-1]


def strip_html(s):
    s = re.sub(r"</?(b|em|span|strong|br)[^>]*>", "", str(s or ""))
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def long_date(ds):
    y, m, d = [int(x) for x in ds.split("-")]
    return f"{FMON[m - 1]} {d}, {y}"


def short_date(ds):
    y, m, d = [int(x) for x in ds.split("-")]
    return f"{SMON[m - 1]} {d}"


def month_short(mk):
    return SMON[int(mk[5:7]) - 1]


def plural(n, one, many=None):
    return one if abs(n) == 1 else (many or one + "s")


def plural_noun(n, noun, default="sessions"):
    """Pluralize a ledger noun ('threads', 'tasks', 'sessions') for a count."""
    base = str(noun or default)
    if abs(float(n or 0)) == 1:
        if base.endswith("ies"):
            return base[:-3] + "y"
        if base.endswith("s") and not base.endswith("ss"):
            return base[:-1]
    return base


def sessions_label(n, noun="sessions"):
    return f"{fmt_int(n)} {plural_noun(n, noun)}"


def js_json(obj):
    return (json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
            .replace("</", "<\\/")
            .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"))


def tool_order(d):
    bt = d["totals"]["by_tool"]
    return sorted(bt.keys(), key=lambda t: -bt[t]["tokens"])


def tool_fmt_parts(n):
    n = float(n or 0)
    if n >= 1e12:
        return 1e12, 2, "T"
    if n >= 1e9:
        return 1e9, 2, "B"
    if n >= 1e6:
        return 1e6, 1, "M"
    if n >= 1e3:
        return 1e3, 1, "K"
    return 1, 0, ""


def display_name(d):
    """First name from player.name (trimmed, printable, single token) for the cover / reel / picture."""
    raw = str(((d.get("player") or {}).get("name") or "")).strip()
    if not raw:
        return ""
    raw = re.sub(r"[\x00-\x1f\x7f]+", " ", raw)
    raw = re.sub(r"\s+", " ", raw).strip(" \t")
    first = raw.split(" ")[0].strip(".,;:!?\"'()[]{}")
    if not first:
        return ""
    first = first[:16]
    return first[:1].upper() + first[1:]


THEME_BY_TEMPLATE = {
    "cover": "lime", "odometer": "lime", "timemachine": "lime",
    "firstprompt": "lilac", "lifeline": "lilac", "hours": "lilac", "relay": "lilac", "topprojects": "lilac",
    "receipts": "coral", "chat": "coral", "iceberg": "coral", "price": "coral",
    "corp": "lime", "persona": "lime", "ending": "lime", "share": "lime",
}
FIELD_BY_TEMPLATE = {
    "odometer": "rings", "timemachine": "fan", "firstprompt": "arcs", "lifeline": "rings",
    "hours": "portal", "relay": "blobs", "topprojects": "fan", "receipts": "arcs", "chat": "blobs",
    "iceberg": "rings", "price": "fan", "corp": "blobs", "persona": "portal",
}


def slide(sid, title, template, view, cover=False):
    return {
        "id": sid, "title": title, "template": f"slides/{template}.html", "view": view, "cover": cover,
        "theme": THEME_BY_TEMPLATE.get(template, "lime"), "field": FIELD_BY_TEMPLATE.get(template, ""),
    }


# --------------------------------------------------------------------------- card view builders
def build_cover(d, X):
    t = d["totals"]
    labels = [t["by_tool"][tid]["label"] for tid in tool_order(d)]
    return slide("slide-cover", "Cover", "cover", {
        "name": display_name(d),
        "tokens_label": fmt_tok(t["tokens"]),
        "tool_phrase": "with" if len(labels) == 1 else "across",
        "tools_text": list_names(labels),
        "active_months": t["active_months"],
        "months_label": f"active {plural(t['active_months'], 'month')}",
        "active_days": fmt_int(t["active_days"]),
        "days_label": f"active {plural(t['active_days'], 'day')}",
        "sessions": fmt_int(t["sessions"]),
        "sessions_label": plural(t["sessions"], "session"),
    }, cover=True)


def build_odometer(d, X):
    t = d["totals"]
    ids = tool_order(d)
    labels = [t["by_tool"][tid]["label"] for tid in ids]
    rows = []
    for tid in ids:
        tool = t["by_tool"][tid]
        div, dec, unit = tool_fmt_parts(tool["tokens"])
        rows.append({
            "grow": max(1, tool["tokens"]), "color": tool["color"], "label": tool["label"],
            "meta": (sessions_label(tool["sessions"], tool.get("noun", "sessions")) if tool.get("sessions") else ""),
            "tokens": tool["tokens"], "dec": dec, "div": f"{div:g}", "unit": unit,
            "val": f"{tool['tokens'] / div:.{dec}f}{unit}", "pct": fmt_pct(tool["share_pct"]),
        })
    return slide("slide-odometer", "Total tokens", "odometer", {
        "aria_label": f"Token counter. {fmt_int(t['tokens'])} tokens across {list_names(labels)}. Activate to count up from zero.",
        "tokens_int": fmt_int(t["tokens"]), "tools_text": list_names(labels),
        "sessions_int": fmt_int(t["sessions"]), "session_word": plural(t["sessions"], "session"), "rows": rows,
    })


def build_timemachine(d, X):
    total = float(d["totals"]["tokens"])
    factor = TM_CFG["tokens_per_word_factor"]
    words = total * factor
    ctx = {
        "total": fmt_tok(total),
        "words": (f"{words / 1e9:.1f}B" if words >= 1e9 else (f"{words / 1e6:.1f}M" if words >= 1e6 else fmt_int(words))),
        "cost20": fmt_usd(total / 1e6 * TM_CFG["gpt3_price_per_m"]),
        "cost20_short": fmt_usd(total / 1e6 * TM_CFG["gpt3_price_per_m"], compact=True),
        "cost23": fmt_usd(total / 1e6 * TM_CFG["gpt4_price_per_m"]),
        "cost23_short": fmt_usd(total / 1e6 * TM_CFG["gpt4_price_per_m"], compact=True),
        "daily23": fmt_usd(total / 1e6 * TM_CFG["gpt4_price_per_m"] / 365.0),
    }
    C = TM_CFG["comparisons"]
    w_ratio = words / TM_CFG["word2vec_words"]
    ctx["w_cmp"] = (C["w_cmp_ge"] if w_ratio >= 1 else C["w_cmp_lt"]).format(w_ratio=w_ratio, w_pct=w_ratio * 100)
    go_ratio = total / TM_CFG["alphago_positions_tokens"]
    if go_ratio >= 1000:
        ctx["go_big"] = f"{int(round(go_ratio / 500.0) * 500):,}×"
    elif go_ratio >= 100:
        ctx["go_big"] = f"{int(round(go_ratio / 10.0) * 10):,}×"
    else:
        ctx["go_big"] = f"{go_ratio:.1f}×"
    g3 = total / TM_CFG["gpt3_training_tokens"]
    if g3 >= 1.05:
        ctx["g3_cmp"] = C["g3_cmp_ge"].format(g3_ratio=g3)
    elif g3 >= 0.5:
        ctx["g3_cmp"] = C["g3_cmp_half"]
    elif g3 >= 0.01:
        ctx["g3_cmp"] = C["g3_cmp_pct"].format(g3_pct=g3 * 100)
    else:
        ctx["g3_cmp"] = C["g3_cmp_tiny"].format(g3_pct=g3 * 100)
    facts, tabs = {}, []
    default_fact = None
    for f in TM_CFG["facts"]:
        item = {"year": f["year"], "era": f["era"], "big": f["big"].format(**ctx), "body": f["body"].format(**ctx), "src": f["src"]}
        facts[f["year"]] = item
        is_default = f["year"] == TM_CFG["default_year"]
        tabs.append({"year": f["year"], "default": is_default})
        if is_default:
            default_fact = item
    if default_fact is None:
        default_fact = facts[TM_CFG["facts"][0]["year"]]
    X["tm"] = {"facts": facts}
    return slide("slide-timemachine", "A very fun fact", "timemachine", {
        "total": ctx["total"], "tabs": tabs, "default_fact": default_fact,
    })


def build_firstprompt(d, X):
    fa = d.get("first_activity") or {}
    if not fa.get("date") or not fa.get("tool"):
        return None
    tl = d["totals"]["by_tool"].get(fa["tool"], {})
    cmd = tl.get("command") or (tl.get("label") or "agent").lower().replace(" ", "-")
    date_label = long_date(fa["date"])
    X["first"] = {"text": f" first session · {date_label}", "dateLabel": date_label, "command": cmd}
    return slide("slide-firstprompt", "First session", "firstprompt", {
        "eyebrow": f"{date_label} / your first session", "command": cmd, "total_label": fmt_tok(d["totals"]["tokens"]),
    })


def build_lifeline(d, X):
    days = d["days"]
    if not days:
        return None
    dates = sorted(days.keys())
    fd, ld = dt.date.fromisoformat(dates[0]), dt.date.fromisoformat(dates[-1])
    span_days = (ld - fd).days + 1
    first_mon = fd - dt.timedelta(days=fd.weekday())
    weeks = 0
    while first_mon + dt.timedelta(days=7 * weeks) <= ld:
        weeks += 1
    st = d["leaderboards"].get("longest_streak") or {}
    X["yip"] = {"first": dates[0], "last": dates[-1], "streakStart": st.get("start"), "streakEnd": st.get("end"), "streakDays": st.get("days") or 0}
    active_days = len(dates)
    return slide("slide-lifeline", "Days active", "lifeline", {
        "active_days": active_days, "day_word": plural(active_days, "day"), "span_days": span_days, "weeks": weeks,
        "first": short_date(dates[0]), "last": short_date(dates[-1]), "total_label": fmt_tok(d["totals"]["tokens"]),
    })


def build_hours(d, X):
    span = d.get("session_span")
    if not span or not span.get("hours_union"):
        return None
    H = float(span["hours_union"])
    Q = ARCADE_CFG["quiz"]
    step = Q["steps"][-1][1]
    for lo, st in Q["steps"]:
        if H >= lo:
            step = st
            break
    threshold = max(step, int(math.floor((H * Q["factor"]) / step) * step))
    if threshold >= H:
        threshold = max(step, int(H) - step)
    quest = f"{fmt_int(threshold)} {plural(threshold, 'hour')}"
    du = span.get("days_union", round(H / 24.0, 1))
    days_label = f"{float(du):g} {plural(float(du), 'day')} with a session open"
    dr = d["totals"].get("date_range") or [None, None]
    if span.get("first_activity") and span.get("last_activity"):
        a, b = span["first_activity"][:10], span["last_activity"][:10]
    else:
        a, b = dr[0], dr[1]
    rng = f"{short_date(a)} to {short_date(b)}" if a and b else "Across the year"
    note = f"{rng}. Counted from the first to the last activity in each session, pauses included."
    covered = span.get("covered_tools") or []
    missing = [d["totals"]["by_tool"][t]["label"] for t in d["meta"]["tools"] if t not in covered]
    if missing:
        note += f" {list_names(missing)} {'does not' if len(missing) == 1 else 'do not'} record session durations, so {'it is' if len(missing) == 1 else 'they are'} not counted."
    return slide("slide-hours", "Hours", "hours", {
        "quest": quest, "hours_label": fmt_int(H), "days_label": days_label, "note": note,
    })


def build_relay(d, X):
    lb = d["leaderboards"]
    top_models = lb.get("top_models") or []
    active = [m for m in d["months"] if m["active"] and m["tokens"] > 0]
    if not top_models or not active:
        return None
    X["year"] = d["meta"]["year"]
    top5 = top_models[:5]
    colors = ["#d8ff3e", "#5fe3ff", "#9d8cff", "#ff5fb2", "#ff8a5c"]
    cmap = {m["name"]: colors[i] for i, m in enumerate(top5)}
    top = top_models[0]
    runner = top_models[1] if len(top_models) > 1 else None
    max_tok = max(m["tokens"] for m in active)
    leaders = []
    for m in active:
        ms = m.get("models") or []
        leaders.append((ms[0]["name"] if ms else "unknown", m))
    best = (0, 0, 0, None)
    i = 0
    while i < len(leaders):
        j = i
        while j + 1 < len(leaders) and leaders[j + 1][0] == leaders[i][0] and leaders[i][0] != "unknown":
            j += 1
        if leaders[i][0] != "unknown" and (j - i + 1) > best[0]:
            best = (j - i + 1, i, j, leaders[i][0])
        i = j + 1
    peak_idx = max(range(len(active)), key=lambda k: active[k]["tokens"])
    towers, labels, legend = [], [], []
    for k, m in enumerate(active):
        ms = m.get("models") or []
        leader = ms[0] if ms else {"name": "unknown", "tokens": m["tokens"], "share_pct": 100.0}
        second = ms[1] if len(ms) > 1 else None
        tok = m["tokens"]
        segs, rest = [], 100.0
        for mm in ms:
            if mm["name"] in cmap:
                share = min(rest, float(mm.get("share_pct") or 0))
                if share > 0.05:
                    segs.append((share, cmap[mm["name"]])); rest -= share
        if not ms:
            segs.append((100.0, "#343a52"))
        elif rest > 0.4:
            segs.append((rest, "#343a52"))
        if not segs:
            segs.append((100.0, "#343a52"))
        segs.sort(key=lambda x: x[0])
        total_s = sum(x[0] for x in segs) or 1.0
        lc = cmap.get(leader["name"], "#8a8da0" if leader["name"] != "unknown" else "#343a52")
        lead_tok = f"{leader['tokens'] / 1e9:.2f}" if leader["tokens"] >= 1e9 else f"{leader['tokens'] / 1e9:.3f}"
        mo_tok = f"{tok / 1e9:.2f}" if tok >= 1e9 else f"{tok / 1e9:.3f}"
        mon = month_short(m["month"]).upper()
        towers.append({
            "i": k, "h": f"{max(0.032, tok / max_tok):.4f}", "month": mon, "tokens": mo_tok, "model": leader["name"],
            "pct": fmt_pct(leader["share_pct"]).rstrip("%"), "color": lc, "leadtok": lead_tok,
            "runner": second["name"] if second else "unknown", "runnerpct": second["share_pct"] if second else 0,
            "aria": f"{mon} {d['meta']['year']}: {mo_tok}B tokens. {leader['name']} led with {fmt_pct(leader['share_pct'])}, {lead_tok}B tokens.",
            "default": k == peak_idx, "segs": [{"flex": f"{s / total_s:.4f}", "color": c} for s, c in segs],
        })
        labels.append({"i": k, "mon": mon})
    for mm in top5:
        legend.append({"color": cmap[mm["name"]], "name": mm["name"]})
    has_other = any((not m.get("models")) or sum(x.get("share_pct", 0) for x in m.get("models", []) if x["name"] in cmap) < 99.5 for m in active)
    if has_other:
        legend.append({"color": "#343a52", "name": "other"})
    n = len(active)
    reign = {"show": best[0] > 0, "grid": f"{best[1] + 1} / span {best[2] - best[1] + 1}", "tag": f"{best[3]}’s reign"} if best[0] > 0 else {"show": False}
    name_cls = "tm-name grad" + (" xlong" if len(top["name"]) > 17 else (" long" if len(top["name"]) > 11 else ""))
    share_html = (f"<b>{fmt_tok(top['tokens'])} tokens</b> · #2 {esc(runner['name'])} was at {fmt_pct(runner['share_pct'])}" if runner
                  else f"<b>{fmt_tok(top['tokens'])} tokens</b> · a clean sweep — no runner-up")
    peak_m = active[peak_idx]
    peak_ms = peak_m.get("models") or []
    pk_leader = peak_ms[0] if peak_ms else {"name": "unknown", "tokens": peak_m["tokens"], "share_pct": 100.0}
    pk_runner = peak_ms[1] if len(peak_ms) > 1 else None
    pk_color = cmap.get(pk_leader["name"], "#8a8da0")
    pk_sub = (f"<b>{fmt_tok(pk_leader['tokens'])} tokens</b> · runner-up {esc(pk_runner['name'])}, {fmt_pct(pk_runner['share_pct'])}" if pk_runner
              else f"<b>{fmt_tok(pk_leader['tokens'])} tokens</b> · a clean sweep, no runner-up")
    return slide("slide-relay", "Top model", "relay", {
        "top": {"name": top["name"], "name_cls": name_cls, "pct": fmt_pct(top["share_pct"])}, "share_html": Markup(share_html),
        "n": n, "reign": reign, "towers": towers, "labels": labels, "legend": legend,
        "peak": {"when": f"{month_short(peak_m['month']).upper()} {d['meta']['year']} · {peak_m['tokens'] / 1e9:.2f}B tokens", "idx_label": f"{peak_idx + 1:02d} / {n:02d}",
                 "model": pk_leader["name"], "color": pk_color, "pct": fmt_pct(pk_leader["share_pct"]), "sub_html": Markup(pk_sub)},
    })


def build_topprojects(d, X):
    projects = (d["leaderboards"].get("top_projects") or [])[:5]
    if not projects:
        return None
    n3 = min(3, len(projects))
    share3 = min(100.0, round(sum(p["share_pct"] for p in projects[:3]), 1))
    head = (f"One project took <em>{fmt_pct(share3)}</em> of your year." if len(projects) == 1
            else f"{NUMWORDS[n3]} {plural(n3, 'project')} took <em>{fmt_pct(share3)}</em> of your year.")
    rows = []
    for i, p in enumerate(projects):
        frac = max(0.01, min(1.0, p["tokens"] / d["totals"]["tokens"] if d["totals"]["tokens"] else 0))
        rows.append({"i": i, "top": i == 0, "s": f"{frac:.4f}", "rank": f"{i + 1:02d}", "name": p["name"], "val": fmt_tok(p["tokens"]), "pct": fmt_pct(p["share_pct"])})
    return slide("slide-topprojects", "Top projects", "topprojects", {"head_html": Markup(head), "rows": rows})


def hex_rgba(color, alpha):
    h = str(color or "").lstrip("#")
    if len(h) != 6:
        return color
    try:
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    except ValueError:
        return color
    return f"rgba({r},{g},{b},{alpha:g})"


def build_receipts(d, X):
    t, lb = d["totals"], d["leaderboards"]
    tiles = [(fmt_int(t["sessions"]), plural(t["sessions"], "session")), (str(t["active_months"]), f"active {plural(t['active_months'], 'month')}")]
    bd = lb.get("busiest_day")
    if bd:
        tiles.append((fmt_tok(bd["tokens"]), f"tokens on {short_date(bd['date'])}"))
    bs = lb.get("biggest_session")
    if bs:
        tiles.append((fmt_tok(bs["tokens"]), "tokens in one session"))
    if t.get("logged_cost_usd") is not None:
        tiles.append((fmt_usd(t["logged_cost_usd"]), "logged cost, all year"))
    active_m = [m for m in d["months"] if m["active"]]
    if active_m:
        lm = active_m[-1]
        tiles.append((fmt_tok(lm["tokens"]), f"tokens in {month_short(lm['month'])}"))
    extras = []
    if t.get("active_days"):
        extras.append((fmt_int(t["active_days"]), "active days"))
    pm = lb.get("peak_month")
    if pm:
        extras.append((fmt_tok(pm["tokens"]), f"tokens in {month_short(pm['month'])}"))
    tm = (lb.get("top_models") or [None])[0]
    if tm:
        extras.append((fmt_pct(tm["share_pct"]), f"of everything was {tm['name']}"))
    for e in extras:
        if len(tiles) >= 6:
            break
        if e[1] not in [x[1] for x in tiles]:
            tiles.append(e)
    tiles = tiles[:6]
    if len(tiles) % 2 == 1 and len(tiles) < 6:
        for e in extras:
            if e[1] not in [x[1] for x in tiles]:
                tiles.append(e); break
    palette = ["#ff9788", "#5fe3ff", "#d8ff3e", "#9d8cff", "#ff5fb2", "#ffd24f"]

    def tile_note(label):
        if label.startswith("session"):
            return "token-bearing runs"
        if label.startswith("active month"):
            return "months with usage"
        if label.startswith("tokens on "):
            return "your busiest day"
        if label == "tokens in one session":
            return "your biggest session"
        if label.startswith("logged cost"):
            return "only what your tools logged"
        if label.startswith("tokens in "):
            return "latest active month"
        if label == "active days":
            return "days with usage"
        if label.startswith("of everything was "):
            return "share of all tokens"
        return "token total"

    rows = []
    for i, (value, label) in enumerate(tiles):
        color = palette[i % len(palette)]
        rows.append({"value": value, "label": label, "note": tile_note(label), "color": color,
                     "line": hex_rgba(color, 0.34), "glow": hex_rgba(color, 0.085)})
    return slide("slide-receipts", "The receipts", "receipts", {"tiles": rows})


def build_chat(d, X):
    t = d["totals"]
    all_ids = tool_order(d)
    if len(all_ids) < 2:
        return None
    bt = t["by_tool"]
    avatars = ICONS["AVATARS"]
    total_n = len(all_ids)
    omitted = total_n - len(all_ids[:4])
    active_m = [m for m in d["months"] if m["active"]]
    first_m, last_m = (active_m[0]["month"], active_m[-1]["month"]) if active_m else (None, None)
    mem_cfg, msg_cfg, note_cfg, hint_cfg = CHAT_CFG["members"], CHAT_CFG["messages"], CHAT_CFG["notes"], CHAT_CFG["hints"]
    members = []
    for tid in all_ids[:4]:
        tl = bt[tid]
        ms = tl.get("months") or []
        fm, lm = (ms[0], ms[-1]) if ms else (first_m, last_m)
        if fm == first_m and lm == last_m:
            stat = mem_cfg["all_year"]
        elif fm == first_m:
            stat = mem_cfg["left"].format(month=month_short(lm))
        elif lm == last_m:
            stat = mem_cfg["joined"].format(month=month_short(fm))
        elif fm == lm:
            stat = mem_cfg["only"].format(month=month_short(fm))
        else:
            stat = mem_cfg["range"].format(first=month_short(fm), last=month_short(lm))
        members.append({"id": tid, "label": tl["label"], "tokens": tl["tokens"], "color": tl["color"],
                        "avatar_html": Markup(avatars.get(tl.get("avatar"), avatars["spark"])),
                        "stat": stat, "first": fm, "last": lm})
    oldest = min(members, key=lambda m: (m["first"] or "9999", -m["tokens"]))
    runner = max(members, key=lambda m: m["tokens"])
    joiners = [m for m in members if m["first"] and first_m and m["first"] > first_m and m["id"] != oldest["id"]]
    joiner = max(joiners, key=lambda m: (m["first"] or "", m["tokens"])) if joiners else None
    entries = []

    def bubble(side, m, when, text):
        entries.append({"kind": "row", "side": side, "m": m, "when": when, "text": text})

    if joiner:
        bubble("left", joiner, month_short(joiner["first"]), msg_cfg["joiner_open"])
        if runner["id"] != joiner["id"]:
            bubble("right", runner, None, msg_cfg["runner_tokens"].format(tokens=fmt_tok(runner["tokens"])))
        bubble("left", joiner, month_short(joiner["last"]), msg_cfg["joiner_follow"].format(tokens=fmt_tok(joiner["tokens"])))
    else:
        other = max([m for m in members if m["id"] != runner["id"]], key=lambda m: m["tokens"])
        bubble("left", other, None, msg_cfg["opener_other"].format(tokens=fmt_tok(other["tokens"])))
        bubble("right", runner, None, msg_cfg["opener_runner"].format(tokens=fmt_tok(runner["tokens"])))
        bubble("left", other, None, msg_cfg["opener_return"])
    if omitted > 0:
        entries.append({"kind": "sys", "text": msg_cfg["omitted"].format(count=omitted, noun=plural(omitted, "tool"))})
    entries.append({"kind": "typing", "m": runner, "text": msg_cfg["typing"].format(label=runner["label"])})
    cost = t.get("cost") or {}
    cost_tools, non_tools = cost.get("tools") or [], cost.get("non_logging_tools") or []
    cost_labels = [bt[x]["label"] for x in cost_tools if x in bt]
    non_labels = [bt[x]["label"] for x in non_tools if x in bt]
    if cost_tools and non_tools:
        if len(cost_labels) == 1:
            verb = "doesn’t" if len(non_labels) == 1 else "don’t"
            note_html = note_cfg["mixed_one_logger"].format(cost=esc(cost_labels[0]), total=fmt_usd(cost.get("total_usd")), non=esc(list_names(non_labels)), verb=verb)
        else:
            verb = "doesn’t" if len(non_labels) == 1 else "don’t"
            note_html = note_cfg["mixed_many_loggers"].format(cost=esc(list_names(cost_labels)), total=fmt_usd(cost.get("total_usd")), non=esc(list_names(non_labels)), verb=verb)
        hint = hint_cfg["mixed_one"] if (len(cost_labels) == 1 and len(non_labels) == 1) else hint_cfg["mixed_many"]
    elif cost_tools:
        note_html = note_cfg["all_log"].format(total=fmt_usd(cost.get("total_usd")), n=len(cost_tools))
        hint = hint_cfg["all_log"]
    else:
        note_html = note_cfg["none_log"]
        hint = hint_cfg["none_log"]
    entries.append({"kind": "note", "html": Markup(note_html)})
    # decorate entries with running animation class
    for i, e in enumerate(entries):
        e["rc"] = f"r{min(i + 1, 10)}"
        if e["kind"] == "row":
            e["label"], e["color"], e["avatar_html"] = e["m"]["label"], e["m"]["color"], e["m"]["avatar_html"]
        elif e["kind"] == "typing":
            e["color"] = e["m"]["color"]
    view_members = [{"label": m["label"], "tokens_label": fmt_tok(m["tokens"]), "color": m["color"], "avatar_html": m["avatar_html"], "stat": m["stat"]} for m in members]
    return slide("slide-chat", "Group chat", "chat", {
        "aria_label": f"A group chat between {list_names([m['label'] for m in members])}",
        "total_members": total_n, "members": view_members, "entries": entries,
        "hint": hint.format(n=total_n),
    })


def build_iceberg(d, X):
    t = d["totals"]
    bk = t.get("breakdown_known_tools")
    if not bk or not bk.get("total"):
        return None
    bt = t["by_tool"]
    cache_pct, fresh_pct = bk["cache_read_share_pct"], bk["fresh_share_pct"]
    known, unknown = bk.get("reporting_tools") or [], bk.get("non_reporting_tools") or []
    parts = []
    for tid in known[:2]:
        tl = bt[tid]
        share = (tl["breakdown"]["cache_read"] / tl["tokens"] * 100) if tl["tokens"] else 0
        parts.append(f"<b>{esc(tl['label'])} {fmt_pct(share)}</b> ({fmt_tok(tl['tokens'])})")
    if len(known) > 2:
        parts.append(f"+{len(known) - 2} more")
    scope = "Cache reads, where reported: " + " · ".join(parts) + f" — <b>{fmt_pct(cache_pct)}</b> of the {fmt_tok(bk['total'])} typed tokens ({fmt_pct(bk['share_of_year_pct'])} of your year)."
    if unknown:
        names = [bt[x]["label"] for x in unknown]
        scope += f" {esc(list_names(names))} {'reports' if len(names) == 1 else 'report'} one total, no split."
    aria = f"Pixel-art iceberg: a small lime-lit tip above the waterline is {fmt_pct(fresh_pct)} fresh input, output and reasoning; the huge submerged mass is {fmt_pct(cache_pct)} cache reads, your own context read back to the model."
    return slide("slide-iceberg", "The iceberg", "iceberg", {"fresh_pct": fmt_pct(fresh_pct), "cache_pct": fmt_pct(cache_pct), "scope_html": Markup(scope), "aria_label": aria, "name": display_name(d)})


def local_currency(value_usd, pricing):
    code, rate = pricing.get("currency_code"), pricing.get("currency_rate")
    sym = pricing.get("currency_symbol") or code
    if not code or not rate or float(rate) <= 0 or code == "USD":
        return None, None  # USD is already the headline currency; never repeat it as a "local" line
    v = value_usd * float(rate)
    dec = pricing.get("currency_decimals")
    if dec is None:
        dec = 0 if code in set(COUNTRIES_CFG.get("zero_decimal") or []) else 2
    dec = int(dec)
    if code == "INR":
        if v >= 1e7:
            txt = f"{sym}{v / 1e7:.2f} crore"
        elif v >= 1e5:
            txt = f"{sym}{v / 1e5:.2f} lakh"
        else:
            txt = f"{sym}{v:,.{dec}f}"
        rate_txt = f"at {sym}{float(rate):g} a dollar · approx. · flat reference, not a bill"
    else:
        txt = f"{sym}{v:,.{dec}f}" if sym and len(sym) <= 2 else f"{code} {v:,.{dec}f}"
        rate_txt = f"at {float(rate):g} {code} per USD · approx. · flat reference, not a bill"
    return txt, rate_txt


def basket_items(value):
    """Price-tag / flex basket: floor(value / unit) for the largest items this value can buy."""
    items = []
    for b in ARCADE_CFG["basket"]:
        cnt = int(math.floor(value / float(b["unit_usd"])))
        if cnt < 1:
            continue
        if b.get("special") == "months_of_rent":
            label = f"{fmt_int(cnt)} {plural(cnt, 'month')} of rent"
        elif b.get("special") == "cups_of_coffee":
            label = f"{fmt_int(cnt)} {plural(cnt, 'cup')} of coffee"
        else:
            label = b["label"].format(n=fmt_int(cnt), noun=plural(cnt, b["one"]))
        items.append({"icon": b["icon"], "label": label, "how": b["how"], "color": b["color"]})
    if not items:
        fb = ARCADE_CFG["basket_fallback"]
        items.append({"icon": fb["icon"], "label": fb["label"], "how": fb["how"], "color": fb["color"]})
    return items


def build_price(d, X):
    t = d["totals"]
    pricing = t.get("pricing") or {}
    price = float(pricing.get("price_per_million_usd") or ARCADE_CFG["default_price_per_million_usd"])
    value = t["tokens"] / 1e6 * price
    usd = fmt_usd(value)
    local_txt, rate_text = local_currency(value, pricing)
    items = basket_items(value)
    X["icons"] = ICONS["ICONS"]
    X["price"] = {"value": value, "items": items}
    cost = t.get("cost") or {}
    cost_tools, non_tools = cost.get("tools") or [], cost.get("non_logging_tools") or []
    bt = t["by_tool"]
    foot = f"Estimate, not an invoice: {fmt_tok(t['tokens'])} tokens × ${price:g} per million (flat reference rate; all tokens priced as input, cache discounts, output rates and per-model prices ignored)."
    if local_txt:
        foot += f" {esc(local_txt)} at {float(pricing.get('currency_rate')):g} per USD (approx.)."
    if cost_tools and non_tools:
        cl = [bt[x]["label"] for x in cost_tools if x in bt]
        nl = [bt[x]["label"] for x in non_tools if x in bt]
        foot += f" What you actually logged: {fmt_usd(cost.get('total_usd'))} at {esc(list_names(cl))} — {esc(list_names(nl))} {'doesn’t' if len(nl) == 1 else 'don’t'} record cost."
    elif cost_tools:
        foot += f" What you actually logged: {fmt_usd(cost.get('total_usd'))} across {len(cost_tools)} {plural(len(cost_tools), 'tool')}."
    else:
        foot += " None of these tools records dollar cost locally — this is a flat-rate estimate, not an invoice."
    local = {"text": local_txt, "long": len(local_txt) > 12, "rate_text": rate_text} if local_txt else None
    first = items[0]
    return slide("slide-price", "Price tag", "price", {
        "eyebrow": f"A ${price:g}/M estimate, not a bill", "k": f"Flat ${price:g}/M reference",
        "math_label": f"{fmt_tok(t['tokens'])} tokens × ${price:g}/M", "usd": usd, "usd_long": len(usd) > 9,
        "local": local, "basket": items, "first": first,
        "first_aria": f"What that money could have bought: {first['label']}, {first['how']}. Tap for the next idea.",
        "foot_html": Markup(foot), "hint": "Tap the panel for the next idea" if len(items) > 1 else "What that could’ve bought",
    })


def build_corp(d, X):
    sub = d.get("subagents")
    if not sub or not sub.get("threads"):
        return None
    tid = sub["tool"]
    tl = d["totals"]["by_tool"][tid]
    label, noun = tl["label"], tl.get("noun", "threads")
    daily = sub.get("daily") or {}
    fd, ld = dt.date.fromisoformat(sub["first_date"]), dt.date.fromisoformat(sub["last_date"])
    ndays = (ld - fd).days + 1
    start_row = (fd.weekday() + 1) % 7
    cols = (start_row + ndays + 6) // 7
    peak_date = sub["peak_day"]["date"]
    cells = []
    for off in range(ndays):
        day = fd + dt.timedelta(days=off)
        ds = day.isoformat()
        info = daily.get(ds) or {"count": 0, "tokens": 0}
        n = info["count"]
        tok_b = info["tokens"] / 1e9
        lv = 0 if n <= 0 else (1 if n < 3 else (2 if n < 6 else (3 if n < 11 else (4 if n < 45 else 5))))
        row, col = (start_row + off) % 7, (start_row + off) // 7
        lab = long_date(ds)
        aria = (f"{lab}: {n} subagent {plural(n, 'thread')} started, {tok_b:.2f}B tokens" if n > 0 else f"{lab}: no subagents started")
        cells.append({"lv": lv, "peak": ds == peak_date, "row": row, "col": col, "ds": ds, "label": lab,
                      "count": n, "tok_b": f"{tok_b:.2f}", "aria": aria})
    month_labels = []
    cur = dt.date(fd.year, fd.month, 1)
    while cur <= ld:
        nxt = dt.date(cur.year + (cur.month == 12), (cur.month % 12) + 1, 1)
        a, b = max(fd, cur), min(ld + dt.timedelta(days=1), nxt)
        if a < b:
            off_a, off_b = (a - fd).days, (b - fd).days
            c0, c1 = (start_row + off_a) // 7, (start_row + off_b - 1) // 7
            span = max(2, c1 - c0 + 1)
            if c0 + span > cols:
                span = max(1, cols - c0)
            if cur >= fd and c0 + span <= cols + 1:
                month_labels.append({"grid": f"{c0 + 1} / span {span}", "label": SMON[cur.month - 1].upper()})
        cur = nxt
    peak_month = sub["peak_month"]
    sub_pct = (sub["tokens"] / tl["tokens"] * 100) if tl["tokens"] else 0
    total_b, sub_b, direct_b = tl["tokens"] / 1e9, sub["tokens"] / 1e9, sub["direct_tokens"] / 1e9
    pd = sub["peak_day"]
    pd_tok, pd_n = pd["tokens"] / 1e9, pd["count"]
    read_val = (f"<b>{pd_n}</b> subagent {plural(pd_n, 'thread')} started · <b>{pd_tok:.2f}B</b> tokens" if pd_n > 0 else "no subagents started")
    cap_html = f"<b>{esc(label)} tokens</b> this year, including <b>{fmt_tok(sub['tokens'])} ({fmt_pct(sub_pct)})</b> from {fmt_int(sub['threads'])} {plural(sub['threads'], 'subagent')}."
    subagent_tools = sum(1 for x in d["totals"]["by_tool"].values() if x.get("subagents"))
    role = "is the tool here that reports subagents" if subagent_tools == 1 else "has the biggest subagent ledger here"
    foot_html = f"<b>{esc(label)}</b> {role} · {fmt_int(sub['threads'])} of {sessions_label(tl['sessions'], noun)} · tokens = each thread’s lifetime total, counted by start day."
    return slide("slide-corp", "Subagent calendar", "corp", {
        "total_b": f"{total_b:.2f}", "sub_b": f"{sub_b:.2f}", "direct_b": f"{direct_b:.2f}",
        "threads_label": fmt_int(sub["threads"]), "direct_threads_label": fmt_int(sub["direct_threads"]),
        "sub_pct_raw": f"{sub_pct:.1f}", "label": label, "cols": cols,
        "range_label": f"{short_date(sub['first_date'])} → {short_date(sub['last_date'])}, {d['meta']['year']}",
        "month_labels": month_labels, "cells": cells,
        "cal_aria": f"Calendar heatmap of subagents started per day, {long_date(sub['first_date'])} to {long_date(sub['last_date'])}. Each square is a day; brighter means more subagents.",
        "active_days_label": fmt_int(sub.get("active_days", len(daily))), "peak_month_count_label": fmt_int(peak_month["count"]),
        "peak_month_name": month_short(peak_month["month"]), "peak_day_label": long_date(peak_date), "peak_day_val_html": Markup(read_val),
        "cap_html": Markup(cap_html), "sub_pct_css": f"{sub_pct:.2f}", "sub_tok_label": fmt_tok(sub["tokens"]),
        "direct_tok_label": fmt_tok(sub["direct_tokens"]), "noun": noun, "foot_html": Markup(foot_html),
    })


def build_persona(d, X):
    traits = (d.get("persona") or {}).get("traits") or []
    if len(traits) < 2:
        return None
    sprites = ICONS["SP"]
    X["sprites"] = sprites
    trs = []
    for tr in traits:
        scale = max(0.02, min(1, tr["score"] / 100))
        trs.append({"id": tr["id"], "short": tr["short"], "pct": tr["pct"], "color": tr["color"], "scale": f"{scale:.3f}",
                    "copy": Markup(tr["copy"]), "name": tr["name"], "label": tr["short"].upper(),
                    "sprite_html": Markup(sprites.get(tr["sprite"], sprites["crown"]))})
    first = trs[0]
    return slide("slide-persona", traits[0]["name"].rstrip("."), "persona", {"first": first, "traits": trs, "persona_word": plural(len(trs), "persona")})


def clean_x_handle(value):
    raw = re.sub(r"^@+", "", str(value or "").strip())
    return raw if re.fullmatch(r"[A-Za-z0-9_]{1,15}", raw) else ""


def make_board(d):
    board_api = leaderboard_api_base()
    if not board_api:
        return None
    t = d["totals"]; bt = t["by_tool"]; ids = tool_order(d)
    tms = d["leaderboards"].get("top_models") or []
    traits = (d.get("persona") or {}).get("traits") or []
    bt0 = bt[ids[0]] if ids else {}
    player = d.get("player") or {}
    return {
        "url": board_api.rstrip("/") + "/leaderboard",
        "name": str((player.get("name") or "")).strip()[:32],
        "x_handle": clean_x_handle(player.get("x_handle")),
        "tokens": int(t.get("tokens") or 0),
        "sessions": int(t.get("sessions") or 0),
        "active_days": int(t.get("active_days") or 0),
        "top_tool": bt0.get("label", "Unknown"),
        "top_model": (tms[0]["name"] if tms else "unknown"),
        "persona": (traits[0]["short"] if traits else "Mystery"),
    }


def build_ending(d, X):
    t, year = d["totals"], d["meta"]["year"]
    n_tools = len(tool_order(d))
    lb_base = (leaderboard_api_base() or "https://ai-agent-wrapped.pages.dev").rstrip("/")
    board = make_board(d)
    if board:
        X["board"] = {"api": leaderboard_api_base(), "payload": board, "url": board["url"]}
    return slide("slide-ending", "That’s a wrap", "ending", {
        "year": year,
        "name": display_name(d),
        "tokens_label": fmt_tok(t["tokens"]),
        "tools_label": f"{n_tools} agent" + ("" if n_tools == 1 else "s"),
        "lb_url": lb_base + "/leaderboard",
        "board": board,
    })


def persona_reel_data(tr, traits, year):
    joined = " · ".join([tr["short"]] + ([tr["evidence"]] if tr.get("evidence") else []))
    return {"kicker": f"YOUR {year} PERSONA", "sprite": tr.get("sprite", "crown"), "name": tr["name"], "pct": tr["pct"], "color": tr["color"],
            "caption": joined[:64], "plain": strip_html(tr["copy"]), "dotCount": len(traits), "dotActive": 0,
            "dotCaption": f"ONE OF YOUR {len(traits)} SIDES"}


def leaderboard_api_base():
    base = os.environ.get("WRAPPED_API_BASE", "").strip()
    if not base:
        try:
            cfg = json.loads((ROOT / "config" / "leaderboard.json").read_text(encoding="utf-8"))
            base = str(cfg.get("api_base") or "").strip()
        except Exception:
            base = ""
    return base.rstrip("/")


def build_share(d, X):
    t, lb, bt = d["totals"], d["leaderboards"], d["totals"]["by_tool"]
    ids, year = tool_order(d), d["meta"]["year"]
    dn = display_name(d)
    scenes = []
    st_vals = []
    if t.get("active_days"):
        st_vals.append((fmt_int(t["active_days"]), "ACTIVE DAYS", "#f2f1ea"))
    if (lb.get("model_count") or 0) > 0:
        st_vals.append((str(lb["model_count"]), "MODELS USED", "#5fe3ff"))
    st = lb.get("longest_streak") or {}
    if st.get("days", 0) >= 2:
        st_vals.append((str(st["days"]), "DAY STREAK", "#d8ff3e"))
    for tid in ids:
        if len(st_vals) >= 3:
            break
        tl = bt[tid]
        st_vals.append((fmt_tok(tl["tokens"]), tl["label"].upper() + " TOKENS", tl["color"]))
    val = t["tokens"]
    unit = "T" if val >= 1e12 else ("B" if val >= 1e9 else ("M" if val >= 1e6 else ("K" if val >= 1e3 else "")))
    div = 1e12 if unit == "T" else 1e9 if unit == "B" else 1e6 if unit == "M" else 1e3 if unit == "K" else 1
    dec = 2 if unit in ("T", "B", "K") else (1 if unit == "M" else 0)
    scenes.append({"kind": "intro", "label": "Intro", "chapter": "Intro", "data": {
        "name": dn,
        "target": round(val / div, 2), "dec": dec, "unit": unit, "big": fmt_tok(val),
        "sub": f"{sessions_label(t['sessions'])} · {t['active_months']} active {plural(t['active_months'], 'month')}",
        "stats": st_vals[:3]}})
    rows = []
    for tid in ids[:3]:
        tl = bt[tid]
        ddiv, dd, uu = tool_fmt_parts(tl["tokens"])
        rows.append({"name": tl["label"], "meta": sessions_label(tl["sessions"], tl.get("noun", "sessions")), "val": f"{tl['tokens'] / ddiv:.{dd}f}{uu}",
                     "pct": fmt_pct(tl["share_pct"]), "share": tl["share_pct"] / 100.0, "color": tl["color"]})
    n_all = len(ids)
    foot = (f"Top 3 of {n_all} tools · {fmt_tok(t['tokens'])} tokens total." if n_all > 3
            else f"Total: {fmt_tok(t['tokens'])} tokens across {list_names([bt[i]['label'] for i in ids])}.")
    scenes.append({"kind": "tools", "label": "Tools", "chapter": "Tools", "data": {
        "title1": f"{NUMWORDS[min(n_all, 5)]} {plural(n_all, 'agent')}.", "title2": "One year.", "rows": rows, "foot": foot}})
    pm = lb.get("peak_month")
    if pm and pm.get("tokens", 0) > 0:
        max_tok = max([m["tokens"] for m in d["months"]] + [1])
        months_arr = [{"l": SMON[i][0], "frac": max(0.03, m["tokens"] / max_tok) if m["tokens"] > 0 else 0.0, "on": m["tokens"] > 0, "peak": m["month"] == pm["month"]} for i, m in enumerate(d["months"])]
        sm = lb.get("second_month")
        note = f"2nd place: {month_short(sm['month'])} at {fmt_tok(sm['tokens'])}." if sm and sm.get("tokens") else "Only month with recorded tokens."
        mon = month_short(pm["month"])
        scenes.append({"kind": "peak", "label": f"Peak · {mon}", "chapter": mon, "data": {
            "title1": f"{mon} went", "title2": "biggest.", "big": fmt_tok(pm["tokens"]),
            "cap": f"tokens in {mon} · {fmt_pct(pm['share_of_year_pct'])} of your year", "months": months_arr, "note": note}})
    tms = lb.get("top_models") or []
    if tms:
        top = tms[0]
        bars = [{"name": mm["name"], "pct": fmt_pct(mm["share_pct"]), "share": mm["share_pct"] / 100.0, "color": c}
                for mm, c in zip(tms[:3], ["#5fe3ff", "#9d8cff", "#ff5fb2"])]
        mc = lb.get("model_count") or 0
        scenes.append({"kind": "model", "label": "Top model", "chapter": "Model", "data": {
            "model": top["name"], "sub": "ran your year.", "big": fmt_tok(top["tokens"]),
            "cap": f"tokens · {fmt_pct(top['share_pct'])} of everything you ran", "bars": bars,
            "note": f"{mc} different models showed up this year." if mc > 1 else "One model, all year."}})
    traits = (d.get("persona") or {}).get("traits") or []
    if traits:
        tr = traits[0]
        scenes.append({"kind": "persona", "label": tr["short"], "chapter": "Persona", "data": persona_reel_data(tr, traits, year)})
    # list-price flex (same reference price as the Price Tag card; clearly an estimate, not a bill)
    pricing = t.get("pricing") or {}
    price_pm = float(pricing.get("price_per_million_usd") or ARCADE_CFG["default_price_per_million_usd"])
    value_usd = val / 1e6 * price_pm
    money_usd = fmt_usd(value_usd)
    money_local, _rate = local_currency(value_usd, pricing)
    basket = basket_items(value_usd)
    basket_flex = basket[0]["label"] if basket else None
    basket_color = basket[0]["color"] if basket else "#5fe3ff"
    st2 = f"{st['days']} days in a row." if st.get("days", 0) >= 3 else f"{fmt_int(t.get('active_days', 0))} active days."
    money_sub = (f"{money_local} at a flat ${price_pm:g}/M, not a bill." if money_local
                 else f"{money_usd} at a flat ${price_pm:g}/M, not a bill.")
    scenes.append({"kind": "outro", "label": "Outro", "chapter": "Outro", "data": {
        "kicker": "THAT'S A WRAP", "title1": "Your move,", "title2": f"{year + 1}.", "sub1": f"{fmt_tok(t['tokens'])} tokens. {sessions_label(t['sessions'])}.",
        "sub2": money_sub, "pill": f"AI AGENT WRAPPED · {year}"}})
    if len(scenes) > 6:
        outro = [sc for sc in scenes if sc["kind"] == "outro"][-1]
        scenes = [sc for sc in scenes if sc["kind"] != "outro"][:5] + [outro]
    # per-clip durations come from config; each clip is timed independently
    reel_cfg = ARCADE_CFG.get("reel") or {}
    dur_map = reel_cfg.get("durations") or {}
    default_dur = float(reel_cfg.get("default_duration", 2.0))
    cursor = 0.0
    for sc in scenes:
        sc["dur"] = float(dur_map.get(sc["kind"], default_dur))
        sc["start"] = round(cursor, 3)
        cursor += sc["dur"]
    total_dur = round(cursor, 2)
    dur_label = f"{int(total_dur) if float(total_dur).is_integer() else total_dur}"
    site_host = re.sub(r"^https?://", "", leaderboard_api_base()).strip("/") or "ai-agent-wrapped.pages.dev"
    X["reel"] = {"scenes": scenes, "total": total_dur, "site": site_host}

    # summary pictures (two swipeable pages): page 1 is the whole-year summary, page 2 is the days calendar recap.
    # No project names or session titles ever go into shared pictures.
    traits = (d.get("persona") or {}).get("traits") or []
    tms = lb.get("top_models") or []
    pm = lb.get("peak_month")
    bd = lb.get("busiest_day")
    span_hours = (d.get("session_span") or {}).get("hours_union")

    sum_tools = []
    for tid in ids[:3]:
        tl = bt[tid]
        sum_tools.append({"name": tl["label"], "val": fmt_tok(tl["tokens"]), "pct": fmt_pct(tl["share_pct"]), "color": tl["color"], "share": tl["share_pct"] / 100.0})
    if len(ids) > 3:
        rest = ids[3:]
        rest_pct = sum(bt[x]["share_pct"] for x in rest)
        sum_tools.append({"name": f"+{len(rest)} more", "val": fmt_tok(sum(bt[x]["tokens"] for x in rest)), "pct": fmt_pct(rest_pct), "color": "#8a8da0", "share": rest_pct / 100.0})

    # page 1 — summary of the entire wrapped: tokens hero, tool split, six highlights across the deck
    # Only 4 tiles on page 1 so the pixel landscape at the bottom stays visible (Persona and Cache Reads live on their own cards).
    tiles = []
    mc = lb.get("model_count") or len(tms)
    if tms:
        tiles.append({"label": "TOP MODEL", "value": f"{tms[0]['name']} · {fmt_pct(tms[0]['share_pct'])}", "color": "#5fe3ff",
                      "sub": (f"{mc} {plural(mc, 'model')} used" if mc else "")})
    tiles.append({"label": "FLAT RATE ESTIMATE", "value": money_usd, "color": "#d8ff3e",
                  "sub": (f"≈ {money_local}" if money_local else "USD estimate")})
    if basket_flex:
        tiles.append({"label": "THAT'S ABOUT", "value": basket_flex, "color": basket_color})
    if t.get("logged_cost_usd") is not None:
        tiles.append({"label": "LOGGED COST", "value": fmt_usd(t["logged_cost_usd"]), "color": "#ff8a5c"})
    sum_fallbacks = []
    if ids:
        sum_fallbacks.append({"label": "AGENTS USED", "value": f"{len(ids)} {plural(len(ids), 'agent')}", "color": "#ffd24f"})
    if (lb.get("model_count") or 0) > 0:
        sum_fallbacks.append({"label": "MODELS USED", "value": str(lb["model_count"]), "color": "#ff5fb2"})
    if pm:
        sum_fallbacks.append({"label": "PEAK MONTH", "value": f"{month_short(pm['month'])} · {fmt_tok(pm['tokens'])}", "color": "#d8ff3e"})
    if st.get("days", 0) >= 2:
        sum_fallbacks.append({"label": "LONGEST STREAK", "value": f"{st['days']} days", "color": "#ff8a5c"})
    sum_fallbacks.append({"label": "SESSIONS", "value": fmt_int(t["sessions"]), "color": "#f2f1ea"})
    for fbt in sum_fallbacks:
        if len(tiles) >= 4:
            break
        tiles.append(fbt)
    tiles = tiles[:4]

    # page 2 — the days recap: active-days hero + day-specific highlights (no overlap with page 1 tiles)
    day_tiles = []
    if st.get("days", 0) >= 2:
        day_tiles.append({"label": "LONGEST STREAK", "value": f"{st['days']} days", "color": "#ff8a5c"})
    if pm:
        day_tiles.append({"label": "PEAK MONTH", "value": f"{month_short(pm['month'])} · {fmt_tok(pm['tokens'])}", "color": "#d8ff3e"})
    if bd:
        day_tiles.append({"label": "BUSIEST DAY", "value": f"{short_date(bd['date'])} · {fmt_tok(bd['tokens'])}", "color": "#ff5fb2"})
    day_tiles.append({"label": "SESSIONS", "value": fmt_int(t["sessions"]), "color": "#5fe3ff"})
    day_tiles.append({"label": "ACTIVE MONTHS", "value": str(t["active_months"]), "color": "#f2f1ea"})
    if span_hours:
        day_tiles.append({"label": "ON THE CLOCK", "value": f"{fmt_int(round(float(span_hours)))} hrs", "color": "#9d8cff", "sub": "with a session open"})
    day_fallbacks = []
    if t.get("active_days"):
        day_fallbacks.append({"label": "PER ACTIVE DAY", "value": fmt_tok(float(t["tokens"]) / float(t["active_days"])), "color": "#d8ff3e"})
    if t.get("logged_cost_usd") is not None:
        day_fallbacks.append({"label": "LOGGED COST", "value": fmt_usd(t["logged_cost_usd"]), "color": "#d8ff3e"})
    if (lb.get("model_count") or 0) > 0:
        day_fallbacks.append({"label": "MODELS USED", "value": str(lb["model_count"]), "color": "#5fe3ff"})
    for fbt in day_fallbacks:
        if len(day_tiles) >= 6:
            break
        day_tiles.append(fbt)
    day_tiles = day_tiles[:6]

    sub_line = f"{fmt_tok(t['tokens'])} tokens · {sessions_label(t['sessions'])} · {fmt_int(t['active_days'])} active {plural(t['active_days'], 'day')}"
    summary_meta = [
        f"{len(ids)} {plural(len(ids), 'agent')}",
        sessions_label(t["sessions"]),
        f"{fmt_int(t['active_days'])} active {plural(t['active_days'], 'day')}",
    ]
    summary_sub = " · ".join(summary_meta)
    days_sub = f"{fmt_tok(t['tokens'])} tokens · {sessions_label(t['sessions'])} · {t['active_months']} active {plural(t['active_months'], 'month')}"
    summary_pages = [
        {
            "id": "year-summary", "page": 1, "theme": "lime", "key": "#d8ff3e",
            "eyebrow": "YEAR SUMMARY", "pager_label": "Year summary", "kicker": "YOUR YEAR, WRAPPED",
            "tokens": fmt_tok(t["tokens"]), "tokens_unit": "tokens", "sub": summary_sub, "meta": summary_meta,
            "label": "WHERE YOUR TOKENS WENT", "tools": sum_tools,
            "tiles": tiles,
            # keep legacy fields for older clip/picture consumers
            "money": money_usd, "local": money_local or "", "tagline": "at a flat reference rate — not a bill.",
            "top_model": ({"label": "TOP MODEL", "name": str(tms[0]["name"]), "pct": fmt_pct(tms[0]["share_pct"])} if tms else None),
        },
        {
            "id": "your-year-in-days", "page": 2, "theme": "lilac", "key": "#9d8cff",
            "eyebrow": "YOUR YEAR IN DAYS", "pager_label": "Your year in days", "kicker": "YOU SHOWED UP",
            "hero_value": (fmt_int(t["active_days"]) if t.get("active_days") else fmt_tok(t["tokens"])),
            "hero_unit": ((("day active" if int(t.get("active_days") or 0) == 1 else "days active") if t.get("active_days") else "tokens")),
            "sub": days_sub, "label": "YOUR YEAR IN DAYS", "tiles": day_tiles,
        },
    ]
    X["reel"]["summary"] = {
        "name": dn,
        "money": money_usd, "local": money_local or "", "tagline": "at a flat reference rate — not a bill.",
        "tokens": fmt_tok(t["tokens"]),
        "sub": sub_line,
        "tools": sum_tools, "tiles": tiles, "pages": summary_pages,
    }
    chapter_labels = [{"label": sc["label"], "chapter": sc["chapter"], "dur": f"{sc['dur']:g}s"} for sc in scenes]
    scene_text = ", ".join(sc["chapter"] for sc in scenes[:-1]) + ", and " + scenes[-1]["chapter"]
    chip_names = {"TOP MODEL": "Top model", "PEAK MONTH": "Peak month", "LONGEST STREAK": "Streak", "PERSONA": "Persona",
                  "BUSIEST DAY": "Busiest day", "LOGGED COST": "Cost", "THAT'S ABOUT": "Basket", "SESSIONS": "Sessions", "ACTIVE DAYS": "Active days", "MODELS USED": "Models"}
    board = make_board(d)
    if board:
        X["board"] = {"api": leaderboard_api_base(), "payload": board, "url": board["url"]}
    return slide("slide-share", "Share your recap", "share", {
        "dur": dur_label, "dur_int": int(round(total_dur)), "meta_clip": f"0:{int(round(total_dur)):02d}",
        "chapters": chapter_labels,
        "card_chips": [chip_names.get(tl["label"], tl["label"].title()) for tl in tiles],
        "preview_aria": f"Live preview of your {dur_label}-second recap video: {fmt_tok(t['tokens'])} tokens, {scene_text}.",
        "board": board,
    })

BUILDERS = [build_cover, build_odometer, build_timemachine, build_firstprompt, build_lifeline, build_hours, build_relay,
            build_topprojects, build_receipts, build_chat, build_iceberg, build_price, build_corp, build_persona, build_ending, build_share]


# --------------------------------------------------------------------------- render
def render_empty(d, e):
    detected = d["meta"].get("detected") or []
    items = [{"label": p["label"], "note": p["note"]} for p in detected] or [{"label": "No ledgers", "note": "No supported local agent ledgers were found on this machine."}]
    return e.get_template("empty.html").render(
        page_title=d["meta"]["title"] + " — Arcade", year=d["meta"]["year"],
        heading="No local token ledger found yet.",
        intro="This wrapped only counts usage that exists in local logs with token counters — it never invents a tool or a number. Here is what was detected on this machine:",
        items=items,
        footer="To include a tool that doesn’t expose a local token ledger, export its usage and drop a JSON file in data/imports/, then run python3 collect_any.py and python3 render_arcade.py.",
    )


def render(d, out_path=None, lightweight=False):
    e = env()
    if not d["totals"].get("tokens"):
        page = render_empty(d, e)
        if out_path:
            Path(out_path).write_text(page)
        return page, []
    X = {"icons": ICONS["ICONS"], "avatars": ICONS["AVATARS"]}
    slides = [s for s in (fn(d, X) for fn in BUILDERS) if s]
    base = "".join((ASSETS / f).read_text() for f in ("_base_nav.js", "_base_star.js", "_base_sunset.js", "_base_hourglass.js", "_base_ice.js", "_base_fields.js", "_base_receipts.js", "_base_podium.js", "_base_mp4_muxer.js", "_base_share_cards.js"))
    runtime_js = base + "\n" + (ASSETS / "core_cards.js").read_text() + "\n" + (ASSETS / "reel.js").read_text()
    if lightweight:
        music_js, music_b64 = "", ""
    else:
        music_js = (ASSETS / "music.js").read_text()
        music_b64 = base64.b64encode((ASSETS / "interaction-music.m4a").read_bytes()).decode("ascii")
    page = e.get_template("page.html").render(
        page_title=d["meta"]["title"] + " — Arcade",
        slides=slides, css=Markup((ASSETS / "arcade.css").read_text()),
        wrapped_json=Markup(js_json(d)), extra_json=Markup(js_json(X)), runtime_js=Markup(runtime_js),
        music_js=Markup(music_js), music_b64=Markup(music_b64) if music_b64 else "",
    )
    if out_path:
        Path(out_path).write_text(page)
    return page, [s["id"] for s in slides]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--data", default=str(ROOT / "data" / "wrapped.json"))
    ap.add_argument("--out", default=str(ROOT / "arcade-wrapped.html"))
    ap.add_argument("--lightweight", action="store_true", help="omit the inlined music payload (used for the small embedded hero preview)")
    args = ap.parse_args()
    d = json.loads(Path(args.data).read_text())
    page, ids = render(d, args.out, lightweight=args.lightweight)
    print(f"Wrote {args.out} — {len(ids)} slides" + (f": {', '.join(ids)}" if ids else " (empty-state page)"))


if __name__ == "__main__":
    main()
