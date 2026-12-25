"""Writes a page per mod and the sitemap, so search engines and link previews can read them.

Each page is web/index.html with that mod's text already in it. site.js draws
the same content again once the release data has loaded.
"""
import json
import re
from html import escape
from pathlib import Path

import markdown

SITE = "https://7bytestodie.github.io/mods/"


def swap(page, *pairs):
    for old, new in pairs:
        if page.count(old) != 1:
            raise SystemExit(f"index.html should contain this exactly once: {old}")
        page = page.replace(old, new)
    return page


def fill(page, name, html, tag="div"):
    """Puts html into the empty element with this id."""
    page, found = re.subn(rf'(<{tag}\b[^>]*\bid="{name}"[^>]*>)(?=</{tag}>)', lambda m: m[1] + html, page)
    if found != 1:
        raise SystemExit(f"index.html should have one empty {name}")
    return page


def rich(text):
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", escape(text, False))
    return re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", text)


def changelog(releases):
    return "".join(f"<h3>{escape(release['v'])}</h3>" + "".join(f"<p>{rich(text)}</p>" for _, text in release["c"])
                   for release in releases)


def cards(mods):
    return "".join(f'<a href="{mod["id"]}/"><h3>{escape(mod["name"])}</h3><p>{escape(mod["tag"], False)}</p></a>' for mod in mods)


def mod_page(page, mod, releases):
    name, tag, address = escape(mod["name"]), escape(mod["tag"]), f"{SITE}{mod['id']}/"
    title = f"{name} - 7 Days to Die mod by BYTEBLAZAR"
    lead = re.search(r'id="lead">([^<]*)</p>', page)[1]
    stores = [(label, mod[key]) for label, key in (("Nexus Mods", "nexus"), ("7daystodiemods.com", "sdtdmods")) if mod.get(key)]
    page = re.sub(r'(<meta (?:name="|property="og:)description" content=")[^"]*', lambda m: m[1] + tag, page)
    page = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m[1] + title, page)
    page = re.sub(r"<title>[^<]*", f"<title>{title}", page)
    page = page.replace(f'"{SITE}"', f'"{address}"')
    if mod.get("readme"):
        page = swap(page, ('id="readme" href="#" hidden', 'id="readme" href="./readme/"'))
    # The files are one folder up.
    page = re.sub(r'(href|src)="(?!https?:)([^"]*)"', lambda m: f'{m[1]}="../{m[2].removeprefix("./")}"', page).replace('"../readme/"', '"readme/"')
    page = swap(page, ("<body>", '<body class="mod">'), ('id="title">BYTEBLAZAR<', f'id="title">{name}<'),
                (f'id="lead">{lead}<', f'id="lead" data-home="{lead}">{tag}<'),
                ('id="home-view"', 'id="home-view" hidden'), ('id="mod-view" hidden', 'id="mod-view"'),
                ('id="tab-changes"', 'id="tab-changes" hidden') if mod.get("about") else ('id="tab-about"', 'id="tab-about" hidden'))
    page = fill(page, "go", "<span>Get it on</span>" + "".join(f'<a class="main" href="{escape(url)}">{label}</a>' for label, url in stores))
    page = fill(page, "prose", mod.get("about", ""))
    return fill(page, "log", changelog(releases))


def entry_kinds(source):
    """What RuntimeOCD's README says about each kind of entry: {name: {severity, means}}."""
    rows = re.findall(r"^\| ([A-Z][A-Za-z ]+) \| (critical|high|medium|low|info) \| (.+) \|$", source, re.M)
    if not rows:
        print("WARNING: no table of entries in RuntimeOCD's README, so LogOCD shows them without an explanation")
    # LogOCD shows plain text, and "see below" points to the rest of the README.
    clean = lambda text: re.sub(r"[`*]", "", re.sub(r" \(see below\)|; see below", "", text))
    return {name: {"severity": severity, "means": clean(text)} for name, severity, text in rows}


