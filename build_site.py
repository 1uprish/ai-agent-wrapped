#!/usr/bin/env python3
"""Build the static site: index.html (prompt landing page) + leaderboard.html.

The prompt is injected from prompt.txt so the website's copy button always copies the exact
same prompt the CLI pipeline documents. The leaderboard is built from data/leaderboard.json.

Usage:
  python3 build_site.py
"""
import html
import json
import re
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).resolve().parent
TEMPLATES = ROOT / "templates"

HOSHI_ROWS = [
    "...............",
    ".p.............",
    ".......X.......",
    "......XXX......",
    "......XXX......",
    "...XXXXXXXXX...",
    "..XXXXXXXXXXX..",
    "..XXXXXXXXXXX..",
    "...XXXXXXXXX...",
    "....XoXXXoX....",
    "....XXaaaXX....",
    ".....XXXXX.....",
    "......XXX......",
    "..s............",
    "...............",
]
HOSHI_PALETTE = {"X": "#ffe7a3", "o": "#2a1e3f", "a": "#ff9ecb", "p": "#ffb7d9", "s": "#8be4ff"}
BRAND_ROWS = ["..X..", ".XXX.", "XXXXX", ".XXX.", "..X.."]
BRAND_PALETTE = {"X": "#d8ff3e"}


def font_css():
    css = (ROOT / "arcade_assets" / "arcade.css").read_text()
    m = re.search(r'@font-face\{font-family:"Geist Pixel";[^}]*\}', css)
    return m.group(0) if m else ""


def pixel_svg(rows, palette):
    w, h = len(rows[0]), len(rows)
    rects = []
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in palette:
                rects.append(f'<rect x="{x}" y="{y}" width="1" height="1" fill="{palette[ch]}"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" shape-rendering="crispEdges" aria-hidden="true">' + "".join(rects) + "</svg>"


def brand_svg():
    return pixel_svg(BRAND_ROWS, BRAND_PALETTE)


def hoshi_svg():
    return pixel_svg(HOSHI_ROWS, HOSHI_PALETTE)


PATTERNS = [
    ["01110", "10101", "11111", "10101", "10101"],
    ["01110", "10001", "11111", "10001", "01110"],
    ["11011", "11011", "11111", "01110", "00100"],
    ["00100", "01110", "11111", "10101", "00100"],
    ["01010", "11111", "11111", "01110", "00100"],
    ["10001", "01010", "00100", "01010", "10001"],
]


def env():
    return Environment(loader=FileSystemLoader(str(TEMPLATES)), autoescape=select_autoescape(["html", "xml"]), trim_blocks=True, lstrip_blocks=True)


def fmt_tokens(n):
    n = float(n or 0)
    if n >= 1e12:
        return f"{n / 1e12:.2f}T"
    if n >= 1e9:
        return f"{n / 1e9:.1f}B"
    if n >= 1e6:
        return f"{n / 1e6:.1f}M"
    if n >= 1e3:
        return f"{n / 1e3:.1f}K"
    return str(int(round(n)))


def pattern_for(name):
    idx = sum(ord(c) for c in str(name)) % len(PATTERNS)
    return PATTERNS[idx]


def format_entry(e, rank):
    tokens = int(e.get("tokens") or 0)
    return {
        "rank": rank,
        "name": e.get("name") or "anonymous",
        "tokens": tokens,
        "tokens_label": fmt_tokens(tokens),
        "tokens_exact": f"{tokens:,}",
        "sessions": int(e.get("sessions") or 0),
        "sessions_label": f"{int(e.get('sessions') or 0):,}",
        "active_days": int(e.get("active_days") or 0),
        "top_tool": e.get("top_tool") or "Unknown",
        "top_model": e.get("top_model") or "unknown",
        "persona": e.get("persona") or "Mystery",
        "country": e.get("country") or "",
        "color": e.get("color") or "#d8ff3e",
        "pattern": e.get("pattern") or pattern_for(e.get("name") or "x"),
        "is_you": bool(e.get("is_you")),
    }


def load_leaderboard():
    raw = json.loads((ROOT / "data" / "leaderboard.json").read_text(encoding="utf-8"))
    entries = raw.get("entries") or []
    entries = sorted(entries, key=lambda e: (-int(e.get("tokens") or 0), str(e.get("name") or "")))
    formatted = [format_entry(e, i + 1) for i, e in enumerate(entries)]
    return raw, formatted


def render_site():
    prompt = (ROOT / "prompt.txt").read_text().strip()
    deck_path = ROOT / "arcade-wrapped.html"
    deck_ready = deck_path.exists() and 'id="slide-cover"' in deck_path.read_text(encoding="utf-8", errors="ignore")
    return env().get_template("site/index.html").render(
        prompt=prompt, chars=f"{len(prompt):,}", font_css=font_css(), brand_svg=brand_svg(), hoshi_svg=hoshi_svg(),
        deck_ready=deck_ready,
        deck_src="arcade-wrapped.html" if deck_ready else "builds/multitool.html",
        deck_label="YOUR_DECK" if deck_ready else "SAMPLE_DECK",
    )


def render_leaderboard():
    raw, entries = load_leaderboard()
    data = {
        "title": raw.get("title") or "The Token Leaderboard",
        "year": raw.get("year"),
        "updated": raw.get("updated") or "",
        "demo": bool(raw.get("demo")),
        "note": raw.get("note") or "",
        "entries": entries,
    }
    entries_json = json.dumps(entries, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    return env().get_template("site/leaderboard.html").render(
        board=data, entries=entries, entries_json=entries_json, count=len(entries),
        top=entries[0] if entries else None, font_css=font_css(), brand_svg=brand_svg(), hoshi_svg=hoshi_svg(),
    )


def main():
    prompt = (ROOT / "prompt.txt").read_text().strip()
    targets = [(ROOT / "index.html", render_site()), (ROOT / "leaderboard.html", render_leaderboard())]
    for out, content in targets:
        out.write_text(content)
        print(f"Wrote {out} ({out.stat().st_size:,} bytes)")
    print(f"  prompt {len(prompt):,} chars · leaderboard {len(load_leaderboard()[1])} entries")


if __name__ == "__main__":
    main()
