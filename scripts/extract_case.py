"""Copies the case out of the Word file into case/, and compares the two.

    python scripts/extract_case.py <Word file>             write case/ and then compare
    python scripts/extract_case.py <Word file> --compare   only compare

Uses only Python's standard library. The application never needs this script.
"""
import hashlib
import html
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

PACK_SHA256 = "ff1af5391fb35dd5c4d53f330e1485a8aa0fc34d9c0fbc2f9863e8835c5c6ab4"
CASE = Path(__file__).resolve().parent.parent / "case"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

# Which blocks of the Word file go into which case file: first and last block, counted from 0.
PARTS = {
    "charge-sheet.md": [(28, 39), (42, 49)],
    "advocate-format.md": [(14, 19)],
    "judge-format.md": [(20, 25)],
    "evidence-rules.md": [(12, 12), (50, 56)],
    "advocates/jon-snow.md": [(59, 69)],
    "advocates/tyrion-lannister.md": [(72, 82)],
    "advocates/daenerys-targaryen.md": [(85, 95)],
    "advocates/grey-worm.md": [(98, 108)],
    "judges/judge-a.md": [(111, 124)],
    "judges/judge-b.md": [(127, 140)],
    "judges/judge-c.md": [(143, 156)],
}
# Everything else from the first format to the last profile. These are page labels and page breaks.
LEFT_OUT = {26, 27, 40, 41, 57, 58, 70, 71, 83, 84, 96, 97, 109, 110, 125, 126, 141, 142}
TITLES = {28, 59, 72, 85, 98, 111, 127, 143}
# The pack numbers its lists in one run through the document: facts are 11 to 18, open questions 19 to 24.
FACTS, QUESTIONS = range(11, 19), range(19, 25)


def label(number: int) -> str:
    if number in FACTS:
        return f"F{number - FACTS.start + 1}"
    if number in QUESTIONS:
        return f"Q{number - QUESTIONS.start + 1}"
    return str(number)


def text_of(element) -> str:
    return "".join(t.text or "" for t in element.iter(W + "t"))


def is_bold(run) -> bool:
    bold = run.find(f"{W}rPr/{W}b")
    return bold is not None and bold.get(W + "val") not in ("0", "false")


def paragraph(p) -> str:
    """The text, with a bold label at the start kept bold."""
    runs = [(is_bold(r), text_of(r)) for r in p.iter(W + "r")]
    lead = ""
    while runs and runs[0][0]:
        lead += runs.pop(0)[1]
    rest = "".join(text for _, text in runs)
    if lead.strip() and rest.strip():
        return f"**{lead.rstrip()}**{lead[len(lead.rstrip()):]}{rest}"
    return lead + rest


def write_case(pack: Path) -> None:
    body = ET.fromstring(zipfile.ZipFile(pack).read("word/document.xml")).find(W + "body")
    blocks, number = {}, 0
    for i, block in enumerate(body):
        if block.tag == W + "tbl":
            rows = [[" ".join(text_of(p) for p in cell.iter(W + "p")) for cell in row.iter(W + "tc")] for row in block.iter(W + "tr")]
            rows.insert(1, ["---"] * len(rows[0]))
            blocks[i] = "\n".join(f"| {' | '.join(row)} |" for row in rows)
        elif block.tag == W + "p":
            style = block.find(f"{W}pPr/{W}pStyle")
            if block.find(f"{W}pPr/{W}numPr") is not None:
                number += 1
                blocks[i] = f"{label(number)}. {paragraph(block)}"
            elif i in TITLES:
                blocks[i] = f"### {text_of(block)}"
            elif style is not None and style.get(W + "val", "").startswith("Heading"):
                blocks[i] = f"#### {text_of(block)}"
            else:
                blocks[i] = paragraph(block)

    fingerprints = {}
    for name, ranges in PARTS.items():
        text = "\n\n".join(blocks[i] for first, last in ranges for i in range(first, last + 1)) + "\n"
        path = CASE / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode("utf-8"))
        fingerprints[name] = hashlib.sha256(text.encode("utf-8")).hexdigest()
    (CASE / "fingerprints.json").write_bytes((json.dumps(fingerprints, indent=2) + "\n").encode("utf-8"))


def compare(pack: Path) -> list[str]:
    """Reads the Word file again in another way, and looks for every line of the case files in it, and the reverse."""
    xml = zipfile.ZipFile(pack).read("word/document.xml").decode("utf-8")
    original, number = [], 0
    for p in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S):
        text = html.unescape("".join(re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>", p)))
        if "<w:numPr>" in p:
            number += 1
            text = f"{number}. {text}"
        if text.strip():
            original.append(text)

    # A title can also appear in the charge sheet's table, so text that is already matched is not matched again.
    problems, used = [], []
    for name in PARTS:
        lines = []
        for line in (CASE / name).read_bytes().decode("utf-8").split("\n"):
            if line.startswith("| "):
                lines += [cell for cell in line[2:-2].split(" | ") if cell != "---"]
            elif line:
                line = re.sub(r"^#+ ", "", line).replace("**", "")
                line = re.sub(r"^F(\d+)\. ", lambda m: f"{int(m[1]) + FACTS.start - 1}. ", line)
                line = re.sub(r"^Q(\d+)\. ", lambda m: f"{int(m[1]) + QUESTIONS.start - 1}. ", line)
                lines.append(line)
        at = -1
        for line in lines:
            found = next((i for i in range(at + 1, len(original)) if original[i] == line and i not in used), None)
            if found is None:
                problems.append(f"{name}: not in the Word file, or out of order: {line[:70]!r}")
            else:
                at = found
                used.append(found)

    first = next(i for i, text in enumerate(original) if text == "Required advocate output")
    last = next(i for i, text in enumerate(original) if text == "SOURCES")
    for i in sorted(set(range(first, last)) - set(used)):
        if not original[i].startswith("ASSET 0"):
            problems.append(f"In the Word file but in no case file: {original[i][:70]!r}")
    print(f"Compared {len(used)} pieces of text in {len(PARTS)} files.")
    return problems


def main() -> int:
    pack = Path(sys.argv[1])
    if hashlib.sha256(pack.read_bytes()).hexdigest() != PACK_SHA256:
        print("This is not version 1.0 of the case pack: its SHA-256 is different.")
        return 1
    covered = {i for ranges in PARTS.values() for first, last in ranges for i in range(first, last + 1)}
    assert covered | LEFT_OUT == set(range(14, 157)) | {12}, "Some blocks are neither copied nor listed as left out."
    if "--compare" not in sys.argv:
        write_case(pack)
    problems = compare(pack)
    print("\n".join(problems) or "Every word matches.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
