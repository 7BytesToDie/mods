"""Writes a page per mod and the sitemap, so search engines and link previews can read them.

Each page is web/index.html with that mod's text already in it. site.js draws
the same content again once the release data has loaded.
"""
import re
from html import escape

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
    # The files are one folder up.
    page = re.sub(r'(href|src)="(?!https?:)([^"]*)"', lambda m: f'{m[1]}="../{m[2].removeprefix("./")}"', page)
    page = swap(page, ("<body>", '<body class="mod">'), ('id="title">BYTEBLAZAR<', f'id="title">{name}<'),
                (f'id="lead">{lead}<', f'id="lead" data-home="{lead}">{tag}<'),
                ('id="home-view"', 'id="home-view" hidden'), ('id="mod-view" hidden', 'id="mod-view"'),
                ('id="tab-changes"', 'id="tab-changes" hidden') if mod.get("about") else ('id="tab-about"', 'id="tab-about" hidden'))
    page = fill(page, "go", "<span>Get it on</span>" + "".join(f'<a class="main" href="{escape(url)}">{label}</a>' for label, url in stores))
    page = fill(page, "prose", mod.get("about", ""))
    return fill(page, "log", changelog(releases))


def write(target, mods, releases):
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
        rows.append((f"{SITE}{mod['id']}/", max((release["d"] or "" for release in own), default="")))
    urls = "".join(f"<url><loc>{url}</loc>{f'<lastmod>{day}</lastmod>' if day else ''}</url>\n" for url, day in rows)
    (target / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                        + urls + "</urlset>\n", encoding="utf-8", newline="\n")
