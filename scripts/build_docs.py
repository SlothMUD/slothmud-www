#!/usr/bin/env python3
"""Build data/help.json and data/help_intro.json from the in-game player help.

Reads only help_table and help. The other files next to them are for immortals
and must not be published.
"""
import argparse
import collections
import html
import json
import os
import re
import sys

REPOS = os.path.expanduser("~/Desktop/repos")
STOP = {"OF", "THE", "A", "AND", "IN", "ON", "TO", "WITH"}
UPPER = {"AC", "AFK", "AH", "BH", "CK", "HP", "ICQ", "LY", "MCCP", "MSDP", "MSP", "MUD", "MXP", "NPC", "PC", "PK",
         "SS", "VK", "XP", "EQ", "GMCP", "WWW", "II", "III", "IV", "EXP", "DAM", "TNT", "OOC", "PTEST"}
SMALL = {"of", "the", "a", "an", "and", "to", "from", "in", "with", "on", "or", "for", "vs"}
SLUGS = {"!": "repeat-command", "*": "asterisk"}
ALIASES = {  # See Also spellings that match no entry -> the keyword they mean
    "ANIMATE UNDEAD": "ANIMATE DEAD", "ANIMATED CREATURES": "ANIMATE CREATURES", "CHANNELING": "CHANNELLING",
    "CLAN BAORD": "BOARD", "ENCHANCEMENT": "ENHANCEMENT", "EXCRUTIATING BLOW": "EXCRUCIATING BLOW",
    "HOMES": "HOUSING", "MEMORIZE": "MEMORIZATION", "MXPROMPT": "MXPPROMPT", "NATURES FAMILIAR": "FAMILIAR",
    "NATURE'S FAMILIAR": "FAMILIAR", "NECRO": "NECROMANCER",
    "RINA CRUINNA": "RINA CRUINNE", "SONGS": "SING SONG", "TELEPORTATION": "TELEPORT", "VALKYRE": "CONTINENT VALKYRE",
}
NOT_TOPICS = {"HELP ON EACH INDIVIDUAL SPELL", "FOR EXAMPLE:"}
NO_ENTRY = {"PROTECT"}  # would wrongly match the start of another keyword
FIELD = re.compile(r"^\s{0,3}([A-Z][A-Za-z /]{1,20}?)\s*:\s*(.*)$")
SEE = re.compile(r"^\s*see also\s*:(.*)$", re.I)


def squash(s):
    return re.sub(r"[^A-Z0-9!*]", "", s.upper())


def parse_keys(line):
    keys = [(a or b).strip(" ,:") for a, b in re.findall(r'"([^"]*)"|([^\s"]+)', line)]
    return [k for k in keys if k]


def title(s):
    words = re.split(r"([ _/-]+)", s.strip())
    out = []
    for i, w in enumerate(words):
        if w.upper() in UPPER:
            out.append(w.upper())
        elif i and w.lower() in SMALL:
            out.append(w.lower())
        else:
            out.append(w[:1].upper() + w[1:].lower())
    return "".join(out).replace("_", " ")


