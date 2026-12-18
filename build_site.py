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


def env():
    return Environment(loader=FileSystemLoader(str(TEMPLATES)), autoescape=select_autoescape(["html", "xml"]), trim_blocks=True, lstrip_blocks=True)



# Deterministic pixel avatars: an 11x11 character built from name-hashed parts.
AVATAR_PALETTE = [
    ("#E8F0FF", "#2F5BD3"),
    ("#EFEAFF", "#6741D9"),
    ("#E4F6EC", "#1A7F4B"),
    ("#FFEEDD", "#D9621A"),
    ("#FFE8F0", "#D6336C"),
    ("#E3F5F7", "#0B7F8A"),
    ("#FBF3D5", "#9C7400"),
    ("#ECEEF3", "#3A4150"),
]

AVATAR_HEADS = [
    [  # round
        "...........",
        "...........",
        "...XXXXX...",
        "..XXXXXXX..",
        ".XXXXXXXXX.",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        ".XXXXXXXXX.",
        "..XXXXXXX..",
    ],
    [  # square
        "...........",
        "...........",
        ".XXXXXXXXX.",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        ".XXXXXXXXX.",
    ],
    [  # cat
        "...........",
        "..X.....X..",
        ".XXX...XXX.",
        ".XXXXXXXXX.",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        ".XXXXXXXXX.",
    ],
    [  # tall
        "...........",
        "...........",
        "..XXXXXXX..",
        ".XXXXXXXXX.",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        "..XXXXXXX..",
    ],
]

AVATAR_EYES = [
    [(4, 2), (4, 3), (5, 2), (5, 3), (4, 7), (4, 8), (5, 7), (5, 8)],  # block
    [(4, 3), (5, 3), (4, 7), (5, 7)],  # tall
    [(5, 2), (5, 3), (5, 7), (5, 8)],  # closed
    [(4, 2), (4, 3), (5, 2), (5, 3), (5, 7), (5, 8)],  # wink
    [(4, c) for c in range(2, 9)] + [(5, c) for c in range(2, 9)],  # visor
]

AVATAR_MOUTHS = [
    [],  # none
    [(7, 4), (7, 5), (7, 6)],  # line
    [(7, 3), (7, 7), (8, 4), (8, 5), (8, 6)],  # smile
    [(8, 4), (8, 5), (8, 6), (9, 4), (9, 5), (9, 6)],  # open
    [(7, 3), (7, 4), (7, 5), (7, 6), (7, 7)],  # flat
]

AVATAR_TOPS = [
    [],  # none
    [(0, 4), (0, 5), (0, 6), (1, 5)],  # antenna
    [(0, 3), (0, 4), (0, 6), (0, 7), (1, 5)],  # sprout
    [(0, 2), (0, 5), (0, 8), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6), (1, 7), (1, 8)],  # crown
    [(0, 3), (0, 4), (0, 5), (0, 6), (0, 7)],  # halo
]


def avatar_hash(name):
    h = 2166136261
    for ch in str(name or "x"):
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


def avatar_svg(name):
    h = avatar_hash(name)
    head = AVATAR_HEADS[h % len(AVATAR_HEADS)]
    eyes = AVATAR_EYES[(h >> 2) % len(AVATAR_EYES)]
    mouth = AVATAR_MOUTHS[(h >> 5) % len(AVATAR_MOUTHS)]
    top = AVATAR_TOPS[(h >> 8) % len(AVATAR_TOPS)]
    bg, fg = AVATAR_PALETTE[(h >> 11) % len(AVATAR_PALETTE)]
    grid = [[ch == "X" for ch in row] for row in head]
    for r, c in top:
        grid[r][c] = True
    for r, c in eyes:
        grid[r][c] = False
    for r, c in mouth:
        grid[r][c] = False
    rects = []
    for r, row in enumerate(grid):
        c = 0
        while c < len(row):
            if not row[c]:
                c += 1
                continue
            start = c
            while c < len(row) and row[c]:
                c += 1
            rects.append(f'<rect x="{start}" y="{r}" width="{c - start}" height="1"/>')
    svg = f'<svg viewBox="0 0 11 11" aria-hidden="true" focusable="false"><g fill="{fg}">' + "".join(rects) + "</g></svg>"
    return bg, fg, svg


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


def clean_x_handle(value):
    raw = re.sub(r"^@+", "", str(value or "").strip())
    return raw if re.fullmatch(r"[A-Za-z0-9_]{1,15}", raw) else ""


def format_entry(e, rank):
    tokens = int(e.get("tokens") or 0)
    x_handle = clean_x_handle(e.get("x_handle"))
    name = e.get("name") or ("@" + x_handle if x_handle else "anonymous")
    avatar_bg, avatar_fg, avatar_markup = avatar_svg(name)
    return {
        "rank": rank,
        "name": name,
        "x_handle": x_handle,
        "x_url": ("https://x.com/" + x_handle) if x_handle else "",
        "avatar_bg": avatar_bg,
        "avatar_fg": avatar_fg,
        "avatar_svg": avatar_markup,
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
        prompt=prompt, chars=f"{len(prompt):,}", font_css=font_css(), brand_svg=brand_svg(),
        deck_ready=deck_ready,
        deck_preview="arcade-wrapped.html" if deck_ready else "builds/hero-sample.html",
        deck_href="arcade-wrapped.html" if deck_ready else "builds/multitool.html",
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
    json_entries = [{k: v for k, v in e.items() if not k.startswith("avatar_")} for e in entries]
    entries_json = json.dumps(json_entries, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    avatar_art = json.dumps({
        "heads": AVATAR_HEADS, "eyes": AVATAR_EYES, "mouths": AVATAR_MOUTHS,
        "tops": AVATAR_TOPS, "palette": AVATAR_PALETTE,
    }, separators=(",", ":")).replace("</", "<\\/")
    return env().get_template("site/leaderboard.html").render(
        board=data, entries=entries, entries_json=entries_json, avatar_art=avatar_art, count=len(entries),
        top=entries[0] if entries else None, brand_svg=brand_svg(), font_css=font_css(),
    )


def render_404():
    return env().get_template("site/404.html").render(brand_svg=brand_svg())


def main():
    prompt = (ROOT / "prompt.txt").read_text().strip()
    targets = [
        (ROOT / "index.html", render_site()),
        (ROOT / "leaderboard.html", render_leaderboard()),
        (ROOT / "404.html", render_404()),
    ]
    for out, content in targets:
        out.write_text(content)
        print(f"Wrote {out} ({out.stat().st_size:,} bytes)")
    print(f"  prompt {len(prompt):,} chars · leaderboard {len(load_leaderboard()[1])} entries")


if __name__ == "__main__":
    main()
