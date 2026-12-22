"""Mirrors new releases to ModsFire and records the links in <mod>/releases.json.

ModsFire only accepts a public URL to download from, and the mod repos are
private. The release orchestrator therefore leaves each new zip here as a
temporary GitHub release named "<mod folder> <version>". This script hands its
URL to ModsFire, commits the link and deletes the temporary release. A release
that fails to upload stays, so the next run tries it again.
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

PREFIX = "mirror-"
REPO = os.environ["GITHUB_REPOSITORY"]
TOKEN = os.environ.get("MODSFIRE_TOKEN", "")


def run(*command):
    return subprocess.run(command, check=True, capture_output=True, text=True, encoding="utf-8").stdout


def upload(url):
    body = json.dumps({"token": TOKEN, "url": url}).encode()
    request = urllib.request.Request("https://modsfire.com/api/upload/link", data=body, method="POST", headers={
        "Content-Type": "application/json", "Accept": "application/json", "User-Agent": "mod-release-mirror/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=900) as response:
            answer = json.load(response)
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"HTTP {error.code}: {error.read()[:300].decode('utf-8', 'replace')}") from error
    if answer.get("error") or not str(answer.get("url", "")).startswith("https://modsfire.com/"):
        raise RuntimeError(f"unexpected answer: {answer}")
    return answer["url"]


def record(folder, version, url):
    path = Path(folder) / "releases.json"
    info = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    info.setdefault(version, {})["modsfire"] = url
    path.write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8", newline="\n")


def main():
    waiting = [release for release in json.loads(run("gh", "api", f"repos/{REPO}/releases?per_page=100"))
               if release["tag_name"].startswith(PREFIX)]
    if not waiting:
        print("Nothing to mirror.")
        return 0
    if not TOKEN:
        print(f"::warning::{len(waiting)} release(s) wait for a mirror, but the MODSFIRE_TOKEN secret is not set.")
        return 0
    done, failed = [], 0
    for release in waiting:
        folder, version = release["name"].rsplit(" ", 1)
        try:
            if not Path(folder, "changelog.md").is_file():
                raise RuntimeError(f"no changelog in {folder}")
            asset = next((a for a in release["assets"] if a["name"].endswith(".zip")), None)
            if not asset:
                raise RuntimeError("the temporary release has no zip")
            url = upload(asset["browser_download_url"])
        except (RuntimeError, OSError, ValueError) as error:
            print(f"::error::{release['name']} was not mirrored: {error}")
            failed += 1
            continue
        record(folder, version, url)
        done.append(release)
        print(f"{release['name']}: {url}")
    if done:
        run("git", "add", "--", "*/releases.json")
        run("git", "commit", "-m", "Mirror " + ", ".join(release["name"] for release in done))
        run("git", "pull", "--rebase")
        run("git", "push")
        for release in done:
            run("gh", "release", "delete", release["tag_name"], "--repo", REPO, "--cleanup-tag", "--yes")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
