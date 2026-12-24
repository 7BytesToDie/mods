"""Builds the website from the changelogs. Usage: build.py <this repo> <output folder>"""
import json
import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

import bbcode
import pages

HERE = Path(__file__).resolve().parent
KINDS = [(r"new feature:\s*", "new"), (r"improved:\s*", "improved"), (r"fixed:\s*", "fixed"),
         (r"(?:hotfix):\s*", "fixed"), (r"removed:\s*", "removed"), (r"7dtd [\d.]+ compatibility:\s*", "compat"),
         (r"(?=fix(?:ed|es)?\b)", "fixed"), (r"(?=(?:new|added|add)\b)", "new"), (r"(?=removed\b)", "removed"),
         (r"(?=(?:improved?|reworked|rebalanced|updated|increased|reduced)\b)", "improved"),
         (r"(?=.*\bcompatibility$)", "compat")]
# Commits that added old entries in bulk: their date is not a release date.
BULK = {"bb6c681", "1c57dd7"}


def key(name, version):
    return re.sub(r"^[z_]+|Byteblazars| ", "", name), version


def dates(repo):
    log = subprocess.run(["git", "-C", str(repo), "log", "--reverse", "--format=@@@%h %ad", "--date=short", "-p"],
                         capture_output=True, text=True, encoding="utf-8", check=True).stdout
    found, current = {}, None
    for line in log.splitlines():
        if line.startswith("@@@"):
            current = line[3:].split()
        elif match := re.match(r"\+# (.+?) (\S+)\s*$", line):
            found.setdefault(key(*match.groups()), current)
    return {k: day for k, (commit, day) in found.items() if commit not in BULK}


def bullet(text):
    for pattern, kind in KINDS:
        if match := re.match(pattern, text, re.I):
            rest = text[match.end():]
            return [kind, rest[:1].upper() + rest[1:]]
    return ["other", text]


def blocks(lines):
    out, wrapped = [], False
    for index, line in enumerate(lines):
        text = line.strip()
        if not text:
            wrapped = False
        elif index < 4 and re.fullmatch(r"([\d.]+ )?[\w ]+ changes:", text):
            continue
        elif text.startswith("- "):
            out.append(bullet(text[2:]))
            wrapped = False
        elif wrapped and out and out[-1][0] == "p":
            out[-1][1] += " " + text
        else:
            short = len(text) < 70
            heading = short and (text.endswith(":") or text.isupper() or
                                 (len(lines) > 100 and not text.endswith(".")))
            out.append(["h" if heading else "p", text.capitalize().replace("Ai system", "AI system").replace("(sgai)", "(SGAI)") if text.isupper() else text])
        # A paragraph hard-wrapped at 72 columns continues on the next line.
        wrapped = bool(text) and not text.startswith("- ") and 55 <= len(text) <= 76
    return out


def norm(folder):
    return re.sub(r"[^a-z0-9]|byteblazars?", "", folder.lower())


def main(repo, target):
    repo, target = Path(repo), Path(target)
    shutil.copytree(HERE / "web", target, dirs_exist_ok=True)
    page = target / "index.html"
    page.write_text(page.read_text(encoding="utf-8").replace("{year}", str(date.today().year)), encoding="utf-8", newline="\n")
    mods = json.loads((HERE / "mods.json").read_text(encoding="utf-8"))
    folders = {norm(path.parent.name): path.parent for path in sorted(repo.glob("*/changelog.md"))}
    # mods.json sets the order on the site; "main" mods come first and larger.
    # A mod that it does not list yet still gets a page.
    for name in sorted(folders.keys() - {norm(mod.get("dir", "")) for mod in mods}):
        folder = folders[name].name
        mods.append({"dir": folder, "id": re.sub(r"[^a-z0-9]+", "-", folder.lower()).strip("-"),
                     "name": re.sub(r"(?<=[a-z])(?=[A-Z])", " ", folder), "tag": ""})
    when, releases = dates(repo), []
    for mod in mods:
        folder = folders.get(norm(mod.get("dir", "")))
        if not folder:
            continue
        info_file = folder / "releases.json"
        info = json.loads(info_file.read_text(encoding="utf-8")) if info_file.is_file() else {}
        text = (folder / "changelog.md").read_text(encoding="utf-8")
        for part in re.split(r"^# ", text, flags=re.M)[1:]:
            head, *body = part.splitlines()
            name, version = head.strip().rsplit(" ", 1)
            extra = info.get(version, {})
            release = {"m": mod["id"], "v": version, "d": extra.get("date") or when.get(key(name, version)),
                       "c": blocks(body)}
            if extra.get("game"):
                release["game"] = extra["game"]
            releases.append(release)
        # The newest release knows the mod's page, so mods.json only needs it for mods without one.
        known = [entry["nexus"] for entry in info.values() if entry.get("nexus")]
        if known:
            mod["nexus"] = known[-1]
    readmes = {}
    # The Nexus descriptions, with links between the mods staying on the site.
    links = {mod["nexus"]: f"../{mod['id']}/" for mod in mods if mod.get("nexus")}
    links["https://next.nexusmods.com/profile/Byteblazar/mods?count=80&sortBy=uniqueDownloads"] = "../#mods"
    for mod in mods:
        text = repo / "nexus" / "descriptions" / (mod["id"] + ".txt")
        if text.is_file():
            mod["about"] = bbcode.html(text.read_text(encoding="utf-8"), links)
        # The README that comes with the mod, copied next to its changelog.
        folder = folders.get(norm(mod.get("dir", "")))
        if folder and (folder / "README.md").is_file():
            mod["readme"] = True
            readmes[mod["id"]] = (folder / "README.md").read_text(encoding="utf-8")
            mod["about"] = mod.get("about", "").replace('<span style="color:var(--green)">README.md</span>',
                                                        f'<a href="../{mod["id"]}/readme/">README.md</a>')
    row = lambda item: json.dumps(item, ensure_ascii=False, separators=(",", ":"))
    body = '{"mods":[\n' + ",\n".join(map(row, mods)) + '\n],"releases":[\n' + ",\n".join(map(row, releases)) + "\n]}\n"
    (target / "data.json").write_text(body, encoding="utf-8", newline="\n")
    pages.write(target, mods, releases, readmes)
    print(f"{len(mods)} mods, {len(releases)} releases, {sum(1 for r in releases if r['d'])} dated")


main(sys.argv[1], sys.argv[2])
