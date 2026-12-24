"""Turns a Nexus description (nexus/descriptions/<id>.txt, BBCode) into HTML for the website.

Text is a sequence of runs, each with the styles active at that point, so tags
closed in the wrong order still work. Fonts, sizes and centering are Nexus
decoration: the site has its own, and only uses a large size to find headings.
"""
import re
from html import escape
from itertools import groupby

TOKEN = re.compile(r"\[(/?)(b|i|u|s|size|font|color|url|img|youtube|list|\*|quote|spoiler|code|line|center|left|right)(?:=([^\]]*))?\]", re.I)
# The loud colors Nexus pages use, and the site's own versions of them.
COLORS = {"#00ff00": "var(--green)", "#00ffff": "var(--cyan)", "#ffff00": "#ffe45c", "#ff0000": "#ff7a6b"}
BOX = {"quote": ("<blockquote>", "</blockquote>"), "spoiler": ("<details><summary>Details</summary>", "</details>"),
       "ul": ("<ul>", "</ul>"), "ol": ("<ol>", "</ol>"), "li": ("<li>", "</li>")}


def plain(line):
    return "".join(run[1] for run in line if run[0] == "text")


def size(run):
    sizes = [value for tag, value in run[2] if tag == "size"]
    return int(sizes[-1]) if sizes and sizes[-1].isdigit() else 0


def runs(line, bold=True):
    """One line of runs as inline HTML."""
    def look(run):
        styles = dict(run[2])
        return (styles.get("url"), bold and "b" in styles, "i" in styles, (styles.get("color") or "").lower())
    out = []
    for url, group in groupby(line, lambda run: look(run)[0]):
        inner = ""
        for (_, strong, italic, color), same in groupby(group, look):
            text = "".join(escape(run[1], False) if run[0] == "text" else run[1] for run in same)
            if color and not url and re.fullmatch(r"#[0-9a-f]{6}", color) and text.strip():
                text = f'<span style="color:{COLORS.get(color, color)}">{text}</span>'
            text = f"<i>{text}</i>" if italic else text
            inner += f"<b>{text}</b>" if strong else text
        out.append(f'<a href="{escape(url)}">{inner}</a>' if url else inner)
    return "".join(out).strip()


def table(lines):
    """Columns lined up with spaces, as a real table."""
    rows = [re.split(r"\s{2,}", plain(line).strip()) for line in lines]
    if len(rows) < 3 or len(rows[0]) < 3 or len({len(row) for row in rows}) > 1:
        return ""
    cells = lambda row, tag: "<tr>" + "".join(f"<{tag}>{escape(cell, False)}</{tag}>" for cell in row) + "</tr>"
    return "<table>" + cells(rows[0], "th") + "".join(cells(row, "td") for row in rows[1:]) + "</table>"


def paragraph(lines):
    lines = [line for line in lines if any(run[0] == "image" or run[1].strip() for run in line)]
    if not lines:
        return ""
    if made := table(lines):
        return made
    out, text = [], []
    def flush():
        if text:
            out.append("<p>" + "<br>".join(text) + "</p>")
            text.clear()
    for line in lines:
        words, letters = plain(line).strip(), [run for run in line if run[0] == "text" and run[1].strip()]
        if words and len(words) < 90 and len(letters) == len([r for r in line if r[0] == "image" or r[1].strip()]) \
                and all(size(run) >= 6 for run in letters):
            flush()
            out.append(f"<h3>{runs(line, bold=False)}</h3>")
        elif re.fullmatch(r"</?ADHD_Section>", words):
            flush()
            out.append(f'<p class="adhd">{escape(words, False)}</p>')
        elif re.match(r"[A-Z]:\\", words):
            text.append(f"<code>{runs(line)}</code>")
        else:
            text.append(runs(line))
    flush()
    return "".join(out)


def html(source, pages=None):
    """The description as HTML. pages maps a Nexus address to the mod's page on this site."""
    pages = pages or {}
    source = source.replace("\ufeff", "").replace("\xa0", " ").replace("\r", "").replace("{{footer}}", "")
    out, boxes, styles, lines = [], [], [], [[]]

    def flush():
        out.append(paragraph(lines))
        lines[:] = [[]]

    def close(kind):
        flush()
        if kind in boxes:
            while True:
                box = boxes.pop()
                out.append(BOX[box][1])
                if box == kind:
                    break

    def write(text):
        for index, part in enumerate(text.split("\n")):
            if index:
                if not any(run[0] == "image" or run[1].strip() for run in lines[-1]) and len(lines) > 1:
                    flush()
                else:
                    lines.append([])
            if part:
                lines[-1].append(("text", part, tuple(styles)))

    at = 0
    while match := TOKEN.search(source, at):
        write(source[at:match.start()])
        at = match.end()
        closing, tag, value = match[1], match[2].lower(), match[3]
        if tag in ("img", "youtube", "code") and not closing:
            end = source.lower().find(f"[/{tag}]", at)
            if end < 0:
                continue
            content, at = source[at:end].strip(), end + len(tag) + 3
            if tag == "code":
                flush()
                out.append(f"<pre><code>{escape(content, False)}</code></pre>")
            elif tag == "youtube" and re.fullmatch(r"[\w-]+", content):
                flush()
                out.append(f'<a class="video" href="https://www.youtube.com/watch?v={content}">'
                           f'<img src="https://i.ytimg.com/vi/{content}/hqdefault.jpg" alt="" loading="lazy"><span>Watch the video on YouTube</span></a>')
            elif tag == "img" and content.startswith("https://"):
                linked = any(name == "url" for name, _ in styles)
                alt = re.sub(r"[-_]+", " ", content.rsplit("/", 1)[-1].split(".")[0]) if linked else ""
                lines[-1].append(("image", f'<img src="{escape(content)}" alt="{escape(alt)}" loading="lazy">', tuple(styles)))
        elif tag == "line":
            flush()
            out.append("<hr>")
        elif tag == "list":
            if closing:
                close(next((box for box in reversed(boxes) if box in ("ul", "ol")), "ul"))
            else:
                flush()
                boxes.append("ol" if value else "ul")
                out.append(BOX[boxes[-1]][0])
        elif tag == "*":
            if closing or boxes[-1:] == ["li"]:
                close("li")
            if not closing:
                flush()
                boxes.append("li")
                out.append("<li>")
        elif tag in ("quote", "spoiler"):
            if closing:
                close(tag)
            else:
                flush()
                boxes.append(tag)
                out.append(BOX[tag][0])
        elif tag in ("center", "left", "right"):
            flush()
        elif closing:
            for index in range(len(styles) - 1, -1, -1):
                if styles[index][0] == tag:
                    del styles[index]
                    break
        else:
            if tag == "url":
                value = pages.get(value, value) if value and value.startswith("https://") else None
            styles.append((tag, value))
    write(source[at:])
    flush()
    while boxes:
        out.append(BOX[boxes.pop()][1])
    page = "".join(out)
    page = re.sub(r"<li><p>((?:(?!</?p>).)*)</p></li>", r"<li>\1</li>", page)
    # Nexus pages end with a line above the footer buttons, which the site leaves out.
    return re.sub(r"(<hr>)+$|^(<hr>)+", "", re.sub(r"(<hr>){2,}", "<hr>", page))
