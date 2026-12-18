#!/usr/bin/env python3
"""Guard rails for the generic pipeline.

Run with:  python3 -m unittest discover -s tests -v
"""

import datetime as dt
import html as html_lib
import json
import re
import sqlite3
import sys
import tempfile
import unittest
from unittest import mock
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
import build_site  # noqa: E402
import collect_any  # noqa: E402
import render_arcade  # noqa: E402

FIX = ROOT / "data" / "fixtures"


def load_fixture(name):
    return json.loads((FIX / f"{name}.wrapped.json").read_text())


def render_html(d):
    page, ids = render_arcade.render(d)
    return page, ids


class RenderTests(unittest.TestCase):
    def test_codex_only_has_no_foreign_tools_or_unbacked_cards(self):
        page, ids = render_html(load_fixture("codex_only"))
        self.assertNotIn("OpenCode", page)
        self.assertNotIn("Claude Code", page)
        self.assertIn("slide-corp", ids)
        self.assertNotIn("slide-chat", ids)       # single tool
        self.assertNotIn("slide-iceberg", ids)    # Codex reports no cache split
        self.assertNotIn("Cache Whisperer", page)
        self.assertIn("tokens</b> with Codex.", page)
        self.assertNotIn("tokens</b> across Codex", page)
        self.assertIn("None of these tools records dollar cost", page)
        self.assertIn("One agent.", page)         # share reel tools scene

    def test_claude_only_has_no_foreign_tools(self):
        page, ids = render_html(load_fixture("claude_only"))
        self.assertNotIn("Codex", page)
        self.assertNotIn("OpenCode", page)
        self.assertIn("slide-iceberg", ids)
        self.assertNotIn("slide-corp", ids)
        self.assertNotIn("slide-chat", ids)
        self.assertNotIn("Delegator", page)

    def test_multitool_uses_only_imported_tools(self):
        page, ids = render_html(load_fixture("multitool"))
        for legacy in ("Claude Code", "Codex", "OpenCode"):
            self.assertNotIn(legacy, page)
        for label in ("Cursor", "Windsurf", "Cline", "Aider", "Amp"):
            self.assertIn(label, page)
        self.assertIn("5 members", page)
        self.assertIn("+1 more tool stayed in the split", page)
        self.assertEqual(ids.count("slide-chat"), 1)
        self.assertIn("slide-corp", ids)
        self.assertIn("Cache reads, where reported: <b>Cursor 90%</b>", page)

    def test_receipts_visual_chat_note_and_removed_extras(self):
        page, ids = render_html(load_fixture("multitool"))
        self.assertIn("slide-receipts", ids)
        self.assertLess(page.index('id="receiptArt"'), page.index('class="receipts"'))
        self.assertIn('class="rc-scene"', page)
        self.assertNotIn('.pixel-sparkles', page)
        self.assertNotIn('pixel-sparkles', page)
        self.assertNotIn('.rc:nth-child(1){background:rgba(216,255,62', page)
        self.assertNotIn("i === 0 ? 'rgba(216,255,62,.06)'", page)
        for color in ("#ff9788", "#5fe3ff", "#d8ff3e", "#9d8cff", "#ff5fb2", "#ffd24f"):
            self.assertIn(f"--rc:{color};", page)
        self.assertIn("color:var(--rc,var(--ink))", page)
        self.assertIn("el.style.getPropertyValue('--rc')", page)
        self.assertIn('class="rc-meta"', page)
        self.assertIn("<em>token-bearing runs</em>", page)
        self.assertIn("<em>only what your tools logged</em>", page)
        self.assertNotIn('class="rc-foot"', page)
        self.assertIn("window.matchMedia('(prefers-reduced-motion: reduce)')", page)
        self.assertIn("cv._full = full", page)
        self.assertIn("(artEl && artEl._full) || artEl", page)
        self.assertIn("prefers-reduced-motion: reduce", page)
        for gone in ("cover-cta", "ending-cta", 'class="stamp"', "BASED ON YOUR USAGE LOGS",
                     "SHARE YOUR YEAR", "TAP OR PRESS"):
            self.assertNotIn(gone, page)
        chat_a = page.index('id="slide-chat"')
        chat = page[chat_a:page.index("</section>", chat_a)]
        self.assertIn('What you actually logged: $1,341 at Cursor and Windsurf — Cline, Aider and Amp don’t record cost.', chat)
        self.assertIn('<div class="gc-note ', chat)
        self.assertNotIn('gc-note-k', chat)
        self.assertNotIn('gc-note-pct', chat)
        self.assertIn("Windsurf is typing", chat)
        self.assertLess(chat.rindex("Windsurf is typing"), chat.index("What you actually logged:"))
        self.assertNotIn('.gc-note-k', page)
        self.assertIn('.gc-note{margin:2px 11px 10px', page)

    def test_cursor_only_is_honest_empty_state(self):
        page, ids = render_html(load_fixture("cursor_only"))
        self.assertEqual(ids, [])
        self.assertIn("No local token ledger found yet.", page)
        self.assertIn("Cursor", page)
        self.assertNotIn("<section class=\"slide\"", page)

    def test_share_slide_has_no_x_or_instagram_share(self):
        page, ids = render_html(load_fixture("full_example"))
        self.assertIn("slide-share", ids)
        for needle in ('id="shareDownload"', 'id="boardLink"', "Check it out for yourself", "Post to board", "share-picture"):
            self.assertIn(needle, page)
        # Clip and Picture keep the header section ("Go on, brag a little.") visible.
        self.assertNotIn('#slide-share.share-picture .h2-serif', page)
        self.assertIn("#slide-share .h2-serif em{font-style:normal;color:var(--lime)}", page)
        # Share and Download share one action row in picture mode; preview card anchors to the whole header.
        act_block = page[page.index('class="share-actions"'):page.index('class="share-progress"')]
        self.assertIn('id="shareBtn"', act_block)
        self.assertIn('id="shareDownload"', act_block)
        self.assertIn("flex:1 1 0;width:auto;min-width:0;height:44px", page)
        self.assertIn("#slide-share.share-picture .share-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))", page)
        self.assertIn("#slide-share .share-cta,#slide-share .share-download{height:50px}", page)
        self.assertIn("linear-gradient(180deg,#b5a8ff 0%,#9d8cff 58%,#8877f2 100%)", page)
        self.assertNotIn("var anchor = isPic ? eb : head", page)
        self.assertIn("var anR = head ? head.getBoundingClientRect() : null", page)
        for gone in ('id="shareX"', 'id="shareIG"', "twitter.com/intent/tweet", "instagram.com",
                     '"x_text":', '"ig_text":', "Beat my score:", "#AIWrapped",
                     "Share on Instagram", "share-social", "shareInstagram", "copyCaption",
                     "copyImageToClipboard", "pasteKeyLabel", "saveSocialPicture"):
            self.assertNotIn(gone, page)
        # The share sheet's action row is just the primary action; X/Instagram buttons are gone.
        act = page.index('class="share-actions"')
        block = page[act:page.index('class="share-progress"', act)]
        self.assertIn('id="shareBtn"', block)
        self.assertNotIn('id="shareX"', block)
        self.assertNotIn('id="shareIG"', block)
        self.assertNotIn(">X</span>", block)
        self.assertNotIn(">Instagram</span>", block)
        self.assertNotIn("share-socials", page)
        self.assertNotIn("share-board", page)
        # clip export encodes H.264 + AAC-LC (X-compatible) via WebCodecs + mp4-muxer, falling back to silent video-only MediaRecorder
        self.assertIn("probeWebCodecsClip", page)
        self.assertIn("loadClipMusicBuffer", page)
        self.assertIn("Mp4Muxer", page)
        self.assertIn("mp4a.40.2", page)
        self.assertIn("addAudioChunk", page)
        self.assertIn("addVideoChunk", page)
        self.assertIn("function prefersNativeShare()", page)
        self.assertIn("prefersNativeShare() && file", page)
        self.assertIn("function shareBtnText(mode)", page)
        self.assertIn("window.__wrappedMusicSrc", page)
        self.assertNotIn("stream.addTrack(musicObj.track)", page)
        self.assertNotIn('id="shareBoard"', page)
        # Post to board now lives on the ending slide, not the last (share) slide.
        end_a = page.index('id="slide-ending"')
        share_a = page.index('id="slide-share"', end_a)
        ending = page[end_a:share_a]
        share = page[share_a:page.index('</section>', share_a)]
        for needle in ('id="endingBoard"', 'id="boardRow"', 'id="boardName"', 'id="boardBtn"', 'id="boardLink"', "Post to board", "Check it out for yourself"):
            self.assertIn(needle, ending)
        for needle in ('id="boardBtn"', 'id="boardName"', "Post to board"):
            self.assertNotIn(needle, share)

    def test_ending_inline_name_edit_and_leaderboard_states(self):
        d = load_fixture("full_example")
        page, _ = render_html(d)
        for needle in ('id="endingNameRow"', 'id="nameEdit"', 'id="nameInput"', 'id="boardSub"', 'id="boardView"',
                       'id="boardRank"', 'id="endingPodium"', "Check it out for yourself", "on the leaderboard",
                       "Add an X username to post to the board", "X usernames use letters, numbers and _ (1–15).",
                       "applyWrappedName", "wrappedCleanName", "wrappedXHandle", "wrappedXHandleValid", "localStorage",
                       "x_handle: handle"):
            self.assertIn(needle, page)
        self.assertIn("txt(slide, '.ending-board #boardView')", page)
        # rank fetch works from local file:// decks too, and the card has its own pixel artwork
        self.assertNotIn("location.protocol === 'http:'", page)
        self.assertIn("Pixel art: a gold crown", page)
        self.assertIn("crownPal", page)
        self.assertIn("artEl", page)
        self.assertIn("drawCanvasArt(ctx, artEl", page)
        self.assertIn("txt(slide, '.ending-board #boardSub')", page)
        # No name: soft inline ask, no gradient name, Add name affordance; X username is the board field.
        end_no_name = page[page.index('id="slide-ending"'):page.index('id="slide-share"')]
        self.assertIn('>Add name</button>', end_no_name)
        self.assertIn('placeholder="@username (optional)"', end_no_name)
        self.assertIn("Add an X username to post to the board", end_no_name)
        self.assertNotIn('class="grad"', end_no_name)
        self.assertNotIn('placeholder="Add your name"', end_no_name)
        # With a full name: first name greets the ending; the board field asks for X username, not display name.
        d2 = load_fixture("full_example")
        d2["player"] = {"name": "Maya Lopez", "x_handle": "@maya_99"}
        page2, _ = render_html(d2)
        end2 = page2[page2.index('id="slide-ending"'):page2.index('id="slide-share"')]
        self.assertIn('<span class="grad">Maya</span>', end2)
        self.assertIn('value="Maya Lopez" hidden', end2)
        self.assertRegex(end2, r'id="boardName"[^>]*value="maya_99"')
        self.assertIn('>Edit name</button>', end2)
        self.assertIn("Your X username (optional)", end2)
        self.assertNotIn("Add an X username to post to the board", end2)

    def test_full_example_keeps_dynamic_folios_and_aria(self):
        page, ids = render_html(load_fixture("full_example"))
        self.assertEqual(len(ids), 16)
        self.assertIn('aria-label="1 of 16: Cover"', page)
        self.assertIn('aria-label="16 of 16: Share your recap"', page)
        self.assertIn('<span class="folio">02</span>', page)
        self.assertIn('<span class="folio">15</span>', page)
        self.assertIn('<span class="folio">16</span>', page)
        self.assertNotIn('<span class="folio">00</span>', page)
        self.assertNotIn('<span class="folio">01</span>', page)
        self.assertNotIn('<span class="folio"></span>', page)
        # First slide (cover) starts with no top folio and hides the bottom counter until slide 2.
        cover = page[page.index('id="slide-cover"'):page.index('id="slide-odometer"')]
        self.assertNotIn('<span class="folio">', cover)
        self.assertIn('id="hudCount" style="visibility:hidden"', page)
        self.assertIn("hudCount.style.visibility = idx === 0 ? 'hidden' : '';", page)
        self.assertEqual(page.count("<section class=\"slide\""), 16)
        self.assertIn("Replay · share", page)
        self.assertNotIn('id="slide-hook"', page)
        self.assertIn("that’s a wrap", page)
        self.assertNotIn("starts in", page)
        self.assertNotIn("tm-truth", page)
        self.assertIn('id="yipStreakTip"', page)
        self.assertIn('id="endingBoard"', page)
        self.assertIn("leaderboard", page)
        # exported cards mirror current slides (Neon Skyline etc.) instead of stale generic layouts
        self.assertIn("TOWER HEIGHT = TOKENS", page)
        self.assertNotIn("OF EVERYTHING YOU RAN", page)
        self.assertNotIn("yip-band-tag", page)
        self.assertNotIn("yip-bandrow", page)
        self.assertNotIn("days in a row", page)

    def test_minimal_single_tool_only_gets_supported_cards(self):
        sessions = [
            {"ts": "2026-03-02T10:00:00Z", "tokens": 1200},
            {"ts": "2026-03-02T11:00:00Z", "tokens": 800},
        ]
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "mini.json"
            p.write_text(json.dumps({"tool": "acme", "label": "Acme Agent", "sessions": sessions}))
            d = collect_any.build(2026, [str(p)], {}, probe=False, builtins=False)
        page, ids = render_html(d)
        self.assertEqual(ids, ["slide-cover", "slide-odometer", "slide-timemachine", "slide-firstprompt", "slide-lifeline",
                               "slide-receipts", "slide-price", "slide-ending", "slide-share"])
        self.assertIn("Acme Agent", page)
        self.assertNotIn("Codex", page)
        self.assertNotIn("slide-chat", ids)
        self.assertNotIn("slide-iceberg", ids)
        self.assertNotIn("slide-persona", ids)   # < 2 supported traits
        self.assertNotIn("slide-hours", ids)     # no durations
        self.assertNotIn("slide-relay", ids)     # no model names
        self.assertNotIn("slide-topprojects", ids)

    def test_no_ledger_at_all(self):
        d = collect_any.build(2026, [], {}, probe=False, builtins=False)
        page, ids = render_html(d)
        self.assertEqual(ids, [])
        self.assertIn("No local token ledger found yet.", page)

    def test_page_landmarks_meta_and_accessible_labels(self):
        page, _ = render_html(load_fixture("full_example"))
        self.assertIn('<main class="stage" id="stage"', page)
        self.assertIn('<meta name="description" content="AI Agent Wrapped', page)
        self.assertIn('aria-label="Back — previous slide"', page)
        self.assertNotIn('aria-label="Previous slide"', page)
        self.assertIn('aria-label="Share clip — 12-second recap video"', page)
        self.assertIn("previewCard", page)
        self.assertIn("if(shareMode === 'picture') drawSummaryReel(ctx); else drawReel(ctx, t);", page)

    def test_time_machine_scales_with_total(self):
        small = load_fixture("codex_only")
        full = load_fixture("full_example")
        X1, X2 = {}, {}
        v1 = render_arcade.build_timemachine(small, X1)
        v2 = render_arcade.build_timemachine(full, X2)
        self.assertNotEqual(X1["tm"]["facts"]["2020"]["big"], X2["tm"]["facts"]["2020"]["big"])
        self.assertNotEqual(X1["tm"]["facts"]["2020"]["body"], X2["tm"]["facts"]["2020"]["body"])

    def test_persona_only_emits_supported_traits(self):
        codex = [t["id"] for t in load_fixture("codex_only")["persona"]["traits"]]
        claude = [t["id"] for t in load_fixture("claude_only")["persona"]["traits"]]
        multi = [t["id"] for t in load_fixture("multitool")["persona"]["traits"]]
        self.assertIn("delegator", codex); self.assertNotIn("cache", codex)
        self.assertIn("cache", claude); self.assertNotIn("delegator", claude)
        self.assertIn("cache", multi); self.assertIn("delegator", multi)
        self.assertTrue(all(t["pct"].endswith("%") for t in load_fixture("multitool")["persona"]["traits"]))