class Help:
    def __init__(self, text):
        self.entries, self.index, self.unresolved = [], collections.defaultdict(list), collections.Counter()
        self.fuzzy = {}
        used = collections.Counter()
        for chunk in re.split(r"(?m)^#[^\n]*\n", text.split("\n#~")[0]):
            head, _, body = chunk.strip("\n").partition("\n")
            if not head.strip() or not body.strip():
                continue
            keys = parse_keys(head)
            whole = head.replace('"', "").strip(" :")
            # An unquoted "HONOR POINTS" is one name, though the file treats it as two keywords
            name = whole if '"' not in head and self.is_phrase(whole, text) else keys[0]
            slug = SLUGS.get(name) or re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "")).strip("-") or "entry"
            used[slug] += 1
            if used[slug] > 1:
                slug += f"-{used[slug]}"
            self.entries.append({"slug": slug, "name": name, "title": title(name), "keys": keys, "body": body,
                                 "whole": whole})
        for e in self.entries:
            for k in e["keys"] + [e["name"], e["whole"]]:
                if k.upper() not in STOP and e not in self.index[squash(k)]:
                    self.index[squash(k)].append(e)
        titles = collections.Counter(e["title"] for e in self.entries)
        for e in self.entries:
            if titles[e["title"]] > 1:
                other = [k for k in e["keys"] if title(k) != e["title"] and k not in SLUGS]
                if other:
                    e["title"] += f" ({title(other[0])})"

    @staticmethod
    def is_phrase(whole, text):
        """True if other entries refer to these words as one name."""
        return " " in whole and re.search(
            r"(?im)^\s*see also\s*:(?:[^\n]*,)?\s*" + re.escape(whole) + r"\s*(?:,|$)", text) is not None

    def find(self, term, me=None, loose=True):
        s = squash(ALIASES.get(term.upper(), term))
        if not s or term.upper() in STOP | NO_ENTRY:
            return None
        tries = [s]
        if loose:
            tries += [s + "S", s[:-1] if s.endswith("S") else s, s + "ING"]
        for t in tries:
            found = self.index.get(t) or []
            if found:
                return next((e for e in found if e is not me), found[0])
        if loose and len(s) > 2:  # the game also matches the start of a keyword
            found = sorted((k for k in self.index if k.startswith(s)), key=lambda k: (len(k), k))
            if found:
                self.fuzzy[term] = found[0]
                return self.index[found[0]][0]
        return None

    def see_also(self, text, me):
        """Resolve a See Also list to [(label, entry or None)]."""
        out = []
        text = re.sub(r"</?[A-Za-z][^>]*>", "", text)
        for part in text.split(","):
            part = re.split(r"\s{3,}", part.strip(" .\t"))[0].strip()
            if not re.search(r"[A-Za-z!*]", part) or part.upper() in NOT_TOPICS:
                continue
            e = self.find(part.strip('"'), me)
            if e:
                out.append((part.strip('"'), e))
                continue
            words, found, i = [w for w in parse_keys(part)], [], 0
            while i < len(words):  # names separated only by spaces: take the longest match each time
                for j in range(len(words), i, -1):
                    e = self.find(" ".join(words[i:j]), me, loose=False)
                    if e:
                        found.append((" ".join(words[i:j]), e))
                        i = j
                        break
                else:
                    found.append((words[i], None))
                    i += 1
            linked = sum(e is not None for _, e in found)
            if linked == len(found) or linked >= 3:
                out += found
            else:
                self.unresolved[f"{part}  [in {me['name']}]"] += 1
                out.append((part, None))
        seen, unique = set(), []
        for label, e in out:
            if e is me:
                continue
            key = e["slug"] if e else label.upper()
            if key not in seen:
                seen.add(key)
                unique.append((label, e))
        return unique

    def link(self, label, e):
        return f'<a href="/docs/{e["slug"]}/">{label}</a>'

    def inline(self, s, me=None):
        """Escape text, keep the simple MXP styling tags, and link 'help x' mentions."""
        s = html.escape(s, quote=False)
        for tag, out in (("B", "strong"), ("U", "u"), ("I", "em"), ("H", "strong")):
            s = re.sub(rf"(?is)&lt;{tag}&gt;(.*?)&lt;/{tag}&gt;", rf"<{out}>\1</{out}>", s)
            s = re.sub(rf"(?i)&lt;/{tag}&gt;", "", s)
        s = re.sub(r"(?i)&lt;(?:C [a-z ]+|/C|B)&gt;", "", s)

        def send(m):
            e = self.find(re.sub(r"(?i)^(imm)?help ", "", m[1].strip("\"' ")), me)
            return self.link(m[2], e) if e else m[2]
        s = re.sub(r"(?is)&lt;SEND href=(.*?)&gt;(.*?)&lt;/SEND&gt;", send, s)

        def mention(m):
            e = self.find(m[3], me, loose=False)
            return m[1] + self.link(m[2] + m[3], e) + m[4] if e and e is not me else m[0]
        return re.sub(r"""(?i)(['"])(help )([a-z][a-z _'-]*?)(['"])""", mention, s)

    def render(self, e):
        lines, kept, see, i = e["body"].expandtabs().split("\n"), [], [], 0
        while i < len(lines):
            m = SEE.match(lines[i])
            if not m:
                kept.append(lines[i].rstrip())
                i += 1
                continue
            text = m[1]
            while text.rstrip().endswith(",") and i + 1 < len(lines) and lines[i + 1].strip() \
                    and not SEE.match(lines[i + 1]):
                i += 1
                text += " " + lines[i].strip()
            see.append(text)
            i += 1
        out = []
        for n, block in enumerate(re.split(r"\n\s*\n", "\n".join(kept).strip("\n"))):
            if block.strip():
                out.append(self.block(block.strip("\n"), e, not out))
        links = self.see_also(",".join(see), e)
        if links:
            out.append('<p class="help-see"><strong>See also:</strong> ' + ", ".join(
                self.link(html.escape(x["title"]), x) if x else html.escape(title(label)) for label, x in links) + "</p>")
        return "\n".join(out)

    def block(self, block, me, first):
        lines = block.split("\n")
        if first:
            rows = []
            for line in lines:
                m = FIELD.match(line)
                if m and m[2]:
                    rows.append([m[1], m[2]])
                elif rows and re.match(r"\s{6,}\S", line):
                    rows[-1][1] += "\n" + line.strip()
                else:
                    rows = None
                    break
            if rows:
                rows = [r for r in rows if r[1].strip() != "-"]
                return "<table class=\"help-fields\"><tbody>" + "".join(
                    f"<tr><th>{html.escape(a)}:</th> <td>{self.inline(b, me)}</td></tr> ".replace("\n", "<br>")
                    for a, b in rows) + "</tbody></table>" if rows else ""
        plain = [re.sub(r"</?[A-Za-z][^>]*>", "", x) for x in lines]
        # Fixed-width only where the spacing matters: column tables and typed commands
        mono = [bool(re.search(r"[^\s.!?:;,] {3,}\S", x.strip()) or re.match(r"\s*>", x)) for x in plain]
        if any(mono):
            # Text before the first table row or typed command reads as normal text;
            # from there on, keep the layout (commands are often followed by game output)
            first = mono.index(True)
            if first > 0 and not re.search(r"(?m)^\s{2,}\S", "\n".join(lines[:first])):
                return self.block("\n".join(lines[:first]), me, False) + "\n" + self.block("\n".join(lines[first:]), me, False)
            return f"<pre>{self.inline(block, me)}</pre>"
        text = lines[0].strip()
        for i, line in enumerate(lines[1:], 1):
            # Join wrapped lines, but keep a break where the line ended early on purpose
            # or where a list item or indented line starts
            early = len(plain[i - 1]) < 55 and len(plain[i - 1]) + len((plain[i].split() or [""])[0]) < 70
            starts = re.match(r"\s{2,}\S|\s*([-*\u2022]\s|\d+[.)]\s|[a-z][.)]\s)", plain[i])
            text += ("\n" if early or starts else " ") + line.strip()
        return "<p>" + self.inline(text, me).replace("\n", "<br>") + "</p>"


