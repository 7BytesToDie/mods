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


def split(line):
    return [cell.strip().replace("\\|", "|") for cell in re.split(r"(?<!\\)\|", line.strip().strip("|"))]


def row(line, names):
    """A table row. Its middle cells carry their column's name, which phones show because there the cells are stacked."""
    out = ""
    for index, cell in enumerate(split(line)):
        name = f' data-name="{escape(names[index])}"' if 0 < index < len(names) - 1 else ""
        out += f"<td{name}>{inline(cell)}</td>"
    return f"<tr>{out}</tr>"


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
            names = split(line)
            head = "".join(f"<th>{inline(name)}</th>" for name in names)
            out.append(f'<div class="wide"><table><tr>{head}</tr>')
            index += 1
            while index < len(lines) and lines[index].startswith("|"):
                out.append(row(lines[index], names))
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
