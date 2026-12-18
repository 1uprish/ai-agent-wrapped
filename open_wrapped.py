#!/usr/bin/env python3
"""Open the generated wrapped deck in the user's real external browser.

Used by the copy-paste prompt and the MCP server so the handoff is a normal
browser window (Chrome preferred, then the system default), never an
agent-app preview pane.

Usage:
  python3 open_wrapped.py                       # opens ./arcade-wrapped.html
  python3 open_wrapped.py arcade-wrapped.html
  python3 open_wrapped.py --dry-run             # print the launch command only
"""
from __future__ import annotations

import argparse
import os
import platform
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DEFAULT_TARGET = "arcade-wrapped.html"


def _resolve_target(raw: str | None) -> Path:
    if raw is None or raw == "":
        target = ROOT / DEFAULT_TARGET
    else:
        target = Path(raw).expanduser()
        if not target.is_absolute():
            from_cwd = Path.cwd() / target
            if from_cwd.exists():
                target = from_cwd
            else:
                target = ROOT / target
    target = target.resolve()
    if not target.is_file():
        raise FileNotFoundError(f"Deck not found: {target}. Render it first, e.g. python3 render_arcade.py --data data/wrapped.json --out arcade-wrapped.html")
    return target


def command_attempts(target: Path, system: str | None = None) -> list[list[str]]:
    """Ordered launch commands, preferring a real installed browser over an in-app host."""
    system = system or platform.system()
    path_str = str(target)
    attempts: list[list[str]] = []

    if system == "Darwin":
        app_dirs = (Path("/Applications"), Path.home() / "Applications")
        chrome = any((base / "Google Chrome.app").is_dir() for base in app_dirs)
        if chrome:
            attempts.append(["open", "-a", "Google Chrome", path_str])
        attempts.append(["open", path_str])
    elif system == "Windows":
        comspec = os.environ.get("COMSPEC") or "cmd"
        chrome_exe = None
        for env_key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            base = os.environ.get(env_key)
            if base:
                candidate = Path(base) / "Google" / "Chrome" / "Application" / "chrome.exe"
                if candidate.is_file():
                    chrome_exe = candidate
                    break
        if chrome_exe is None:
            found = shutil.which("chrome")
            if found:
                chrome_exe = Path(found)
        if chrome_exe is not None:
            attempts.append([str(chrome_exe), path_str])
        attempts.append([comspec, "/c", "start", "", path_str])
    else:
        for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"):
            found = shutil.which(name)
            if found:
                attempts.append([found, path_str])
                break
        xdg_open = shutil.which("xdg-open")
        if xdg_open:
            attempts.append([xdg_open, path_str])

    return attempts


def _launch(cmd: list[str]) -> tuple[bool, str | None]:
    try:
        proc = subprocess.Popen(
            cmd,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            close_fds=(os.name != "nt"),
        )
    except OSError as exc:
        return False, str(exc)
    try:
        code = proc.wait(timeout=2)
        if code != 0:
            return False, f"exit code {code}"
    except subprocess.TimeoutExpired:
        # A browser process may stay alive as the app itself; that counts as opened.
        pass
    return True, None


def open_target(path: str | Path | None = None, *, dry_run: bool = False, system: str | None = None) -> dict:
    """Launch the deck in an external browser and return a small status dict."""
    try:
        target = _resolve_target(str(path) if path is not None else None)
    except FileNotFoundError as exc:
        return {"opened": False, "path": str(path) if path else DEFAULT_TARGET, "error": str(exc)}

    if os.environ.get("WRAPPED_NO_OPEN"):
        return {"opened": False, "skipped": True, "path": str(target), "reason": "WRAPPED_NO_OPEN"}

    attempts = command_attempts(target, system=system)
    if dry_run:
        return {"opened": False, "dry_run": True, "path": str(target), "command": attempts[0] if attempts else None, "attempts": attempts}

    errors: list[str] = []
    for cmd in attempts:
        ok, err = _launch(cmd)
        if ok:
            return {"opened": True, "path": str(target), "command": cmd}
        errors.append(f"{cmd[0]}: {err}")

    # Last resort: Python's cross-platform default-browser opener.
    try:
        if webbrowser.open(target.as_uri()):
            return {"opened": True, "path": str(target), "command": ["webbrowser", target.as_uri()]}
    except Exception as exc:  # pragma: no cover - backend-specific
        errors.append(f"webbrowser: {exc}")

    return {"opened": False, "path": str(target), "error": "; ".join(errors) or "No browser launcher found"}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Open your generated AI Agent Wrapped deck in your real external browser.")
    ap.add_argument("path", nargs="?", default=None, help=f"Deck HTML file to open (default: {DEFAULT_TARGET}).")
    ap.add_argument("--dry-run", action="store_true", help="Print the launch command without opening anything.")
    args = ap.parse_args(argv)

    result = open_target(args.path, dry_run=args.dry_run)
    if result.get("opened"):
        print(f"Opened your wrapped in your browser: {result['path']}")
        return 0
    if result.get("dry_run"):
        print(result.get("command") or [])
        return 0
    if result.get("skipped"):
        print(f"Skipped opening browser: {result['path']}")
        return 0
    print(f"Could not open a browser automatically: {result.get('error')}", file=sys.stderr)
    print(f"Open this file manually: {result.get('path')}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
