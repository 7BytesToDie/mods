"""Keeps the Nexus mod pages in step with the descriptions in this folder.

descriptions/<id>.txt  one mod page each, in BBCode; ids and page links are in site/mods.json
footer.txt             put wherever a description says {{footer}}

The nexus-live branch holds the text each page had when this script last read or
changed it, exactly as Nexus stores it. A page that no longer matches was edited on the website, and is never
overwritten unless asked.

Usage: nexus.py publish|overwrite|fetch LIVE_FOLDER [mod id]
  publish    create missing description files, send changed ones
  overwrite  the same, but replace edits made on the website
  fetch      bring edits made on the website into the description files
"""
import difflib
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
API = os.environ.get("NEXUS_API", "https://api.nexusmods.com/v3")
PAUSE = float(os.environ.get("NEXUS_PAUSE", "2"))
FOOTER = "{{footer}}"


def tidy(text):
    return text.replace("\r\n", "\n").rstrip() + "\n"


def decode(stored):
    """Nexus stores pages with HTML line breaks and entities, but takes plain BBCode."""
    return tidy(html.unescape(stored.replace("\r\n", "\n").replace("\n<br />", "\n")))


def encode(text):
    return html.escape(text, quote=False).replace("\\", "&#92;").replace("\n", "\n<br />")


def read(path):
    return tidy(path.read_text(encoding="utf-8")) if path.exists() else None


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def call(method, path, body=None):
    headers = {"Accept": "application/json", "User-Agent": "nexus-descriptions/1.0"}
    if key := os.environ.get("NEXUSMODS_API_KEY"):
        headers["apikey"] = key
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    for attempt in range(5):
        try:
            request = urllib.request.Request(API + path, data, headers, method=method)
            with urllib.request.urlopen(request, timeout=60) as response:
                answer = response.read()
                return json.loads(answer) if answer else None
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")[:300]
            if (error.code != 429 and error.code < 500) or attempt == 4:
                raise RuntimeError(f"Nexus answered {error.code} to {method} {path}: {detail}") from None
        except (urllib.error.URLError, TimeoutError) as error:
            if attempt == 4:
                raise RuntimeError(f"Nexus could not be reached: {error}") from None
        time.sleep(PAUSE * 2 ** attempt)


def page(mod):
    game, number = re.fullmatch(r"https://www\.nexusmods\.com/([^/]+)/mods/(\d+)", mod["nexus"]).groups()
    data = call("GET", f"/games/{game}/mods/{number}")["data"]
    if not (data.get("description") or "").strip():
        raise RuntimeError("Nexus returned no description")
    return data["id"], data["description"]


def build(source, footer):
    text = tidy(source.replace(FOOTER, footer.strip()))
    if not text.strip():
        raise RuntimeError("the description file is empty")
    if marker := re.search(r"\{\{.*?\}\}", text):
        raise RuntimeError(f"unknown marker {marker.group()}")
    return text


def diff(before, after, names):
    return "".join(difflib.unified_diff(before.splitlines(True), after.splitlines(True), *names, n=1))


def sync(mod, mode, live_dir, footer):
    """Returns what happened, whether it needs attention, and a diff to show."""
    source, record = HERE / "descriptions" / f"{mod['id']}.txt", live_dir / f"{mod['id']}.txt"
    text = read(source)
    known = decode(record.read_text(encoding="utf-8")) if record.exists() else None
    number, stored = page(mod)
    live = decode(stored)
    edited = known is not None and live != known

    if text is None or (mode == "fetch" and edited):
        write(source, live.replace(footer.strip(), FOOTER))
        write(record, stored)
        return "saved the live page to git", False, ""
    wanted = build(text, footer)
    if live == wanted:
        write(record, stored)
        return "up to date", False, ""
    if mode == "fetch":
        return "no edits on the website", False, ""
    if mode != "overwrite" and live != known:
        if wanted == known:
            return "edited on the website; run this workflow with 'fetch' to keep that", False, ""
        return ("NOT sent: the page was edited on the website", True,
                diff(known or wanted, live, ("last sent", "now on the website")))

    call("PATCH", f"/mods/{number}", {"description": wanted.rstrip("\n")})
    after = live
    for _ in range(5):
        time.sleep(PAUSE)
        stored = page(mod)[1]
        after = decode(stored)
        if after != live:
            break
    if after == live:
        # Accepted, but reads still give the old text: trust the answer to the PATCH.
        write(record, encode(wanted.rstrip("\n")))
        return "sent, but Nexus still shows the old text; check the page", True, ""
    write(record, stored)
    if after != wanted:
        return "sent, but Nexus changed the text", True, diff(wanted, after, ("sent", "stored by Nexus"))
    return "sent", False, ""


def main(mode, live_dir, only=""):
    if mode not in ("publish", "overwrite", "fetch"):
        sys.exit(f"Unknown mode {mode}")
    mods = json.loads((HERE.parent / "site" / "mods.json").read_text(encoding="utf-8"))
    if only:
        mods = [mod for mod in mods if mod["id"] == only]
        if not mods:
            sys.exit(f"No mod in site/mods.json has the id {only}")
    footer = read(HERE / "footer.txt")
    rows, details, failed = [], [], False
    for mod in mods:
        try:
            result, attention, changes = sync(mod, mode, Path(live_dir), footer)
        except (RuntimeError, KeyError, TypeError, AttributeError) as error:
            result, attention, changes = f"FAILED: {error}", True, ""
        failed |= attention
        print(f"{'::error::' if attention else ''}{mod['name']}: {result}")
        rows.append(f"| [{mod['name']}]({mod.get('nexus', '')}) | {result.replace('|', '/')} |")
        if changes:
            print(changes)
            details.append(f"### {mod['name']}\n\n~~~~diff\n{changes}~~~~\n")
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as out:
            out.write("\n".join(["| Mod | Result |", "|---|---|", *rows, "", *details]) + "\n")
    return failed


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    sys.exit(main(*sys.argv[1:]))
