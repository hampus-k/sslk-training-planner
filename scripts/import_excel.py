#!/usr/bin/env python3
"""Importerar övningsbanken och passmallarna från säsongsplaneringens Excel-ark.

Användning:
    python3 -I scripts/import_excel.py <Säsongsplanering.xlsx> data/seed.json

Läser cellkommentarerna i Blad2:
  * Rad 15 är rubriker (fram-bak, sida-sida, upp-ned, roterande). Övningarna
    under dem blir övningsbanken, och kolumnen ger övningens kategori.
  * Rad 2-10 är passbeskrivningar. De blir passmallar, och rad 1 ger fokus.
  * Rad 13 (Mikaela Shiffrin m.fl.) blir kategorin "Inspiration".

Samma video förekommer i flera kolumner; övningarna slås ihop på YouTube-id
och får då flera kategorier. Google-omdirigeringslänkar packas upp.
"""
import json
import re
import sys
import unicodedata
from urllib.parse import parse_qs, unquote, urlparse

import openpyxl

CATEGORY_BY_COLUMN = {"A": "fram-bak", "B": "sida-sida", "C": "upp-ned", "D": "rotation"}
FOCUS_BY_COLUMN = {
    "A": "Balanserad och förberedd",
    "B": "Ytterskidan styr svängen",
    "C": "Anpassat rörelsemönster",
}

# Stavfel i arket som rättas vid import.
NAME_FIXES = {
    "Öppen sladdande parrallell": "Öppen sladdande parallell",
    "Koridorhas": "Korridorhas",
    "Koridorhas stavisättning": "Korridorhas med stavisättning",
    "Korridorhas med armarna utåt Prog 3": "Korridorhas med armarna utåt",
    "Javeliturn på skär": "Javelinturn på skär",
    "Hopppkortsväng med stavisättning": "Hoppkort sväng med stavisättning",
    "Norweigian drill": "Norwegian drill",
    "Stavar bakom rygg o rumpa": "Stavar bakom rygg och rumpa",
    "SIda-sida Friåkning": "Sida-sida friåkning",
    "Fram-bak Friåkning": "Fram-bak friåkning",
    "Fram bak Friåkning och kortkäpp": "Fram-bak friåkning och kortkäpp",
    "Upp-Ned Friåkning o kortkäpp": "Upp-ned friåkning och kortkäpp",
    "Enkel bana GS": "Enkel bana GS",
}

YT_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
URL_RE = re.compile(r"https?://\S+")


def clean_name(value):
    name = re.sub(r"\s+", " ", str(value)).strip()
    return NAME_FIXES.get(name, name)


def youtube_id(url):
    """Returnerar YouTube-id:t ur en länk, även ur en google.com/url-omdirigering."""
    parsed = urlparse(url)
    if parsed.netloc.endswith("google.com") and parsed.path == "/url":
        target = parse_qs(parsed.query).get("q", [""])[0]
        return youtube_id(unquote(target))
    if parsed.netloc.endswith("youtu.be"):
        vid = parsed.path.lstrip("/")[:11]
    elif "youtube" in parsed.netloc:
        vid = parse_qs(parsed.query).get("v", [""])[0]
    else:
        return None
    return vid if YT_ID.match(vid) else None


def playlist_index(url):
    parsed = urlparse(url)
    if parsed.netloc.endswith("google.com"):
        parsed = urlparse(unquote(parse_qs(parsed.query).get("q", [""])[0]))
    idx = parse_qs(parsed.query).get("index", [None])[0]
    return int(idx) if idx and idx.isdigit() else None


def comment_body(comment):
    """Tar bort Excels förklarande text kring trådade kommentarer."""
    text = comment.text
    if "Comment:" in text:
        text = text.split("Comment:", 1)[1]
    return text.strip()


def slug(text):
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", norm.lower()).strip("-")[:60]


def main(src, dst):
    wb = openpyxl.load_workbook(src)
    ws = wb["Blad2"]

    exercises = {}  # youtubeId -> exercise
    used_ids = set()

    def unique_id(base):
        candidate, n = base, 2
        while candidate in used_ids:
            candidate = f"{base}-{n}"
            n += 1
        used_ids.add(candidate)
        return candidate

    def add_exercise(name, vid, category):
        ex = exercises.get(vid)
        if ex is None:
            ex = exercises[vid] = {
                "id": unique_id(slug(name) or vid.lower()),
                "name": name,
                "youtubeId": vid,
                "categories": [],
                "description": "",
            }
        if category and category not in ex["categories"]:
            ex["categories"].append(category)
        return ex

    # Övningsbanken: rad 13 och rad 16 och nedåt.
    for row in ws.iter_rows(min_row=13):
        for cell in row:
            if not cell.comment or cell.value is None:
                continue
            urls = URL_RE.findall(comment_body(cell.comment))
            vid = next((v for v in map(youtube_id, urls) if v), None)
            if not vid:
                continue
            category = "inspiration" if cell.row == 13 else CATEGORY_BY_COLUMN.get(cell.column_letter)
            add_exercise(clean_name(cell.value), vid, category)

    # Passmallar: rad 2-12.
    templates = []
    for row in ws.iter_rows(min_row=2, max_row=12):
        for cell in row:
            if not cell.comment or cell.value is None:
                continue
            body = comment_body(cell.comment)
            urls = URL_RE.findall(body)
            refs = []
            for url in urls:
                vid = youtube_id(url)
                if not vid:
                    continue
                if vid not in exercises:
                    # Videon finns bara i en passbeskrivning; tränaren får döpa den.
                    idx = playlist_index(url)
                    label = f"Övning nr {idx} i spellistan" if idx else f"Övning {vid}"
                    ex = add_exercise(label, vid, None)
                    ex["needsName"] = True
                refs.append({"exerciseId": exercises[vid]["id"], "text": ""})
            description = URL_RE.sub("", body)
            description = re.sub(r"[ \t\xa0]+", " ", description)
            description = re.sub(r"\n\s*\n+", "\n", description).strip()
            title = clean_name(cell.value)
            templates.append({
                "id": slug(f"{title}-{cell.coordinate}"),
                "title": title,
                "focus": FOCUS_BY_COLUMN.get(cell.column_letter, ""),
                "description": description,
                "exercises": refs,
            })

    out = {"exercises": list(exercises.values()), "templates": templates}
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    unnamed = sum(1 for e in exercises.values() if e.get("needsName"))
    print(f"{len(exercises)} övningar ({unnamed} saknar namn), {len(templates)} passmallar -> {dst}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