class ShareTests(unittest.TestCase):
    def test_full_share_has_picture_and_timed_clips(self):
        d = load_fixture("full_example")
        X = {}
        sl = render_arcade.build_share(d, X)
        v = sl["view"]
        self.assertEqual(v["dur"], "12")
        self.assertEqual([c["dur"] for c in v["chapters"]], ["2.2s", "2.2s", "2s", "2s", "2s", "1.6s"])
        self.assertTrue(all(abs(a["start"] - b["start"]) > 0 for a, b in zip(X["reel"]["scenes"], X["reel"]["scenes"][1:])))
        self.assertEqual(X["reel"]["total"], 12.0)
        sm = X["reel"]["summary"]
        self.assertEqual(len(sm["tiles"]), 4)
        self.assertEqual(len(sm["pages"]), 2)
        self.assertEqual([p["id"] for p in sm["pages"]], ["year-summary", "your-year-in-days"])
        self.assertEqual(sm["pages"][0]["eyebrow"], "YEAR SUMMARY")
        self.assertTrue(sm["pages"][0]["tokens"])
        self.assertTrue(sm["pages"][0]["tools"])
        p1_labels = [t["label"] for t in sm["pages"][0]["tiles"]]
        for need in ("TOP MODEL", "FLAT RATE ESTIMATE", "THAT'S ABOUT", "LOGGED COST"):
            self.assertIn(need, p1_labels)
        self.assertNotIn("PERSONA", p1_labels)
        self.assertNotIn("CACHE READS", p1_labels)
        p1_by = {t["label"]: t for t in sm["pages"][0]["tiles"]}
        self.assertIn("₹4.28 crore", p1_by["FLAT RATE ESTIMATE"]["sub"])
        self.assertIn("models used", p1_by["TOP MODEL"]["sub"])
        self.assertNotIn("tokens", sm["pages"][0]["sub"])
        self.assertEqual(sm["pages"][0]["meta"], ["3 agents", "2,737 sessions", "276 active days"])
        self.assertEqual(sm["pages"][0]["sub"], "3 agents · 2,737 sessions · 276 active days")
        self.assertNotIn("active months", sm["pages"][0]["sub"])
        self.assertIn("active days", sm["pages"][0]["sub"])
        self.assertIn("agents", sm["pages"][0]["sub"])
        self.assertEqual(sm["pages"][1]["hero_unit"], "days active")
        self.assertTrue(sm["pages"][1]["hero_value"])
        p2_labels = [t["label"] for t in sm["pages"][1]["tiles"]]
        for need in ("LONGEST STREAK", "PEAK MONTH", "BUSIEST DAY", "SESSIONS", "ACTIVE MONTHS"):
            self.assertIn(need, p2_labels)
        self.assertNotIn("TOP MODEL", p2_labels)
        self.assertNotIn("PERSONA", p2_labels)
        self.assertNotIn("active days", sm["pages"][1]["sub"])
        self.assertEqual(len(v["card_chips"]), 4)
        # brag-first picture: list-price flex hero, basket flex and logged cost
        self.assertTrue(sm["money"].startswith("$"))
        self.assertEqual(sm["local"], "₹4.28 crore")
        self.assertIn("flat reference rate", sm["tagline"])
        self.assertIn("not a bill", sm["tagline"])
        labels = [t["label"] for t in sm["tiles"]]
        self.assertIn("THAT'S ABOUT", labels)
        self.assertIn("LOGGED COST", labels)
        self.assertNotIn("BUSIEST DAY", labels)
        self.assertEqual(X["reel"]["scenes"][-1]["data"]["sub2"], "₹4.28 crore at a flat $3/M, not a bill.")
        page, ids = render_html(d)
        self.assertIn('data-mode="clip"', page)
        self.assertIn('data-mode="picture"', page)
        self.assertIn("Share clip", page)
        self.assertIn("Go on,", page)
        self.assertIn("brag a little.", page)
        self.assertIn("share-sheet", page)
        self.assertNotIn('id="sharePager"', page)
        self.assertIn('id="shareArrows"', page)
        self.assertIn('id="sharePgPrev"', page)
        self.assertIn('id="sharePgNext"', page)
        self.assertNotIn("Where it went", page)
        self.assertIn("YEAR SUMMARY", page)
        self.assertIn("Your year in days", page)
        self.assertIn("no prompts, projects or titles", page)
        # the tray is just the segmented control + CTA + status; no chapter grid
        self.assertNotIn('id="reelChapters"', page)
        self.assertNotIn('id="cardChips"', page)
        self.assertNotIn('class="reel-foot"', page)
        # the summary picture data never carries project names or session titles
        blob = json.dumps(sm)
        for project in ("demoboy-main", "eve-github", "myvault-backend-main"):
            self.assertNotIn(project, blob)

    def test_summary_page1_renders_three_vertical_meta_stats(self):
        d = load_fixture("multitool")
        X = {}
        render_arcade.build_share(d, X)
        p1 = X["reel"]["summary"]["pages"][0]
        self.assertEqual(p1["meta"], ["5 agents", "540 sessions", "250 active days"])
        self.assertEqual(p1["sub"], "5 agents · 540 sessions · 250 active days")
        page, _ = render_html(d)
        self.assertIn("5 agents", page)
        self.assertIn("P.meta", page)

    def test_share_duration_follows_available_cards(self):
        codex = load_fixture("codex_only")
        X1 = {}
        v1 = render_arcade.build_share(codex, X1)["view"]
        self.assertEqual(v1["dur"], "12")   # still intro, tools, peak, model, persona, outro
        self.assertNotIn("LOGGED COST", [t["label"] for t in X1["reel"]["summary"]["tiles"]])