def category(e):
    b = e["body"]
    if re.search(r"(?im)^\s*usage:\s*cast\b", b):
        return "Spells"
    if re.search(r"(?im)^\s*usage:\s*sing\b", b):
        return "Songs"
    if re.search(r"(?im)^\s*level:\s+\S", b):
        return "Skills"
    return "Commands and topics"


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--repos", default=REPOS)
    args = p.parse_args()
    src = f"{args.repos}/slothmud-server/install/live/files/lib/helpfiles"
    out = f"{args.repos}/slothmud-www/data"
    with open(f"{src}/help_table", encoding="cp1252") as f:
        text = f.read()
    with open(f"{src}/help", encoding="cp1252") as f:
        generic = f.read()
    # Keep the names in the credits but not people's email addresses
    text = re.sub(r"\s*\(\w+@[\w.]*diku\.dk\)", "", text)
    text = re.sub(r'(?m)^(\s.*"\w+")\s+\w+@[\w.]+\s*$', r"\1", text)
    h = Help(text)
    if len(h.entries) < 800:
        sys.exit(f"Only {len(h.entries)} entries found. Nothing written.")
    data = [{"slug": e["slug"], "title": e["title"], "category": category(e),
             "keys": sorted({k.lower() for k in e["keys"]}), "html": h.render(e)} for e in h.entries]
    data.sort(key=lambda d: (d["title"].lower(), d["slug"]))

    groups = []
    for block in re.split(r"(?m)^-{20,}$", generic)[1:]:
        m = re.match(r"\s*([A-Z][A-Za-z ]+):(.*)", block, re.S)
        if not m:
            continue
        items = []
        for word in re.split(r"\s*,\s*", " ".join(m[2].split("\n\n")[0].split()).strip(" ,.")):
            e = h.find(word)
            items.append(h.link(html.escape(word), e) if e else html.escape(word))
            if not e:
                h.unresolved[f"{word}  [in generic help]"] += 1
        groups.append({"title": m[1], "html": ", ".join(items)})

    os.makedirs(out, exist_ok=True)
    for name, value in (("help", data), ("help_intro", groups)):
        with open(f"{out}/{name}.json", "w", encoding="utf-8") as f:
            json.dump(value, f, indent=1, ensure_ascii=False)
            f.write("\n")
    print(len(data), "entries", dict(collections.Counter(d["category"] for d in data)))
    print("Links:", sum(d["html"].count('href="/docs/') for d in data))
    print("Matched by the start of a keyword:", h.fuzzy)
    print("Not matched:", *[f"\n  {n}x {k}" for k, n in h.unresolved.most_common()])


if __name__ == "__main__":
    main()
