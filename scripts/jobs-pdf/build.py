"""
Builds apps/web/src/lib/jobs-offices.json from the Animal Husbandry letter (gramvikas bahystrot letter-1.pdf):
every state-level and local-level veterinary dispensary with its district, taluka and whether a Group D
employee is working there ("आहे") or not ("नाही" = vacant).

    pip install pymupdf
    python scripts/jobs-pdf/build.py "<path to letter-1.pdf>"

The PDF's Marathi text uses a legacy glyph encoding; decode.py turns it into Unicode.
"""
import json, re, sys, collections
from pathlib import Path
import fitz  # PyMuPDF
from decode import decode

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/web/src/lib/jobs-offices.json"
JOBS_TS = ROOT / "apps/web/src/lib/jobs.ts"
BOUNDS = [75, 135, 210, 275, 465]  # x where each column starts: serial | division | district | taluka | name | status
DIVS = ["छत्रपती संभाजीनगर", "अमरावती", "नागपूर", "नाशिक", "पुणे", "मुंबई", "लातूर"]
DISTRICT_FIX = {"वधा": "वर्धा", "सिंधुदुग": "सिंधुदुर्ग"}   # reph glyph lost by the text layer
TALUKA_FIX = {("वर्धा", "करंजा"): "कारंजा"}                    # same taluka, spelled two ways in the PDF


def lines_of(doc):
    for pno in range(doc.page_count):
        spans = []
        for b in doc[pno].get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                for s in l["spans"]:
                    if s["text"].strip():
                        spans.append(((s["bbox"][1] + s["bbox"][3]) / 2, s["bbox"][0], s["bbox"][2], s["text"]))
        spans.sort()
        cur = []
        for sp in spans + [(1e9, 0, 0, "")]:
            if cur and sp[0] - cur[-1][0] > 4:
                cols = [[] for _ in range(6)]
                for _, x0, x1, t in sorted(cur, key=lambda s: s[1]):
                    cols[sum(x0 >= b for b in BOUNDS)].append((x0, x1, t))
                yield pno, [decode(join(c)) for c in cols]
                cur = []
            cur.append(sp)


def join(cells):
    out, last = "", None
    for x0, x1, t in cells:
        out += t if last is not None and x0 - last < 1.0 else (" " + t if out else t)
        last = x1
    return out


def main(pdf):
    slugs = dict(re.findall(r'row\("([^"]+)", "([^"]+)"', JOBS_TS.read_text(encoding="utf-8")))
    by_mr = {mr: "multipurpose-worker-" + re.sub(r"[^a-z]+", "-", en.lower()).strip("-") for en, mr in slugs.items()}
    lines = list(lines_of(fitz.open(pdf)))
    rows = []
    for i, (p, c) in enumerate(lines):
        if not re.fullmatch(r"\d+", c[0]):
            continue
        div, dist, tal, name, st = c[1], c[2], c[3], c[4], c[5]
        if dist.startswith("छत्रपती संभाजीनगरछत्रपती संभाजीनगर"):  # page where the columns run together
            dist, tal = "छत्रपती संभाजीनगर", "छत्रपती संभाजीनगर"
        if not dist:
            for dv in DIVS:
                if div.startswith(dv) and len(div) > len(dv):
                    div, dist = dv, div[len(dv):].strip()
                    break
        q = i + 1  # names that wrap onto the next line
        while q < len(lines) and lines[q][0] == p and not lines[q][1][0] and lines[q][1][4] and not any(lines[q][1][1:4]):
            name += " " + lines[q][1][4]
            q += 1
        m = re.search(r"(आहे|नाही)$", name)
        if st not in ("आहे", "नाही") and m:
            st, name = m.group(1), name[: m.start()]
        dist = DISTRICT_FIX.get(dist, dist)
        tal = TALUKA_FIX.get((dist, tal), tal)
        kind = "S" if "राज्य" in name.split(",")[0] else "L"
        office = re.sub(r"^.*?\)\s*,?\s*", "", name).strip(" ,")
        if dist not in by_mr:
            sys.exit(f"Unknown district {dist!r} on page {p + 1}")
        if not (tal and office):
            sys.exit(f"Incomplete row on page {p + 1}: {c}")
        # A blank status (one row, Thane / Shahapur / Birwadi) means no Group D employee was reported: vacant.
        rows.append((by_mr[dist], tal, office, kind, st != "आहे"))

    data = collections.OrderedDict()
    for n, (slug, tal, office, kind, vacant) in enumerate(rows, 1):
        data.setdefault(slug, collections.OrderedDict()).setdefault(tal, []).append([f"o{n:04d}", office, kind, 1 if vacant else 0])
    totals = collections.Counter((k, v) for _, _, _, k, v in rows)
    print(f"{len(rows)} dispensaries, {sum(len(t) for t in data.values())} talukas; state vacant {totals[('S', True)]} of {totals[('S', True)] + totals[('S', False)]}, local vacant {totals[('L', True)]} of {totals[('L', True)] + totals[('L', False)]}")
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("wrote", OUT)


if __name__ == "__main__":
    main(sys.argv[1])