class DataContractTests(unittest.TestCase):
    def test_full_example_supports_all_sixteen_cards(self):
        d = load_fixture("full_example")
        # required top-level sections
        for key in ("meta", "totals", "months", "leaderboards", "days", "session_span", "subagents", "persona", "coverage"):
            self.assertIn(key, d, f"missing dataset section: {key}")
        t = d["totals"]
        self.assertGreater(t["tokens"], 0)
        self.assertEqual(len(t["by_tool"]), 3)
        self.assertIsNotNone(t.get("pricing"))
        self.assertIsNotNone(t.get("cost"))
        self.assertIsNotNone(t.get("breakdown_known_tools"))
        self.assertEqual(len(d["persona"]["traits"]), 8)
        self.assertIn("daily", d["subagents"])
        self.assertGreater(len(d["days"]), 100)
        # every builder produces a slide and the share payload is complete
        X = {}
        built = [fn(d, X) for fn in render_arcade.BUILDERS]
        self.assertEqual([b is not None for b in built], [True] * 16)
        self.assertEqual(len(built), 16)
        sm = X["reel"]["summary"]
        self.assertEqual(len(sm["tiles"]), 4)
        self.assertGreaterEqual(len(sm["tools"]), 1)
        self.assertTrue(sm["money"].startswith("$"))
        self.assertEqual(len(X["reel"]["scenes"]), 6)
        self.assertAlmostEqual(sum(sc["dur"] for sc in X["reel"]["scenes"]), 12.0, places=2)


