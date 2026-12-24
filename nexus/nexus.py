"""Keeps the Nexus mod pages in step with the texts in this folder.

descriptions/<id>.txt  the full page text, in BBCode
summaries/<id>.txt     the short text on mod tiles, plain, up to 350 characters
footer.txt             put wherever a description says {{footer}}

The ids and page links are in site/mods.json. The nexus-live branch holds the texts
each page had when this script last read or changed them, exactly as Nexus returned
them. A text that no longer matches was edited on the website, and is never
overwritten unless asked. Line breaks and spaces don't count as an edit, because the
website's editor moves them, and neither does pasting any version from git. Nexus returns only about the first 240 characters of a
summary, so the branch holds longer ones as they were sent, and website edits to
their endings go unnoticed.

Usage: nexus.py publish|overwrite|fetch LIVE_FOLDER [mod id]
  publish    create missing files, send changed ones
  overwrite  the same, but replace edits made on the website
  fetch      bring edits made on the website into the files
"""
import difflib
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
API = os.environ.get("NEXUS_API", "https://api.nexusmods.com/v3")
PAUSE = float(os.environ.get("NEXUS_PAUSE", "2"))
FOOTER = "{{footer}}"
SUMMARY_LIMIT = 350
MAYBE_CUT = 200  # a returned summary this long may be missing its end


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


def one_line(text):
    """Nexus collapses all whitespace in a summary."""
    return " ".join(html.unescape(text).split()) + "\n"


def page(mod):
    """Returns the id for changing the page, and its texts as Nexus returns them."""
    game, number = re.fullmatch(r"https://www\.nexusmods\.com/([^/]+)/mods/(\d+)", mod["nexus"]).groups()
    data = call("GET", f"/games/{game}/mods/{number}")["data"]
    # Only the batch call returns the summary. It wants the game and mod numbers in one id.
    uid = str(int(data["game_id"]) << 32 | int(data["game_scoped_id"]))
    details = call("POST", "/mods/batch", {"mod_ids": [uid]})["data"]["mods"]
    summary = next((row["summary"] for row in details if row["id"] == uid), "")
    return data["id"], {"description": data["description"] or "", "summary": summary}


def build_description(source, footer):
    text = tidy(source.replace(FOOTER, footer.strip()))
    if marker := re.search(r"\{\{.*?\}\}", text):
        raise RuntimeError(f"unknown marker {marker.group()}")
    return text


def build_summary(source, footer):
    text = one_line(source)
    if len(text) - 1 > SUMMARY_LIMIT:
        raise RuntimeError(f"the summary has {len(text) - 1} characters, the limit is {SUMMARY_LIMIT}")
    return text


# For each text: its folder, the folder of its records, and how to read and build it.
KINDS = {"description": ("descriptions", ".", decode, build_description),
         "summary": ("summaries", "summaries", one_line, build_summary)}


def same(kind, live, text):
    """Whether Nexus's answer is this text, or for a long summary, the start of it."""
    start = live.rstrip("\n")
    return live == text or (kind == "summary" and len(start) >= MAYBE_CUT and text.startswith(start))


def git(*args):
    return subprocess.run(["git", *args], cwd=HERE, check=True, capture_output=True, encoding="utf-8").stdout


def in_git(kind, live, source):
    """Whether the live text is some version of this file, apart from its whitespace."""
    build = KINDS[kind][3]
    path = source.relative_to(HERE).as_posix()
    squeezed = "".join(live.split())
    for commit in git("log", "--format=%H", "--", path).split():
        try:
            version = build(git("show", f"{commit}:./{path}"), git("show", f"{commit}:./footer.txt"))
        except (RuntimeError, subprocess.CalledProcessError):
            continue  # deleted in that commit, or never valid, so never sent
        if squeezed == "".join(version.split()) or same(kind, live, version):
            return True
    return False


def diff(before, after, names):
    return "".join(difflib.unified_diff(before.splitlines(True), after.splitlines(True), *names, n=1))


def sync(mod, kind, mode, live_dir, footer, number, stored):
    """Returns what happened, whether it needs attention, and a diff to show."""
    folder, records, plain, build = KINDS[kind]
    source, record = HERE / folder / f"{mod['id']}.txt", live_dir / records / f"{mod['id']}.txt"
    text = read(source)
    known = plain(record.read_text(encoding="utf-8")) if record.exists() else None
    live = plain(stored)
    changed = known is not None and not same(kind, live, known)
    edited = (changed or known is None) and not in_git(kind, live, source)

    if text is None or (mode == "fetch" and changed and edited):
        if not live.strip():
            return "empty on Nexus", True, ""
        write(source, live.replace(footer.strip(), FOOTER))
        write(record, stored)
        if kind == "summary" and len(live) > MAYBE_CUT:
            return "saved to git, but Nexus may have cut off the end; check the file against the page", True, ""
        return "saved the live text to git", False, ""
    if not text.strip():
        raise RuntimeError("the file is empty")
    wanted = build(text, footer)
    # When only the unseen end of a long summary changed in git, it still has to be sent.
    if same(kind, live, wanted) and (changed or known in (None, wanted)):
        write(record, stored if live == wanted else wanted)
        return "up to date", False, ""
    if mode == "fetch":
        return "no edits on the website", False, ""
    if mode != "overwrite" and edited:
        if wanted == known:
            return "edited on the website; run this workflow with 'fetch' to keep that", False, ""
        return ("NOT sent: it was edited on the website; run this workflow with 'overwrite' to replace that", True,
                diff(known or wanted, live, ("last sent", "now on the website")))

    call("PATCH", f"/mods/{number}", {kind: wanted.rstrip("\n")})
    after = live
    for _ in range(5):
        time.sleep(PAUSE)
        stored = page(mod)[1][kind]
        after = plain(stored)
        if after != live or same(kind, after, wanted):
            break
    if same(kind, after, wanted):
        write(record, stored if after == wanted else wanted)
        return "sent" if after == wanted else "sent; Nexus returns only the start, which matches", False, ""
    if after == live:
        # Accepted, but reads still give the old text: trust the answer to the PATCH.
        write(record, encode(wanted.rstrip("\n")))
        return "sent, but Nexus still shows the old text; check the page", True, ""
    write(record, stored)
    return "sent, but Nexus changed the text", True, diff(wanted, after, ("sent", "stored by Nexus"))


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
        results, problem, live = [], "", None
        try:
            live = page(mod)
        except (RuntimeError, KeyError, TypeError, AttributeError) as error:
            problem = f"FAILED: {error}"
        for kind in KINDS:
            result, attention, changes = problem, True, ""
            if live:
                number, stored = live
                try:
                    result, attention, changes = sync(mod, kind, mode, Path(live_dir), footer, number, stored[kind])
                except RuntimeError as error:
                    result = f"FAILED: {error}"
            failed |= attention
            print(f"{'::error::' if attention else ''}{mod['name']}, {kind}: {result}")
            results.append(result.replace("|", "/"))
            if changes:
                print(changes)
                details.append(f"### {mod['name']}, {kind}\n\n~~~~diff\n{changes}~~~~\n")
        rows.append(f"| [{mod['name']}]({mod.get('nexus', '')}) | {' | '.join(results)} |")
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as out:
            out.write("\n".join(["| Mod | Description | Summary |", "|---|---|---|", *rows, "", *details]) + "\n")
    return failed


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    sys.exit(main(*sys.argv[1:]))
