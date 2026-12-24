"""Turns a mod's README.md into HTML for the website: headings, paragraphs, lists, tables, code, bold and links."""
import re
from html import escape


def inline(text):
    parts = re.split(r"(`[^`]+`)", text)
    for index, part in enumerate(parts):
        if index % 2:
            parts[index] = f"<code>{escape(part[1:-1], False)}</code>"
        else:
            parts[index] = re.sub(r"\[([^\]]+)\]\((https://[^)\s]+)\)",
                                  lambda m: f'<a href="{escape(m[2])}">{m[1]}</a>', escape(part, False))
    return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", "".join(parts))


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def cells(line, tag):
    row = re.split(r"(?<!\\)\|", line.strip().strip("|"))
    return "<tr>" + "".join(f"<{tag}>{inline(cell.strip().replace(chr(92) + '|', '|'))}</{tag}>" for cell in row) + "</tr>"


def html(source):
    """The HTML, and the headings as (level, id, text) for a table of contents. Leaves out the title."""
    out, headings, paragraph, items, kind = [], [], [], [], None
    lines = source.replace("\ufeff", "").splitlines()

    def flush():
        nonlocal kind
        if paragraph:
            out.append(f"<p>{inline(' '.join(paragraph))}</p>")
            paragraph.clear()
        if items:
            out.append(f"<{kind}>" + "".join(f"<li>{inline(item)}</li>" for item in items) + f"</{kind}>")
            items.clear()
        kind = None

    index = 0
    while index < len(lines):
        line = lines[index]
        index += 1
        if line.startswith("```"):
            flush()
            end = next((i for i in range(index, len(lines)) if lines[i].startswith("```")), len(lines))
            out.append(f"<pre><code>{escape(chr(10).join(lines[index:end]), False)}</code></pre>")
            index = end + 1
        elif match := re.match(r"(#+) +(.+)", line):
            flush()
            level, text = len(match[1]), match[2].strip()
            if level > 1:
                headings.append((level, slug(text), text))
                out.append(f'<h{level} id="{slug(text)}">{inline(text)}</h{level}>')
        elif line.startswith("|") and index < len(lines) and re.fullmatch(r"[|\s:-]+", lines[index]):
            flush()
            pair = " pair" if cells(line, "th").count("<th>") == 2 else ""
            out.append(f'<div class="wide{pair}"><table>{cells(line, "th")}')
            index += 1
            while index < len(lines) and lines[index].startswith("|"):
                out.append(cells(lines[index], "td"))
                index += 1
            out.append("</table></div>")
        elif match := re.match(r"(?:[-*]|\d+\.) +(.+)", line):
            wanted = "ol" if line[0].isdigit() else "ul"
            if paragraph or kind != wanted:
                flush()
            kind = wanted
            items.append(match[1])
        elif not line.strip():
            flush()
        elif items:
            items[-1] += " " + line.strip()
        else:
            paragraph.append(line.strip())
    flush()
    return "".join(out), headings