class CurrencyPersonalizationTests(unittest.TestCase):
    INDIA_GEO = {"country": "IN", "country_source": "timezone", "timezone": "Asia/Kolkata",
                 "timezone_country": "IN", "locale_country": "US"}

    def test_locale_region_parsing(self):
        self.assertEqual(collect_any._extract_locale_region("en_IN.UTF-8"), "IN")
        self.assertEqual(collect_any._extract_locale_region("de_DE@euro"), "DE")
        self.assertEqual(collect_any._extract_locale_region("en-US"), "US")
        self.assertEqual(collect_any._extract_locale_region("en_US@rg=inzzzz"), "IN")
        self.assertIsNone(collect_any._extract_locale_region("C.UTF-8"))
        self.assertEqual(collect_any._locale_country_from_values(["C", "fr_FR.UTF-8"]), "FR")
        live = collect_any.detect_location()
        self.assertIn(live["country"], collect_any.COUNTRIES_CFG["countries"])
        self.assertIn(live["country_source"], ("timezone", "locale", "default"))

    def test_timezone_beats_locale_and_overrides_work(self):
        r = collect_any.resolve_currency({}, geo=self.INDIA_GEO)
        self.assertEqual((r["country"], r["currency_code"], r["currency_symbol"]), ("IN", "INR", "₹"))
        self.assertEqual(r["currency_source"], "timezone")
        self.assertAlmostEqual(r["currency_rate"], 92.18)
        self.assertEqual(r["currency_decimals"], 2)
        self.assertTrue(r["rates_as_of"])
        # locale fallback when the timezone is unknown
        geo = {"country": "DE", "country_source": "locale", "timezone": None,
               "timezone_country": None, "locale_country": "DE"}
        self.assertEqual(collect_any.resolve_currency({}, geo=geo)["currency_code"], "EUR")
        # explicit country beats auto; explicit currency beats country; explicit rate/symbol beat config
        self.assertEqual(collect_any.resolve_currency({"country": "DE"}, geo=self.INDIA_GEO)["currency_source"], "manual_country")
        jp = collect_any.resolve_currency({"currency_code": "jpy"}, geo=self.INDIA_GEO)
        self.assertEqual((jp["currency_code"], jp["currency_symbol"], jp["currency_rate"]), ("JPY", "¥", 155.0))
        self.assertEqual(jp["currency_decimals"], 0)
        over = collect_any.resolve_currency({"currency_rate": 90, "currency_symbol": "Rs "}, geo=self.INDIA_GEO)
        self.assertEqual((over["currency_code"], over["currency_symbol"], over["currency_rate"]), ("INR", "Rs ", 90.0))

    def test_usd_only_and_unknown_country(self):
        r = collect_any.resolve_currency({"no_auto_currency": True}, geo=self.INDIA_GEO)
        self.assertIsNone(r["currency_code"])
        self.assertIsNone(r["currency_rate"])
        self.assertEqual(r["currency_source"], "none")
        us = collect_any.resolve_currency({}, geo={"country": "US", "country_source": "timezone", "timezone": "America/New_York",
                                                   "timezone_country": "US", "locale_country": "US"})
        self.assertEqual((us["currency_code"], us["currency_rate"]), ("USD", 1.0))
        with self.assertRaises(ValueError):
            collect_any.resolve_currency({"country": "ZZ"}, geo=self.INDIA_GEO)

    def test_local_currency_formatting_and_usd_no_duplicate(self):
        txt, rate = render_arcade.local_currency(1_000_000, {"currency_code": "EUR", "currency_symbol": "€", "currency_rate": 0.92})
        self.assertEqual(txt, "€920,000.00")
        self.assertIn("0.92 EUR per USD", rate)
        self.assertIn("approx.", rate)
        self.assertEqual(render_arcade.local_currency(3_000, {"currency_code": "JPY", "currency_symbol": "¥", "currency_rate": 155})[0], "¥465,000")
        self.assertEqual(render_arcade.local_currency(30, {"currency_code": "INR", "currency_symbol": "₹", "currency_rate": 92.18})[0], "₹2,765.40")
        jpy, _ = render_arcade.local_currency(1_000_000, {"currency_code": "JPY", "currency_symbol": "¥", "currency_rate": 155})
        self.assertEqual(jpy, "¥155,000,000")
        inr, _ = render_arcade.local_currency(464_562, {"currency_code": "INR", "currency_symbol": "₹", "currency_rate": 92.18})
        self.assertTrue(inr.startswith("₹") and inr.endswith("crore"))
        self.assertEqual(render_arcade.local_currency(464_562, {"currency_code": "USD", "currency_symbol": "$", "currency_rate": 1})[0], None)
        self.assertEqual(render_arcade.local_currency(464_562, {})[0], None)

    def test_build_records_personalization_in_dataset(self):
        sessions = [{"ts": "2026-03-02T10:00:00Z", "tokens": 1200}]
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "mini.json"
            p.write_text(json.dumps({"tool": "acme", "label": "Acme Agent", "sessions": sessions}))
            settings = collect_any.resolve_currency({"country": "DE"}, geo=self.INDIA_GEO)
            d = collect_any.build(2026, [str(p)], settings, probe=False, builtins=False)
        pz = d["meta"]["personalization"]
        self.assertEqual((pz["country"], pz["currency_code"], pz["currency_source"]), ("DE", "EUR", "manual_country"))
        self.assertEqual((pz["timezone"], pz["locale_country"]), ("Asia/Kolkata", "US"))
        self.assertEqual(d["totals"]["pricing"]["currency_symbol"], "€")
        self.assertEqual(d["totals"]["pricing"]["country"], "DE")
        page, _ = render_html(d)
        self.assertIn("slide-price", page)
        self.assertIn("€", page)
        # price wording is explicitly a flat reference estimate, not a bill
        self.assertIn("Flat $3/M reference", page)
        self.assertIn("A $3/M estimate, not a bill", page)
        self.assertIn("Estimate, not an invoice", page)
        self.assertIn("flat reference, not a bill", page)
        self.assertNotIn("At API list price", page)
        self.assertNotIn("frontier API input list price", page)


