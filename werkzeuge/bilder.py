"""Erzeugt aus den Originalfotos (bilder-quellen/, nur lokal) die WebP-Dateien in img/.

Aufruf (aus dem Projektordner):  python werkzeuge/bilder.py

Liest werkzeuge/bilder.json. Je Foto: auf das Seitenverhältnis der Rolle zuschneiden (Hero 3:2,
Galerie 4:3) um den Fokuspunkt, dann in drei Breiten speichern: <ziel>-640.webp, -1280.webp, -2000.webp.
Läuft nur lokal, nicht in der CI; die Ausgabe wird committet. Benötigt Pillow.
"""
import json
import sys
from pathlib import Path

from PIL import Image

WURZEL = Path(__file__).resolve().parent.parent
BREITEN = (640, 1280, 2000)
VERHAELTNIS = {"hero": (3, 2), "galerie": (4, 3)}
QUALITAET = 80
MAX_KB = 600  # größte Datei (Hero 2000) darf bis hierhin; steht auch im Test tests/bilder.test.mjs


def zuschneiden(bild: Image.Image, rolle: str, fokus) -> Image.Image:
    """Größtmöglichen Ausschnitt im Seitenverhältnis der Rolle, um den Fokuspunkt (0 bis 1) gelegt."""
    zb, zh = VERHAELTNIS[rolle]
    b, h = bild.size
    if b * zh >= h * zb:  # Bild breiter als Ziel: Breite kürzen
        neu_b, neu_h = round(h * zb / zh), h
    else:  # Bild höher als Ziel: Höhe kürzen
        neu_b, neu_h = b, round(b * zh / zb)
    links = min(max(round(fokus[0] * b - neu_b / 2), 0), b - neu_b)
    oben = min(max(round(fokus[1] * h - neu_h / 2), 0), h - neu_h)
    return bild.crop((links, oben, links + neu_b, oben + neu_h))


def main() -> int:
    eintraege = json.loads((WURZEL / "werkzeuge" / "bilder.json").read_text(encoding="utf-8"))
    fehler = []
    print(f"{'Datei':44} {'Maß':>10} {'KB':>5}")
    for e in eintraege:
        quelle = WURZEL / e["quelle"]
        if not quelle.exists():
            fehler.append(f"Quelle fehlt: {e['quelle']}")
            continue
        with Image.open(quelle) as original:
            ausschnitt = zuschneiden(original.convert("RGB"), e["rolle"], e["fokus"])
        if ausschnitt.width < max(BREITEN):
            fehler.append(f"{e['quelle']}: Ausschnitt nur {ausschnitt.width} px breit, nötig {max(BREITEN)}")
            continue
        zb, zh = VERHAELTNIS[e["rolle"]]
        for breite in BREITEN:
            hoehe = round(breite * zh / zb)
            ziel = WURZEL / f"{e['ziel']}-{breite}.webp"
            ziel.parent.mkdir(parents=True, exist_ok=True)
            ausschnitt.resize((breite, hoehe), Image.LANCZOS).save(ziel, "WEBP", quality=QUALITAET, method=6)
            kb = ziel.stat().st_size / 1024
            print(f"{e['ziel'] + '-' + str(breite) + '.webp':44} {breite:>5}x{hoehe:<4} {kb:5.0f}")
            if kb > MAX_KB:
                fehler.append(f"{ziel.name} ist {kb:.0f} KB, erlaubt {MAX_KB}")
    for f in fehler:
        print("FEHLER:", f, file=sys.stderr)
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
