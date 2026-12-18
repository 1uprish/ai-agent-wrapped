#!/usr/bin/env python3
"""Tests for the local wrapped-mcp stdio server (legacy + modern MCP protocol)."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "mcp_server.py"
PROMPT = (ROOT / "prompt.txt").read_text().strip()

MODERN_META = {"io.modelcontextprotocol/protocolVersion": "2026-07-28",
               "io.modelcontextprotocol/clientInfo": {"name": "wrapped-tests", "version": "1.0"},
               "io.modelcontextprotocol/clientCapabilities": {}}


class MCPProc:
    def __init__(self):
        self.proc = subprocess.Popen(
            [sys.executable, str(SERVER)], cwd=str(ROOT),
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            text=True, bufsize=1, env={**os.environ, "WRAPPED_NO_OPEN": "1"},
        )
        self._id = 0

    def next_id(self):
        self._id += 1
        return self._id

    def notify(self, method, params=None):
        msg = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            msg["params"] = params
        self.proc.stdin.write(json.dumps(msg) + "\n")
        self.proc.stdin.flush()

    def raw(self, line, expect=True):
        self.proc.stdin.write(line + "\n")
        self.proc.stdin.flush()
        if not expect:
            return None
        out = self.proc.stdout.readline()
        if not out:
            err = self.proc.stderr.read()
            raise AssertionError(f"server produced no response; stderr={err[:500]}")
        return json.loads(out)

    def request(self, method, params=None, msg_id=None):
        msg_id = self.next_id() if msg_id is None else msg_id
        msg = {"jsonrpc": "2.0", "id": msg_id, "method": method}
        if params is not None:
            msg["params"] = params
        self.proc.stdin.write(json.dumps(msg) + "\n")
        self.proc.stdin.flush()
        out = self.proc.stdout.readline()
        if not out:
            err = self.proc.stderr.read()
            raise AssertionError(f"server produced no response; stderr={err[:500]}")
        return json.loads(out)

    def tool(self, name, arguments=None, modern=False):
        params = {"name": name, "arguments": arguments or {}}
        if modern:
            params["_meta"] = dict(MODERN_META)
        return self.request("tools/call", params)

    def close(self):
        try:
            if self.proc.stdin:
                self.proc.stdin.close()
        except Exception:
            pass
        try:
            self.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait(timeout=5)
        err = self.proc.stderr.read() if self.proc.stderr else ""
        if self.proc.stdout:
            self.proc.stdout.close()
        if self.proc.stderr:
            self.proc.stderr.close()
        return err


def payload_of(resp):
    """Unwrap a JSON-RPC response or a tool result → structuredContent or parsed text JSON."""
    res = resp["result"] if isinstance(resp.get("result"), dict) else resp
    if isinstance(res.get("structuredContent"), dict):
        return res["structuredContent"]
    text = (res.get("content") or [{}])[0].get("text", "{}")
    return json.loads(text)


class LegacyProtocolTests(unittest.TestCase):
    def setUp(self):
        self.p = MCPProc()

    def tearDown(self):
        self.p.close()

    def test_initialize_ping_tools_resources_and_prompt(self):
        init = self.p.request("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}})
        r = init["result"]
        self.assertEqual(r["protocolVersion"], "2025-06-18")
        self.assertEqual(r["serverInfo"]["name"], "wrapped")
        self.assertIn("tools", r["capabilities"])
        self.p.notify("notifications/initialized")

        self.assertEqual(self.p.request("ping")["result"], {})

        names = [t["name"] for t in self.p.request("tools/list", {})["result"]["tools"]]
        self.assertEqual(names, ["get_wrapped_prompt", "collect_wrapped_usage", "render_wrapped_deck", "generate_wrapped"])
        tools = self.p.request("tools/list", {})["result"]["tools"]
        for t in tools:
            self.assertEqual(t["inputSchema"]["type"], "object")
            self.assertFalse(t["inputSchema"].get("additionalProperties", True), t["name"])

        resources = [r["uri"] for r in self.p.request("resources/list", {})["result"]["resources"]]
        self.assertEqual(resources, ["wrapped://prompt", "wrapped://latest/summary"])
        prompt_res = self.p.request("resources/read", {"uri": "wrapped://prompt"})["result"]
        self.assertEqual(prompt_res["contents"][0]["text"], PROMPT)
        missing = self.p.request("resources/read", {"uri": "wrapped://nope"})
        self.assertEqual(missing["error"]["code"], -32002)

        # invalid version requested by legacy client → server replies with a legacy version it supports
        init2 = self.p.request("initialize", {"protocolVersion": "1900-01-01", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}})
        self.assertEqual(init2["result"]["protocolVersion"], "2025-11-25")

        # unknown method / tool
        self.assertEqual(self.p.request("no/such/method")["error"]["code"], -32601)
        self.assertEqual(self.p.request("tools/call", {"name": "nope", "arguments": {}})["error"]["code"], -32602)

    def test_get_prompt_tool_and_invalid_inputs(self):
        self.p.request("initialize", {"protocolVersion": "2025-06-18"})
        self.p.notify("notifications/initialized")
        resp = self.p.tool("get_wrapped_prompt")
        res = resp["result"]
        self.assertFalse(res["isError"])
        self.assertEqual(res["content"][0]["text"], PROMPT)
        self.assertEqual(res["structuredContent"]["chars"], len(PROMPT))
        self.assertEqual(res["structuredContent"]["text"], PROMPT)

        with_args = self.p.tool("get_wrapped_prompt", {"year": 2026, "country": "in", "currency_code": "INR"})
        text = with_args["result"]["content"][0]["text"]
        self.assertTrue(text.startswith(PROMPT))
        self.assertIn("year = 2026", text)
        self.assertIn("country = IN", text)
        self.assertIn("currency_code = INR", text)

        bad = self.p.tool("get_wrapped_prompt", {"country": "INDIA"})
        self.assertTrue(bad["result"]["isError"])
        self.assertIn("2-letter", bad["result"]["content"][0]["text"])

        bad_args = self.p.request("tools/call", {"name": "get_wrapped_prompt", "arguments": ["nope"]})
        self.assertTrue(bad_args["result"]["isError"])

        # malformed JSON line → JSON-RPC parse error, server keeps running
        parse_err = self.p.raw("{not json")
        self.assertEqual(parse_err["error"]["code"], -32700)
        self.assertEqual(self.p.request("ping")["result"], {})


class ModernProtocolTests(unittest.TestCase):
    def setUp(self):
        self.p = MCPProc()

    def tearDown(self):
        self.p.close()

    def test_discover_versions_modern_tools_and_resources(self):
        meta = dict(MODERN_META)
        disc = self.p.request("server/discover", {"_meta": meta})["result"]
        self.assertEqual(disc["resultType"], "complete")
        self.assertEqual(disc["supportedVersions"][0], "2026-07-28")
        self.assertIn("2025-06-18", disc["supportedVersions"])
        self.assertEqual(disc["capabilities"]["tools"], {})
        self.assertEqual(disc["_meta"]["io.modelcontextprotocol/serverInfo"]["name"], "wrapped")

        # probe without _meta still returns a DiscoverResult (dual-era stdio probe)
        disc2 = self.p.request("server/discover", {})["result"]
        self.assertIn("supportedVersions", disc2)

        # unsupported modern version → -32022 with supported list
        bad_meta = {"io.modelcontextprotocol/protocolVersion": "1900-01-01"}
        bad = self.p.request("tools/list", {"_meta": bad_meta})
        self.assertEqual(bad["error"]["code"], -32022)
        self.assertIn("2026-07-28", bad["error"]["data"]["supported"])
        self.assertEqual(bad["error"]["data"]["requested"], "1900-01-01")

        tl = self.p.request("tools/list", {"_meta": meta})
        self.assertEqual(tl["result"]["resultType"], "complete")
        self.assertEqual(len(tl["result"]["tools"]), 4)

        tc = self.p.tool("get_wrapped_prompt", modern=True)
        res = tc["result"]
        self.assertEqual(res["resultType"], "complete")
        self.assertEqual(res["content"][0]["text"], PROMPT)
        self.assertEqual(res["structuredContent"]["text"], PROMPT)
        self.assertFalse(res["isError"])

        rl = self.p.request("resources/list", {"_meta": meta})["result"]
        self.assertEqual(rl["resultType"], "complete")
        rr = self.p.request("resources/read", {"uri": "wrapped://prompt", "_meta": meta})["result"]
        self.assertEqual(rr["resultType"], "complete")
        self.assertEqual(rr["contents"][0]["text"], PROMPT)


class GenerateAndSafetyTests(unittest.TestCase):
    def setUp(self):
        self.p = MCPProc()
        self.p.request("initialize", {"protocolVersion": "2025-06-18"})
        self.p.notify("notifications/initialized")
        self.tmp = tempfile.TemporaryDirectory(dir=str(ROOT))
        self.tmp_rel = Path(self.tmp.name).resolve().relative_to(ROOT.resolve()).as_posix()

    def tearDown(self):
        self.p.close()
        self.tmp.cleanup()

    def _write_import(self):
        raw = {"tool": "acme", "label": "Acme Agent", "sessions": [
            {"ts": "2026-02-01T10:00:00Z", "tokens": 1000, "model": "acme-1", "project": "SECRET_PROJECT_XYZ",
             "title": "SECRET_TITLE_XYZ", "cost_usd": 0.5, "duration_minutes": 30},
            {"ts": "2026-02-02T10:00:00Z", "tokens": 3000, "model": "acme-2", "project": "SECRET_PROJECT_XYZ",
             "title": "SECRET_TITLE_XYZ", "cost_usd": 1.5, "duration_minutes": 45},
        ]}
        p = Path(self.tmp.name) / "acme.json"
        p.write_text(json.dumps(raw))
        return f"{self.tmp_rel}/acme.json"

    def test_generate_from_fixture_import_is_private_and_writes_files(self):
        imp = self._write_import()
        data_out = f"{self.tmp_rel}/wrapped.json"
        deck_out = f"{self.tmp_rel}/deck.html"
        resp = self.p.tool("generate_wrapped", {
            "year": 2026, "imports": [imp], "use_builtins": False, "use_probes": False,
            "use_auto_imports": False, "no_auto_currency": True, "country": "US",
            "player_name": "Neo Tester",
            "out": data_out, "deck_out": deck_out,
        })
        res = resp["result"]
        self.assertFalse(res["isError"], res.get("content"))
        summary = payload_of(resp)
        self.assertTrue(summary["ok"])
        self.assertFalse(summary["empty"])
        self.assertEqual(summary["year"], 2026)
        self.assertEqual(summary["tokens"], 4000)
        self.assertEqual(summary["sessions"], 2)
        self.assertEqual(summary["tools"], ["Acme Agent"])
        self.assertEqual(summary["player_name"], "Neo Tester")
        self.assertEqual(json.loads((ROOT / data_out).read_text())["player"]["name"], "Neo Tester")
        self.assertGreater(summary["slides"], 0)
        self.assertIn("slide-cover", summary["cards"])
        self.assertEqual(summary["data"], data_out)
        self.assertEqual(summary["deck"], deck_out)
        self.assertEqual(summary["deck"], payload_of(resp)["deck"])
        self.assertFalse(summary["opened"])   # WRAPPED_NO_OPEN=1 in tests skips the browser launch

        # files written + days.json beside dataset
        self.assertTrue((ROOT / data_out).is_file())
        self.assertTrue((ROOT / deck_out).is_file())
        self.assertTrue((Path(self.tmp.name) / "days.json").is_file())
        deck = (ROOT / deck_out).read_text()
        self.assertIn('<section class="slide"', deck)
        self.assertIn("Acme Agent", deck)
        # privacy: summary / protocol response must not contain project or title strings
        blob = json.dumps(res)
        self.assertNotIn("SECRET_PROJECT_XYZ", blob)
        self.assertNotIn("SECRET_TITLE_XYZ", blob)

        # resources/read reflects the latest summary
        read = self.p.request("resources/read", {"uri": "wrapped://latest/summary"})["result"]
        latest = json.loads(read["contents"][0]["text"])
        self.assertEqual(latest["tokens"], 4000)
        self.assertEqual(latest["deck"], deck_out)

        # render_wrapped_deck with custom out works on the generated dataset
        deck2 = f"{self.tmp_rel}/deck2.html"
        rr = self.p.tool("render_wrapped_deck", {"data": data_out, "out": deck2})["result"]
        self.assertFalse(rr["isError"])
        self.assertTrue((ROOT / deck2).is_file())
        self.assertEqual(payload_of(rr)["slides"], summary["slides"])

    def test_empty_ledgers_return_honest_empty_state(self):
        resp = self.p.tool("generate_wrapped", {
            "year": 2026, "use_builtins": False, "use_probes": False, "use_auto_imports": False,
            "no_auto_currency": True, "out": f"{self.tmp_rel}/empty.json", "deck_out": f"{self.tmp_rel}/empty.html",
        })
        res = resp["result"]
        self.assertFalse(res["isError"])
        s = payload_of(resp)
        self.assertTrue(s["ok"])
        self.assertTrue(s["empty"])
        self.assertEqual(s["tokens"], 0)
        self.assertEqual(s["slides"], 0)
        self.assertIn("No local token ledgers found", s["message"])
        self.assertIn("No local token ledger found yet.", (ROOT / self.tmp_rel / "empty.html").read_text())

    def test_path_jail_and_tool_errors(self):
        # rejected calls must be side-effect free: never overwrite existing wrapped data
        guarded = [ROOT / "data" / "wrapped.json", ROOT / "data" / "days.json"]
        before = {p: (p.read_bytes() if p.exists() else None) for p in guarded}
        # path traversal / outside-root paths are rejected with isError
        for tool, args in [
            ("render_wrapped_deck", {"out": "../../tmp/evil.html"}),
            ("collect_wrapped_usage", {"out": "/tmp/evil-wrapped.json", "use_builtins": False, "use_probes": False, "use_auto_imports": False}),
            ("generate_wrapped", {"deck_out": "../evil.html", "use_builtins": False, "use_probes": False, "use_auto_imports": False}),
        ]:
            r = self.p.tool(tool, args)["result"]
            self.assertTrue(r["isError"], tool)
            self.assertIn("inside the project folder", r["content"][0]["text"])
        self.assertFalse((ROOT.parent / "tmp" / "evil.html").exists())
        for p, snapshot in before.items():
            self.assertEqual(p.read_bytes() if p.exists() else None, snapshot, f"rejected tool call modified {p.name}")

        # missing import / missing dataset are tool errors, not crashes
        r = self.p.tool("generate_wrapped", {"imports": ["does/not/exist.json"], "use_builtins": False, "use_probes": False, "use_auto_imports": False})["result"]
        self.assertTrue(r["isError"])
        r = self.p.tool("render_wrapped_deck", {"data": "data/not-there.json"})["result"]
        self.assertTrue(r["isError"])
        # invalid country / currency rate
        r = self.p.tool("collect_wrapped_usage", {"country": "ZZ", "use_builtins": False, "use_probes": False, "use_auto_imports": False})["result"]
        self.assertTrue(r["isError"])
        r = self.p.tool("collect_wrapped_usage", {"currency_rate": -1, "use_builtins": False, "use_probes": False, "use_auto_imports": False})["result"]
        self.assertTrue(r["isError"])
        self.assertEqual(self.p.request("ping")["result"], {})


class OpenWrappedTests(unittest.TestCase):
    def test_prompt_uses_external_browser_helper(self):
        self.assertIn("python3 open_wrapped.py arcade-wrapped.html", PROMPT)
        self.assertIn("not in your in-app preview pane or coding-app browser", PROMPT)
        # fully autonomous prompt: no questions, no waiting for consent/confirmation
        self.assertIn("ALWAYS refresh it before running even when collect_any.py is already present", PROMPT)
        self.assertIn("stale cached copy", PROMPT)
        self.assertIn("Do NOT ask me anything", PROMPT)
        self.assertIn("ALWAYS include a clickable link to arcade-wrapped.html", PROMPT)
        self.assertNotIn("CONSENT FIRST", PROMPT)
        self.assertNotIn("CONFIRM BEFORE BUILDING", PROMPT)
        self.assertNotIn("Question:", PROMPT)
        self.assertNotIn("Options:", PROMPT)

    def test_dry_run_and_missing_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            deck = Path(tmp) / "deck.html"
            deck.write_text("<!doctype html><title>deck</title>")
            r = subprocess.run([sys.executable, str(ROOT / "open_wrapped.py"), str(deck), "--dry-run"], capture_output=True, text=True, timeout=10)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue(r.stdout.strip())
            missing = subprocess.run([sys.executable, str(ROOT / "open_wrapped.py"), str(Path(tmp) / "nope.html"), "--dry-run"], capture_output=True, text=True, timeout=10)
            self.assertEqual(missing.returncode, 1)
            self.assertIn("Deck not found", missing.stderr)

    def test_command_attempts_for_platforms(self):
        with tempfile.TemporaryDirectory() as tmp:
            deck = Path(tmp) / "deck.html"
            deck.write_text("<!doctype html>")
            for system in ("Darwin", "Windows"):
                r = subprocess.run([sys.executable, "-c",
                    "import sys; sys.path.insert(0, %r); import open_wrapped; "
                    "from pathlib import Path; "
                    "print(open_wrapped.command_attempts(Path(%r), system=%r))"
                    % (str(ROOT), str(deck), system)], capture_output=True, text=True, timeout=10)
                self.assertEqual(r.returncode, 0, r.stderr)
                self.assertTrue(r.stdout.strip() not in ("", "[]"), f"no launch command for {system}")


class ConfigAndGuardTests(unittest.TestCase):
    def test_print_config_all_clients(self):
        for client, needle in [("claude-code", "claude mcp add wrapped -- python3"),
                               ("codex", "[mcp_servers.wrapped]"),
                               ("opencode", '"mcp"'),
                               ("cursor", '"mcpServers"'),
                               ("claude-desktop", '"mcpServers"'),
                               ("windsurf", '"mcpServers"'),
                               ("cline", '"mcpServers"'),
                               ("gemini-cli", '"mcpServers"'),
                               ("vscode", '"servers"'),
                               ("zed", '"context_servers"')]:
            r = subprocess.run([sys.executable, str(SERVER), "--print-config", client], cwd=str(ROOT), capture_output=True, text=True, timeout=10)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn(needle, r.stdout)
            self.assertIn("mcp_server.py", r.stdout)
            self.assertEqual(r.stderr, "")
        if_client = json.loads(subprocess.run([sys.executable, str(SERVER), "--print-config", "cursor"], cwd=str(ROOT), capture_output=True, text=True, timeout=10).stdout)
        self.assertEqual(if_client["mcpServers"]["wrapped"]["command"], "python3")
        self.assertTrue(if_client["mcpServers"]["wrapped"]["args"][0].endswith("mcp_server.py"))
        oc = json.loads(subprocess.run([sys.executable, str(SERVER), "--print-config", "opencode"], cwd=str(ROOT), capture_output=True, text=True, timeout=10).stdout)
        self.assertEqual(oc["mcp"]["wrapped"]["type"], "local")
        self.assertEqual(oc["mcp"]["wrapped"]["command"][0], "python3")
        self.assertTrue(oc["mcp"]["wrapped"]["command"][1].endswith("mcp_server.py"))
        vs = json.loads(subprocess.run([sys.executable, str(SERVER), "--print-config", "vscode"], cwd=str(ROOT), capture_output=True, text=True, timeout=10).stdout)
        self.assertEqual(vs["servers"]["wrapped"]["type"], "stdio")
        zed = json.loads(subprocess.run([sys.executable, str(SERVER), "--print-config", "zed"], cwd=str(ROOT), capture_output=True, text=True, timeout=10).stdout)
        self.assertEqual(zed["context_servers"]["wrapped"]["command"]["path"], "python3")
        all_cfg = subprocess.run([sys.executable, str(SERVER), "--print-config", "all"], cwd=str(ROOT), capture_output=True, text=True, timeout=10).stdout
        for title in ("Claude Code", "Codex CLI", "OpenCode", "Cursor", "Claude Desktop", "Windsurf", "Cline", "Gemini CLI", "VS Code", "Zed"):
            self.assertIn(title, all_cfg)
        ver = subprocess.run([sys.executable, str(SERVER), "--version"], cwd=str(ROOT), capture_output=True, text=True, timeout=10).stdout.strip()
        self.assertEqual(ver, "wrapped 0.1.0")

    def test_server_has_no_network_imports(self):
        src = SERVER.read_text()
        for bad in ("import requests", "import urllib", "from urllib", "import http.client", "from http", "import socket", "import httpx", "import aiohttp"):
            self.assertNotIn(bad, src)
        # stdout must carry MCP JSON only: loop checks the protocol lines in other tests; verify CLI stdout is clean too
        r = subprocess.run([sys.executable, str(SERVER), "--version"], cwd=str(ROOT), capture_output=True, text=True, timeout=10)
        self.assertEqual(r.stderr, "")
        self.assertEqual(len(r.stdout.strip().splitlines()), 1)


if __name__ == "__main__":
    unittest.main()