class MusicTests(unittest.TestCase):
    def test_interaction_music_is_embedded_opt_in(self):
        page, ids = render_html(load_fixture("full_example"))
        self.assertIn('id="musicBtn"', page)
        self.assertIn('id="musicBtn"', page)
        self.assertIn('aria-pressed="false"', page)
        self.assertIn("Turn interaction music on", page)
        self.assertIn("enabled = false", page)  # off by default
        self.assertIn('id="bgMusic"', page)
        self.assertIn('preload="none"', page)
        self.assertIn('id="musicData"', page)
        self.assertIn("data:audio/mp4;base64,", page)
        self.assertIn("wrapped:recording", page)
        self.assertIn("wrapped:shared", page)
        self.assertIn("wrapped:done", page)
        self.assertIn("wrapped:tick", page)
        self.assertIn("wrapped:note", page)
        self.assertIn("wrapped:mode", page)
        self.assertIn("ai-agent-wrapped-music-muted", page)
        self.assertIn("localStorage.getItem(STORE_KEY)", page)
        self.assertLess(len(page.encode()), 2_500_000)
        # asset exists and is a real audio file
        mp3 = ROOT / "arcade_assets" / "interaction-music.m4a"
        self.assertTrue(mp3.exists())
        self.assertGreater(mp3.stat().st_size, 100_000)