def tool_page(template):
    """LogOCD, the log reader: logocd.html between the site's top bar and footer. Its scripts are in web/logocd."""
    title, about = "LogOCD - 7 Days to Die log reader by BYTEBLAZAR", ("Reads your 7 Days to Die log in your browser and shows what broke first, "
                    "which mods were involved and what to do about it. Understands RuntimeOCD. Uploads nothing.")
    nav, footer = (re.search(rf"(?s)<{tag}[ >].*?</{tag}>", template)[0] for tag in ("nav", "footer"))
    body = (Path(__file__).resolve().parent / "logocd.html").read_text(encoding="utf-8")
    # The browser itself refuses to send anything from this page.
    policy = ("default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; "
              "img-src 'self'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com")
    head = template[:template.index("<body>")].replace('<meta charset="utf-8">', f'<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="{policy}">')
    page = head + f'<body class="tool">\n<header>{nav}</header>\n{body}{footer}\n<!--scripts-->\n</body>\n</html>\n'
    page = re.sub(r'(<meta (?:name="|property="og:)description" content=")[^"]*', lambda m: m[1] + about, page)
    page = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m[1] + title, page)
    page = re.sub(r"<title>[^<]*", f"<title>{title}", page).replace(f'"{SITE}"', f'"{SITE}logocd/"')
    page = re.sub(r'(href|src)="(?!https?:)([^"]*)"', lambda m: f'{m[1]}="../{m[2].removeprefix("./")}"', page)
    return page


def readme_page(template, mod, source):
    """The mod's README between the site's top bar and footer. It needs no script."""
    text, headings = markdown.html(source)
    name = escape(mod["name"])
    title = f"{name} documentation - 7 Days to Die mod by BYTEBLAZAR"
    about = re.sub(r"<[^>]+>", "", re.search(r"<p>(.*?)</p>", text)[1]).replace('"', "&quot;")
    if len(about) > 200:
        about = about[:200].rsplit(". ", 1)[0].rstrip(".") + "."
    nav, footer = (re.search(rf"(?s)<{tag}[ >].*?</{tag}>", template)[0] for tag in ("nav", "footer"))
    page = template[:template.index("<body>")] + f'<body class="doc">\n<header>{nav}</header>\n<!--text-->\n{footer}\n</body>\n</html>\n'
    page = re.sub(r'(<meta (?:name="|property="og:)description" content=")[^"]*', lambda m: m[1] + about, page)
    page = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m[1] + title, page)
    page = re.sub(r"<title>[^<]*", f"<title>{title}", page).replace(f'"{SITE}"', f'"{SITE}{mod["id"]}/readme/"')
    # The files are two folders up.
    page = re.sub(r'(href|src)="(?!https?:)([^"]*)"', lambda m: f'{m[1]}="../../{m[2].removeprefix("./")}"', page)
    contents = "".join(f'<a class="l{level}" href="#{anchor}">{markdown.inline(label)}</a>' for level, anchor, label in headings)
    return page.replace("<!--text-->", f'''<main class="wrap">
<div class="top"><h1>{name}</h1><p><a href="../">About this mod, and its changelog</a></p></div>
<details class="contents" open><summary>On this page</summary>{contents}</details>
<article class="prose">{text}</article>
</main>''')


def write(target, mods, releases, readmes):
    template = (target / "index.html").read_text(encoding="utf-8")
    main = [mod for mod in mods if mod.get("main")]
    home = fill(template, "stars", cards(main[:3]))
    home = fill(home, "list", cards(main[3:]))
    home = fill(home, "older", cards(mod for mod in mods if not mod.get("main")))
    (target / "index.html").write_text(home, encoding="utf-8", newline="\n")
    rows = [(SITE, max((release["d"] or "" for release in releases), default=""))]
    for mod in mods:
        own = [release for release in releases if release["m"] == mod["id"]]
        folder = target / mod["id"]
        folder.mkdir(exist_ok=True)
        (folder / "index.html").write_text(mod_page(template, mod, own), encoding="utf-8", newline="\n")
        day = max((release["d"] or "" for release in own), default="")
        rows.append((f"{SITE}{mod['id']}/", day))
        if mod["id"] in readmes:
            (folder / "readme").mkdir(exist_ok=True)
            (folder / "readme" / "index.html").write_text(readme_page(template, mod, readmes[mod["id"]]), encoding="utf-8", newline="\n")
            rows.append((f"{SITE}{mod['id']}/readme/", day))
    kinds = json.dumps(entry_kinds(readmes.get("runtimeocd", "")), ensure_ascii=False).replace("<", "\\u003c")
    scripts = f'<script type="application/json" id="kinds">{kinds}</script>\n<script src="reader.js"></script>\n<script src="page.js"></script>'
    (target / "logocd" / "index.html").write_text(tool_page(template).replace("<!--scripts-->", scripts), encoding="utf-8", newline="\n")
    rows.append((f"{SITE}logocd/", ""))
    urls = "".join(f"<url><loc>{url}</loc>{f'<lastmod>{day}</lastmod>' if day else ''}</url>\n" for url, day in rows)
    (target / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                        + urls + "</urlset>\n", encoding="utf-8", newline="\n")