class CollectorTests(unittest.TestCase):
    def test_connect_ro_handles_wal_mode_without_sidecars(self):
        with tempfile.TemporaryDirectory() as td:
            db = Path(td) / "state.sqlite"
            con = sqlite3.connect(str(db))
            con.execute("PRAGMA journal_mode=WAL")
            con.execute("CREATE TABLE threads (id TEXT)")
            con.executemany("INSERT INTO threads VALUES (?)", [("a",), ("b",)])
            con.commit(); con.close()
            for suffix in ("-wal", "-shm"):
                side = Path(str(db) + suffix)
                if side.exists():
                    side.unlink()
            ro = collect_any.legacy.connect_ro(db)
            try:
                self.assertEqual(ro.execute("SELECT COUNT(*) FROM threads").fetchone()[0], 2)
            finally:
                ro.close()

    def test_reader_failures_are_reported_not_silently_hidden(self):
        sessions = [{"ts": "2026-03-02T10:00:00Z", "tokens": 1200}]
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "mini.json"
            p.write_text(json.dumps({"tool": "acme", "label": "Acme Agent", "sessions": sessions}))
            empty = {"records": [], "sessions": {}, "month_data": {}, "meta": {}}
            with mock.patch.object(collect_any.legacy, "collect_claude", return_value=empty), \
                 mock.patch.object(collect_any.legacy, "collect_codex", side_effect=RuntimeError("boom")), \
                 mock.patch.object(collect_any.legacy, "collect_opencode", return_value=empty):
                d = collect_any.build(2026, [str(p)], {}, probe=False, builtins=True)
        errs = d["meta"].get("reader_errors") or []
        self.assertEqual([e["id"] for e in errs], ["codex"])
        self.assertEqual(errs[0]["error"], "RuntimeError")
        # dataset still renders with the tools that succeeded
        page, ids = render_html(d)
        self.assertIn("slide-cover", ids)
        self.assertIn("Acme Agent", page)

    def test_optional_player_name_is_trimmed_and_stored_for_leaderboard(self):
        sessions = [{"ts": "2026-03-02T10:00:00Z", "tokens": 1200}]
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "mini.json"
            p.write_text(json.dumps({"tool": "acme", "label": "Acme Agent", "sessions": sessions}))
            d = collect_any.build(2026, [str(p)], {"player_name": "  pixel_me  \n"}, probe=False, builtins=False)
            d2 = collect_any.build(2026, [str(p)], {"player_name": "   "}, probe=False, builtins=False)
            d3 = collect_any.build(2026, [str(p)], {"player_name": "Maya Lopez"}, probe=False, builtins=False)
        self.assertEqual(d["player"]["name"], "pixel_me")
        self.assertNotIn("player", d2)
        self.assertEqual(collect_any.clean_player_name("x" * 100), "x" * 32)
        home_meta = json.loads((ROOT / "data" / "fixtures" / "full_example.wrapped.json").read_text())
        self.assertNotIn("player", home_meta)
        page, ids = render_html(d)
        self.assertIn("slide-cover", ids)
        self.assertIn("hey, <b>Pixel_me</b>.", page)  # first name greets the cover
        page3, _ = render_html(d3)
        self.assertIn("hey, <b>Maya</b>.", page3)
        self.assertIn("\"name\":\"Maya\"", page3)  # clip intro + summary picture payload
        plain, _ = render_html(d2)
        self.assertIn("hey <b>there</b>.", plain)  # friendly fallback greeting when no name is set
        self.assertNotIn("hey, <b>", plain)

    def test_default_year_falls_back_to_latest_active_year(self):
        import datetime as _dt
        def fake_build(year, imports, settings, probe=True, builtins=True):
            tok = 500 if year == 2026 else (80 if year == 2027 else 0)
            return {"meta": {"year": year}, "totals": {"tokens": tok}}
        with mock.patch.object(collect_any, "build", side_effect=fake_build):
            # Jan 2027: current year has only a few days -> wrap 2026 instead
            d, y = collect_any.select_data_year(None, [], {}, True, True, now=_dt.datetime(2027, 1, 15, tzinfo=_dt.timezone.utc))
            self.assertEqual(y, 2026)
            self.assertEqual(d["meta"]["year_fallback_from"], 2027)
            # empty current year rolls back up to 3 years
            def only_2024(year, imports, settings, probe=True, builtins=True):
                return {"meta": {"year": year}, "totals": {"tokens": 900 if year == 2024 else 0}}
            with mock.patch.object(collect_any, "build", side_effect=only_2024):
                d2, y2 = collect_any.select_data_year(None, [], {}, True, True, now=_dt.datetime(2027, 6, 1, tzinfo=_dt.timezone.utc))
                self.assertEqual((y2, d2["meta"]["year"]), (2024, 2024))
            # explicit year is always honored
            d3, y3 = collect_any.select_data_year(2027, [], {}, True, True, now=_dt.datetime(2027, 1, 15, tzinfo=_dt.timezone.utc))
            self.assertEqual((y3, d3["totals"]["tokens"]), (2027, 80))

    def test_import_adapter_derives_capabilities(self):

        raw = {"tool": "acme", "label": "Acme", "sessions": [
            {"ts": "2026-02-01T10:00:00Z", "tokens": 1000, "model": "m1", "project": "p1", "cost_usd": 0.5,
             "input": 100, "output": 100, "cache_read": 800, "cache_write": 0, "duration_minutes": 30, "subagent": False},
            {"ts": "2026-02-02T10:00:00Z", "tokens": 3000, "model": "m2", "project": "p2", "cost_usd": 1.5,
             "input": 300, "output": 300, "cache_read": 2400, "cache_write": 0, "duration_minutes": 45, "subagent": True},
        ]}
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "acme.json"
            p.write_text(json.dumps(raw))
            d = collect_any.build(2026, [str(p)], {}, probe=False, builtins=False)
        t = d["totals"]
        self.assertEqual(t["tokens"], 4000)
        self.assertEqual(t["sessions"], 2)
        self.assertEqual(t["logged_cost_usd"], 2.0)
        self.assertEqual(t["by_tool"]["acme"]["breakdown"]["cache_read"], 3200)
        self.assertIsNotNone(d["subagents"])
        self.assertEqual(d["subagents"]["tool"], "acme")
        self.assertGreater(d["session_span"]["hours_union"], 1.0)
        self.assertEqual(d["meta"]["tools"], ["acme"])

    def test_empty_import_is_reported_not_rendered(self):
        raw = {"tool": "cursor", "label": "Cursor", "sessions": []}
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "empty.json"
            p.write_text(json.dumps(raw))
            d = collect_any.build(2026, [str(p)], {}, probe=False, builtins=False)
        self.assertEqual(d["totals"]["tokens"], 0)
        self.assertEqual(d["meta"]["detected"][0]["status"], "import_empty")


    def test_write_import_templates_creates_fillable_files_without_overwriting(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            wrapped = td / "wrapped.json"
            wrapped.write_text(json.dumps({"meta": {"year": 2025, "tools": ["claude_code"], "detected": [
                {"id": "cursor", "label": "Cursor", "status": "detected_no_usage"},
                {"id": "copilot", "label": "GitHub Copilot", "status": "detected_no_usage"},
                {"id": "claude_code", "label": "Claude Code", "status": "detected_no_usage"},
            ]}}))
            imp = td / "imports"
            res = collect_any.write_import_templates(out_path=wrapped, import_dir=imp)
            self.assertEqual(res["year"], 2025)
            self.assertEqual([Path(p).name for p in res["written"]], ["cursor.json", "copilot.json"])
            cursor = json.loads((imp / "cursor.json").read_text())
            self.assertEqual(cursor["tool"], "cursor")
            self.assertEqual(cursor["label"], "Cursor")
            self.assertEqual(cursor["sessions"], [])
            self.assertTrue(cursor["_example_session"]["ts"].startswith("2025-"))
            self.assertIn("_how_to_fill", cursor)
            self.assertTrue((imp / "copilot.json").exists())
            # editing then re-running keeps the existing template untouched
            cursor["sessions"].append({"ts": "2025-04-02T10:00:00Z", "tokens": 1000})
            (imp / "cursor.json").write_text(json.dumps(cursor))
            before = (imp / "cursor.json").read_text()
            res2 = collect_any.write_import_templates(out_path=wrapped, import_dir=imp)
            self.assertEqual(res2["written"], [])
            self.assertEqual(len(res2["skipped"]), 2)
            self.assertEqual((imp / "cursor.json").read_text(), before)
            # no detected gaps -> no directory or files created
            wrapped2 = td / "wrapped2.json"
            wrapped2.write_text(json.dumps({"meta": {"year": 2025, "tools": ["claude_code"], "detected": []}}))
            res3 = collect_any.write_import_templates(out_path=wrapped2, import_dir=td / "imports2")
            self.assertEqual(res3["written"], [])
            self.assertFalse((td / "imports2").exists())

    def test_write_import_templates_reads_missing_wrapped_by_probing(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            with mock.patch.object(collect_any, "probe_cursor", return_value={"id": "cursor", "label": "Cursor", "status": "detected_no_usage"}), \
                 mock.patch.object(collect_any, "probe_copilot", return_value=None), \
                 mock.patch.object(collect_any, "probe_other_tools", return_value=[]):
                res = collect_any.write_import_templates(out_path=td / "missing.json", import_dir=td / "imports", year=2024)
            self.assertEqual([Path(p).name for p in res["written"]], ["cursor.json"])
            cur = json.loads((td / "imports" / "cursor.json").read_text())
            self.assertTrue(cur["_example_session"]["ts"].startswith("2024-"))


class AuditEdgeCaseTests(unittest.TestCase):
    def _build_import(self, raws, year=2026, settings=None):
        with tempfile.TemporaryDirectory() as td:
            paths = []
            for i, raw in enumerate(raws):
                p = Path(td) / f"imp{i}.json"
                p.write_text(json.dumps(raw))
                paths.append(str(p))
            return collect_any.build(year, paths, settings or {}, probe=False, builtins=False)

    def test_zero_token_records_do_not_create_active_days_or_tools(self):
        d = self._build_import([
            {"tool": "acme", "label": "Acme", "sessions": [
                {"ts": "2026-06-15T12:00:00Z", "tokens": 1000},
                {"ts": "2026-06-20T12:00:00Z", "tokens": 0},
            ]},
            {"tool": "idle", "label": "Idle Tool", "sessions": [
                {"ts": "2026-07-01T12:00:00Z", "tokens": 0},
            ]},
        ])
        self.assertEqual(d["meta"]["tools"], ["acme"])
        self.assertEqual(d["totals"]["active_days"], 1)
        self.assertEqual(list(d["days"]), ["2026-06-15"])
        self.assertEqual(d["totals"]["by_tool"]["acme"]["active_sessions"], 1)
        self.assertEqual(d["totals"]["by_tool"]["acme"]["sessions"], 1)
        self.assertEqual(d["totals"]["sessions"], sum(v["sessions"] for v in d["totals"]["by_tool"].values()))
        self.assertEqual(d["totals"]["sessions"], 1)
        self.assertEqual(d["totals"]["tokens"], 1000)
        self.assertEqual(d["meta"]["detected"][0]["id"], "idle")
        self.assertEqual(d["meta"]["detected"][0]["status"], "import_empty")

    def test_import_same_id_merges_cost_breakdown_and_span(self):
        builtin_raw = {"tool": "codex", "label": "Codex", "sessions": [
            {"ts": "2026-02-01T10:00:00Z", "tokens": 1000, "model": "m1", "project": "p1"}]}
        builtin = collect_any.normalize_import(builtin_raw, 0, 2026)
        builtin["source"] = "custom_builtin"  # avoids touching real local ledgers in span lookup
        builtin["_note"] = "built-in note"
        imp = {"tool": "codex", "label": "Codex", "sessions": [
            {"ts": "2026-02-02T10:00:00Z", "tokens": 2000, "model": "m2", "project": "p2", "cost_usd": 1.25,
             "input": 100, "output": 100, "cache_read": 1800, "cache_write": 0, "duration_minutes": 30}]}
        with tempfile.TemporaryDirectory() as td:
            ip = Path(td) / "codex_extra.json"; ip.write_text(json.dumps(imp))
            with mock.patch.object(collect_any, "collect_builtins", return_value=[builtin]):
                d = collect_any.build(2026, [str(ip)], {}, probe=False, builtins=True)
        t = d["totals"]
        self.assertEqual(t["tokens"], 3000)
        self.assertEqual(t["sessions"], 2)
        self.assertEqual(t["logged_cost_usd"], 1.25)
        self.assertEqual(t["by_tool"]["codex"]["breakdown"]["cache_read"], 1800)
        self.assertAlmostEqual(d["session_span"]["hours_union"], 0.5, places=1)
        self.assertIn("imported usage export", " ".join(d["coverage"]["notes"]))

    def test_imported_labels_and_projects_are_html_escaped_in_persona_copy(self):
        d = self._build_import([{"tool": "evil", "label": "<img src=x onerror=alert(1)>", "color": "red;position:fixed", "sessions": [
            {"ts": "2026-06-15T12:00:00Z", "tokens": 100000, "model": "m", "project": "<script>alert(2)</script>",
             "input": 100, "output": 100, "cache_read": 99800, "duration_minutes": 30}]}])
        copies = " ".join(tr["copy"] for tr in d["persona"]["traits"])
        self.assertNotIn("<img", copies)
        self.assertNotIn("<script>", copies)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", copies)
        self.assertIn("&lt;script&gt;alert(2)&lt;/script&gt;", copies)
        self.assertTrue(d["totals"]["by_tool"]["evil"]["color"].startswith("#"))
        page, _ = render_html(d)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt; is the only tool", page)

    def test_single_project_share_uses_actual_share_not_100(self):
        d = self._build_import([{"tool": "acme", "label": "Acme", "sessions": [
            {"ts": "2026-06-15T12:00:00Z", "tokens": 900, "project": "app"},
            {"ts": "2026-06-16T12:00:00Z", "tokens": 100},
        ]}])
        X = {}
        proj = render_arcade.build_topprojects(d, X)
        self.assertIn("90%", proj["view"]["head_html"])
        self.assertNotIn("100%", proj["view"]["head_html"])
        hb = [tr for tr in d["persona"]["traits"] if tr["id"] == "homebody"]
        self.assertTrue(hb)
        self.assertIn("90%", hb[0]["copy"])
        self.assertNotIn("100%", hb[0]["copy"])

    def test_singular_session_grammar(self):
        d = self._build_import([{"tool": "acme", "label": "Acme", "sessions": [
            {"ts": "2026-06-15T12:00:00Z", "tokens": 1000}]}])
        X = {}
        render_arcade.build_share(d, X)
        self.assertIn("1 session", X["reel"]["summary"]["sub"])
        page, _ = render_html(d)
        self.assertNotIn("1 sessions", page)
        self.assertIn("1 session", page)

    def test_session_span_respects_requested_year(self):
        with tempfile.TemporaryDirectory() as td:
            db = Path(td) / "state.sqlite"
            con = sqlite3.connect(db)
            con.execute("CREATE TABLE threads (id TEXT, created_at REAL, updated_at REAL, tokens_used INTEGER)")
            y25 = dt.datetime(2025, 12, 31, 22, 0, tzinfo=dt.timezone.utc).timestamp()
            y26 = dt.datetime(2026, 6, 1, 10, 0, tzinfo=dt.timezone.utc).timestamp()
            con.executemany("INSERT INTO threads VALUES (?,?,?,?)", [
                ("old", y25, y25 + 3600, 100), ("new", y26, y26 + 7200, 200)])
            con.commit(); con.close()
            with mock.patch.object(collect_any.legacy, "CODEX_DB", db), \
                 mock.patch.object(collect_any.legacy, "OPENCODE_DB", Path(td) / "missing.db"), \
                 mock.patch.object(collect_any.legacy, "CLAUDE_DIR", Path(td) / "missing_claude"):
                span26 = collect_any.legacy.collect_session_span(year=2026)
                span_all = collect_any.legacy.collect_session_span()
        self.assertEqual(span26["sessions_counted"]["codex"], 1)
        self.assertAlmostEqual(span26["hours_union"], 2.0, places=1)
        self.assertEqual(span_all["sessions_counted"]["codex"], 2)
        self.assertAlmostEqual(span_all["hours_union"], 3.0, places=1)


    def test_sync_days_export(self):
        d = self._build_import([{"tool": "acme", "label": "Acme", "sessions": [
            {"ts": "2026-06-15T12:00:00Z", "tokens": 900, "project": "app"},
            {"ts": "2026-06-16T12:00:00Z", "tokens": 100}]}])
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "wrapped.json"; out.write_text("{}")
            target = collect_any.sync_days_export(d, out)
            payload = json.loads(target.read_text())
        self.assertEqual(target.name, "days.json")
        self.assertEqual(payload["days"]["2026-06-15"], {"tokens": 900, "acme": 900})
        self.assertEqual(payload["meta"]["days_recorded"], 2)
        self.assertEqual(payload["meta"]["total_tokens"], 1000)


class StructureTests(unittest.TestCase):
    """The point of this pass: markup lives in templates, copy/rules in config, no personal data anywhere."""

    def test_renderer_contains_no_html_markup(self):
        src = (ROOT / "render_arcade.py").read_text()
        for token in ("<section", "<div", "<button", "<svg", "<span"):
            self.assertNotIn(token, src, f"markup leaked back into render_arcade.py: {token}")

    def test_templates_exist_for_every_builder(self):
        templates = {p.stem for p in (ROOT / "templates" / "arcade" / "slides").glob("*.html")}
        expected = {"cover", "odometer", "timemachine", "firstprompt", "lifeline", "hours", "relay", "topprojects",
                    "receipts", "chat", "iceberg", "price", "corp", "persona", "ending", "share"}
        self.assertEqual(templates, expected)
        self.assertTrue((ROOT / "templates" / "arcade" / "page.html").exists())
        self.assertTrue((ROOT / "templates" / "arcade" / "empty.html").exists())

    def test_no_personal_data_or_tool_names_in_content_layer(self):
        files = [ROOT / "render_arcade.py"]
        files += sorted((ROOT / "templates" / "arcade").rglob("*.html"))
        files += [ROOT / "arcade_assets" / n for n in ("arcade.css", "core_cards.js", "reel.js", "music.js", "_base_nav.js", "_base_star.js", "_base_sunset.js", "_base_hourglass.js", "_base_ice.js")]
        files += [ROOT / "config" / n for n in ("arcade.json", "timemachine.json", "persona_traits.json", "chat_copy.json")]
        forbidden = re.compile(r"DemoBoy|demoboy|myvault|eve-github|ashley|Kalnick|154\.59|2,737|8\.91B|gpt-5\.5|92\.18|43\.05|₹|\bOpenCode\b|\bClaude Code\b|\bCodex\b|\bCursor\b|\bCopilot\b|\bWindsurf\b|\bCline\b|\bAider\b|\bGemini\b|\bAmp\b|2026|2027")
        offenders = []
        for f in files:
            text = f.read_text()
            if f.suffix == ".css":
                text = "\n".join(line for line in text.splitlines() if not line.startswith("@font-face"))
            for m in forbidden.finditer(text):
                offenders.append(f"{f.relative_to(ROOT)}: {m.group(0)}")
        self.assertEqual(offenders, [], "hardcoded personal/tool data found in the content layer")

    def test_tool_registry_is_the_only_tool_metadata_source(self):
        reg = json.loads((ROOT / "config" / "tool_registry.json").read_text())
        for tid, meta in reg["tools"].items():
            for k in ("label", "color", "command", "noun", "avatar"):
                self.assertIn(k, meta, f"{tid} missing {k}")
        self.assertGreaterEqual(len(reg["palette"]), 6)


class WebsiteTests(unittest.TestCase):
    def test_site_is_built_from_template_and_embeds_exact_prompt(self):
        built = (ROOT / "index.html").read_text()
        self.assertEqual(build_site.render_site(), built, "index.html is stale; run python3 build_site.py")
        m = re.search(r'<pre[^>]*id="promptText"[^>]*>(.*?)</pre>', built, re.S)
        self.assertIsNotNone(m)
        embedded = html_lib.unescape(m.group(1)).strip()
        self.assertEqual(embedded, (ROOT / "prompt.txt").read_text().strip())
        self.assertGreaterEqual(built.count('class="copy-btn js-copy"'), 3)
        self.assertIn('class="prompt-card"', built)
        self.assertIn("How it works.", built)
        self.assertIn("MCP_PLAN.md", built)
        self.assertIn("builds/multitool.html", built)
        self.assertIn("mcp_server.py", built)
        self.assertIn('id="clientConfig"', built)
        self.assertIn('data-client="cursor"', built)
        self.assertIn("js-copy-config", built)
        self.assertIn('rel="noopener"', built)
        # Sample-deck preview is the 440x880 wrapped screen only (no side background).
        self.assertIn("aspect-ratio:440/880", built)
        self.assertIn("width:440px;height:880px", built)
        self.assertIn("(w / 440).toFixed(4)", built)
        self.assertNotIn("aspect-ratio:760/880", built)
        # Stacked mobile/tablet layout keeps the sample deck the same width as the prompt card.
        self.assertNotIn(".viewport{max-width:360px;margin:0 auto;width:100%}", built)
        self.assertIn("@media (max-width:920px){\n  .showcase-grid{grid-template-columns:1fr}\n  .prompt-pre{max-height:300px}\n  .viewport{width:100%}", built)

    def test_site_is_self_contained_with_existing_local_links(self):
        built = (ROOT / "index.html").read_text()
        self.assertIsNone(re.search(r'(?:src|href)="https?://', built), "site must not load external assets")
        self.assertNotIn("@import", built)
        self.assertNotIn("<script src=", built)
        for rel in ("builds/multitool.html", "MCP_PLAN.md", "README.md", "leaderboard.html"):
            self.assertTrue((ROOT / rel).exists(), f"broken local link: {rel}")
        self.assertIn("<main id=\"main\">", built)
        self.assertIn('class="skip"', built)

    def test_leaderboard_is_built_self_contained_and_in_sync(self):
        built = (ROOT / "leaderboard.html").read_text()
        self.assertEqual(build_site.render_leaderboard(), built, "leaderboard.html is stale; run python3 build_site.py")
        board = json.loads((ROOT / "data" / "leaderboard.json").read_text())
        self.assertTrue(board["entries"])
        for entry in board["entries"][:3]:
            self.assertIn(entry["name"], built)
        for needle in ('id="podium"', 'id="boardList"', 'id="dropZone"', 'id="wrappedFile"', 'id="playerName"', 'data-filter="Codex"', 'id="lbMeta"', "<main id=\"main\">",
                       "X username (optional)", ".x-name", "xNameHtml", "normXHandle", "https://x.com/"):
            self.assertIn(needle, built)
        # optional X handles become safe external profile links; empty/invalid handles do not
        e = build_site.format_entry({"name": "Maya", "tokens": 1234, "x_handle": "@maya_99"}, 1)
        self.assertEqual((e["x_handle"], e["x_url"]), ("maya_99", "https://x.com/maya_99"))
        bad = build_site.format_entry({"name": "Maya", "tokens": 1234, "x_handle": "bad handle!"}, 1)
        self.assertEqual((bad["x_handle"], bad["x_url"]), ("", ""))
        self.assertEqual(build_site.clean_x_handle("@@ok_1"), "ok_1")
        self.assertEqual(build_site.clean_x_handle("x" * 16), "")
        self.assertIsNone(re.search(r'(?:src|href)="https?://', built), "leaderboard must not load external assets")
        self.assertNotIn("<script src=", built)
        for rel in ("index.html", "builds/multitool.html", "MCP_PLAN.md"):
            self.assertIn(rel, built)
            self.assertTrue((ROOT / rel).exists(), f"broken local link: {rel}")

    def test_404_is_built_self_contained_and_in_sync(self):
        built = (ROOT / "404.html").read_text()
        self.assertEqual(build_site.render_404(), built, "404.html is stale; run python3 build_site.py")
        self.assertIn('href="/"', built)
        self.assertIn('href="/leaderboard"', built)
        self.assertIn("Wrong slide.", built)
        self.assertIsNone(re.search(r'(?:src|href)="https?://', built), "404 must not load external assets")
        for rel in ("site.webmanifest", "assets/apple-touch-icon.png", "assets/icon-192.png", "assets/icon-512.png"):
            self.assertTrue((ROOT / rel).exists(), f"missing asset: {rel}")


if __name__ == "__main__":
    unittest.main()
