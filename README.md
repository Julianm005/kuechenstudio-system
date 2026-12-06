# Küchenstudio-Website-System

**Eine komplette Website für ein Küchenstudio entsteht aus einer einzigen JSON-Datei plus einem austauschbaren Design-Layer, und sie hält sich aus ihren Daten selbst aktuell.**

Reines HTML, CSS und Vanilla JavaScript. Kein Framework, keine Pakete, keine externen Schriften oder Bilder. Die Demo läuft ohne Build; für die fertigen Seiten gibt es ein kleines Build-Skript in reinem Node (`build.mjs`, nur Node-Bordmittel).

> **Alle Studios, Namen, Adressen, Telefonnummern und E-Mail-Adressen sind erfunden.** Herstellernamen stehen nur als Text, ohne Logos.

**Live-Demo: https://julianm005.github.io/kuechenstudio-system/**

![Datums-Simulator: Das Datum wird vom 16.11.2026 bis 08.01.2027 vorgespult. Hinweisleiste, Öffnungsstatus und Aktionen ändern sich von selbst.](readme-bilder/datums-simulator.gif)

*Der Datums-Simulator: Beim Vorspulen erscheinen Hinweise (Buß- und Bettag, Betriebsferien), der Öffnungsstatus wechselt und Aktionen blenden sich aus. (Aufgenommen mit Playwright aus der Demo.)*

| | |
|---|---|
| ![Küchenwerk Elbtal im Design Modern am Desktop](readme-bilder/01-desktop-modern.png) | ![Handy-Ansicht von Küchenwerk Elbtal](readme-bilder/04-handy.png) |
| Desktop, Design „Modern“ | Handy-Ansicht |
| ![Die drei Studios in drei Designs nebeneinander](readme-bilder/05-alle-studios.png) | ![Qualitäts-Check von Landhausküchen Moritzburg mit zwei Warnungen](readme-bilder/06-qualitaets-check.png) |
| „Alle Studios“: drei Designs, drei Handy-Layouts | Qualitäts-Check (9/11, zwei absichtliche Warnungen) |
| ![Chat mit dem Concierge](readme-bilder/07-concierge-chat.png) | ![Änderungen: Entwurf mit Vorher- und Nachher-Vorschau](readme-bilder/09-vorher-nachher.png) |
| Chat mit dem Concierge | Entwurf mit Vorher/Nachher vor der Freigabe |

Weitere Designs: [Landhaus](readme-bilder/02-desktop-landhaus.png), [Atelier](readme-bilder/03-desktop-atelier.png).

<!-- TODO ergänzen: Lighthouse-Screenshot -->


## So funktioniert's

```
data/<studio>.json ──► js/render.js ──► HTML-Bausteine ──► css/base.css + css/themes/<design>.css
   (Inhalt)            (Bausteine)                          (Layout)        (nur Variablen)
        │
        ├──► js/jsonld.js   schema.org-Daten (FurnitureStore) im <head>
        └──► js/check.js    Qualitäts-Check mit 11 Prüfungen
```

**Wie die Seiten entstehen:**

1. **Demo (Browser):** `index.html` lädt die JSON-Dateien und rendert live. Datum, Editor und Ansichten ändern die Seite ohne Neuladen.
2. **Fertige Seiten (Build):** `node build.mjs` prüft jede Studio-Datei (**Schema** = stimmt die Form, **Qualitäts-Check** = stimmt der Inhalt) und schreibt aus denselben Bausteinen statische HTML-Seiten nach `_site/`: je Studio eine Startseite und je Nachbarort eine echte Seite (`/<studio>/kuechenstudio-<ort>/`), dazu `sitemap.xml`. Ist etwas ungültig, bricht der Build ab und es wird nichts geschrieben.
3. **Pipeline:** Eine GitHub Action führt bei jedem Push Tests und Build aus und veröffentlicht `main`. Nachts baut sie neu, damit die Seiten das Datum von heute kennen. Auf den fertigen Seiten rendert `js/seite.js` die zeitabhängigen Teile (Öffnungsstatus, Aktionen, Schließhinweis, Terminzeiten) beim Laden mit dem echten Berliner Datum neu; ohne JavaScript bleibt das HTML im Stand des Builds.

- **Inhalt:** Eine JSON-Datei pro Studio (Adresse, Küchen, Team, Aktionen, Öffnungszeiten, Schließtage, Nachbarorte, FAQ).
- **Bausteine:** `render.js` erzeugt daraus Header, Hero, Aktionen, Vorteile, Galerie, Marken, Team, Öffnungszeiten, FAQ, Nachbarorte und Footer.
- **Design-Layer:** `base.css` benutzt ausschließlich CSS-Variablen. Jedes Theme (`modern`, `landhaus`, `atelier`) setzt nur diese Variablen plus wenige gezielte Überschreibungen. Die Studio-Farbe aus dem JSON gilt nur im Standard-Design des Studios, damit fremde Kombinationen lesbar bleiben.
- **Bilder:** Hero und Küchenkarten zeigen Fotos (`hero.bild`, `kuechen[].bild` im JSON: Pfad ohne Breite und Endung, Urheber, beim Hero der Alt-Text). Aus jedem Original entstehen einmalig lokal (`werkzeuge/bilder.py`) drei WebP-Dateien (640, 1280, 2000 Pixel breit); das Markup bekommt `srcset`, `sizes`, `width` und `height`, der Hero lädt sofort (`fetchpriority="high"`), die übrigen Bilder verzögert. Hat ein Eintrag kein Foto, springt das SVG ein (`js/kitchen-art.js`, aus den Farbwerten im JSON, Stile *grifflos*, *landhaus*, *insel*); nur dort gibt es den Farbwähler „Probieren Sie es aus“. Der Alt-Text steht bei Küchen in `alt`, beim Hero in `hero.bild.alt`; Qualitäts-Check 5 prüft beides.
- **Responsiv:** über CSS Container Queries statt Media Queries. Deshalb stimmt das Mobil-Layout auch in der Handy-Vorschau und in „Alle Studios“, ganz ohne iframes.
- **Änderungen und Concierge:** Nichts geht live, ohne geprüft und freigegeben zu sein. Eingaben im Editor und Wünsche im Chat landen als Entwurf (Operationen auf der JSON-Struktur), werden gegen Schema und Qualitäts-Check geprüft, als Vorher/Nachher gezeigt und erst mit „Freigeben“ übernommen; jede Freigabe steht im Verlauf und lässt sich zurücknehmen. Der Concierge arbeitet mit Regeln statt mit einem Sprachmodell und erzeugt nur solche Entwürfe. In der Demo bleibt das im Browser (`localStorage`); die Dateien in `data/` schreibt sie nie.

## Die Probleme aus der Marktstudie und wie die Demo sie löst

Grundlage: die Marktstudie von Noonu (Juli 2026, <https://www.noonu.ai/marktstudie/>). Noonu hat nach eigenen Angaben 2.321 Küchenstudio-Websites ausgewertet. Die Zahlen unten (67 %, 54 %, 6 %) stammen von dort, nicht aus einer eigenen Erhebung; „6 von 10 Besuchen vom Handy“ nennt Noonu auf seiner Startseite als eigene Auswertung seiner Kundenwebsites (Oktober 2026).

| Problem | Lösung in der Demo |
|---|---|
| **Veraltete Inhalte:** abgelaufene Aktionen, alte Jahreszahlen | Aktionen haben `gueltigAb`/`gueltigBis` und blenden sich selbst ein und aus. Der Qualitäts-Check findet Jahreszahlen wie „Küchenneuheiten 2025“. |
| **Schwache lokale Suche:** 67 % ohne Seiten für Nachbarorte, 54 % ohne Ort im Seitentitel | Für jeden Nachbarort entsteht automatisch eine eigene Seite mit eigenem Titel (`#/<studio>/<design>/ort/<slug>`). Der Check prüft den Ort im Titel und mindestens 3 Ortsseiten. |
| **Mobil:** 6 von 10 Besuchen kommen vom Handy | Mobile-first-Layout, große Tipp-Ziele, klickbare Telefonnummer und E-Mail. Handy-Ansicht und „Alle Studios“ zeigen das direkt. |
| **Öffnungszeiten und Schließtage** fehlen oder sind falsch, auch bei Google | Live-Badge „Jetzt geöffnet · bis 18:00“, Hinweis auf kommende Betriebsferien, und Schließtage gehen als `specialOpeningHoursSpecification` in die schema.org-Daten. Gesetzliche Feiertage (Feld `bundesland`, derzeit Sachsen) kommen von selbst dazu: Status, Hinweisleiste, Terminzeiten und schema.org-Daten kennen sie, ohne dass jemand sie einträgt. |

**Abgrenzung zu KI-Baukästen:** Die erstellen schnell einen ersten Entwurf, aber die Pflege danach bleibt beim Kunden. Diese Demo zeigt eine Website, die sich aus ihren Daten selbst aktuell hält.

## Die Demo ausprobieren

Oben steht die Demo-Leiste (bewusst grau und klar von der Website getrennt). Sie ist in drei Gruppen gegliedert: **Auswahl** (Studio, Design, Ansicht, Vergleich), **Zeit** (Datum, Zeitraffer, Zeitstrahl) und **Werkzeuge** (Qualitäts-Check, Daten, Live-Editor, Chat, Änderungen, + Studio). Auf Fenstern ab 1000 px belegt sie höchstens drei Zeilen. Auf dem Handy bleibt die Zeitsteuerung sichtbar, Auswahl und Werkzeuge klappen hinter „Steuerung“ auf.

Beim ersten Besuch erklärt ein Hinweis die Demo und bietet drei Schnellwahl-Knöpfe: **Nächste Änderung** springt auf das Datum, an dem sich auf der Seite als Nächstes etwas ändert, **Daten ansehen** öffnet das JSON, **Neues Studio** das Formular zum Anlegen. Der Hinweis verschwindet nach der ersten Benutzung und kommt nur wieder, wenn der Browser-Speicher gesperrt ist.

- **Studio und Design** wechseln unabhängig voneinander. Die Designs ändern nicht nur Farben und Schrift, sondern auch den Aufbau von Hero und Galerie (Text links und Bild rechts, zentrierter Hero, große Einzelbilder). Alle drei Designs teilen sich dieselben Bausteine und Tokens, beschrieben in [`DESIGN.md`](DESIGN.md). Der Zustand steht in der URL, z. B. `#/kuechenwerk-elbtal/atelier`, damit Links teilbar sind.
- **Zeitstrahl und Zeitraffer:** Ein Regler über den Zeitraum aller Aktionen und Schließzeiträume (mit Puffer, derzeit etwa August 2026 bis Februar 2027) mit Balken für Aktionen (blau) und Schließzeiträume (rot). Ziehen oder „Zeitraffer“ drücken, und die Seite altert live: Aktionen verschwinden und erscheinen, der Öffnungsstatus wechselt. Jede Änderung meldet die Demo in Worten („… ist abgelaufen und wurde automatisch ausgeblendet“). Die Zeile „Nächste Änderung“ nennt das nächste Ereignis, in „Alle Studios“ mit Studioname. Weicht das Datum vom echten Heute ab, steht dort zusätzlich, in wie vielen Punkten sich die Seite gegenüber heute unterscheidet („Simuliert 05.01.2027: 2 Änderungen gegenüber heute …“). Eine Aktion, die zwischen heute und dem Datum beginnt und endet, zählt dabei nicht. Die Uhrzeit bleibt die echte. Alternativ das Datumsfeld, z. B. 16.11.2026, 28.12.2026 oder 05.01.2027.
- **Ansicht:** Desktop, Handy (390 px) oder alle Studios nebeneinander.
- **Vergleich: typische Website:** Zeigt dasselbe Studio so, wie die Marktstudie typische Seiten beschreibt: abgelaufene Aktion noch sichtbar, kein Live-Status, keine Ortsseiten. Rote Markierungen zählen die Probleme.
- **Seitenpanels:** Qualitäts-Check, Daten, Live-Editor, Chat, Änderungen und „+ Studio“ öffnen als Spalte rechts. Wo neben dem Panel mindestens 720 px für die Website bleiben (ab etwa 1170 px Fensterbreite beim schmalen, ab 1430 px beim breiten Panel), steht es neben der Website und die Seite bricht um. Bei weniger Platz überlagert es die Seite. Mit Escape schließt es.
- **Live-Editor:** Öffnungszeiten, Aktionen, Schließzeiträume, Küchenfarben und Nachbarorte ändern, und Website, Qualitäts-Check und schema.org-Daten reagieren sofort. Der Editor ändert nichts direkt: Seine Eingaben sammeln sich als **Entwurf**. Live ist erst, was im Panel „Änderungen“ freigegeben wird.
- **Änderungen (Entwurf, Vorschau, Freigabe, Verlauf):** Das Panel listet den Entwurf in Klartext („Samstag (bis): bisher 14:00, neu 15:30“) und prüft ihn, bevor etwas live geht: Schema auf dem Ergebnis, Zusammenhänge (Ende nach Beginn, Titel nicht leer) und der Qualitäts-Check; Fehler sperren „Freigeben“ und nennen den Grund, neue Warnungen werden angezeigt. Die Vorschau lässt sich auf **Vorher** (live), **Nachher** (Entwurf, geänderte Abschnitte sind markiert) oder **Beide** nebeneinander stellen. „Freigeben“ übernimmt den Entwurf und schreibt einen Eintrag in den **Verlauf** (Zeit, Urheber, Änderungen, Qualitäts-Check vorher/nachher). „Rücknehmen“ macht eine freigegebene Änderung als neuen Entwurf rückgängig, aber nur, wenn die Stelle seitdem nicht erneut geändert wurde; sonst ist der Knopf gesperrt und erklärt warum. Die freigegebene Fassung lässt sich als JSON herunterladen oder kopieren, „Auf Ausgangsstand zurücksetzen“ (mit Bestätigung) verwirft alles. Stand und Verlauf der drei mitgelieferten Studios bleiben im Browser (`localStorage`) erhalten; gelingt das Speichern nicht, steht das dauerhaft im Verlauf.
- **Chat mit dem Concierge:** Das Studio schreibt, was sich ändern soll („Samstags nur noch bis 14 Uhr“, „Vom 24.12. bis 1.1. Betriebsferien“, „Neue Aktion: 10 % auf alle Geräte bis 31.1.“, „Neu im Team: Lisa Hoffmann, Küchenplanerin“). Der Concierge versteht Öffnungszeiten, Schließzeiten, Aktionen, Team, Kontakt, Slogan, Marken, Einzugsorte, häufige Fragen und neue Küchen, fragt nach, wenn etwas fehlt („Bis wann soll die Aktion laufen?“), und nimmt Korrekturen an („mach 13:30“, „doch nicht“). Er ändert nichts selbst: Sein Ergebnis landet als **Entwurf** im Panel „Änderungen“ (Urheber „Concierge“), geprüft und freigegeben wird dort wie bei jeder anderen Änderung. Design, Texte der Startseite, Seitentitel, Kundenstimmen und vorhandene Küchen ändert der Chat nicht; dort antwortet er „Das ändere ich nicht selbst“.
- **Qualitäts-Check:** 11 Prüfungen mit ✅ in Ordnung, ⚙️ automatisch gelöst, ⚠️ Warnung, ❌ Fehler. Küchenwerk Elbtal und Atelier Kochraum erreichen 11/11, Landhausküchen Moritzburg zeigt bewusst zwei Warnungen (9/11). Zwei Prüfungen finden Platzhaltertexte („TODO“, „Lorem“, „Musterstraße“, „00000“) und messen den Kontrast der Akzentfarbe als Textfarbe (4,5:1). Bei Warnungen, für die der Editor ein Feld hat, springt „Im Editor beheben“ direkt dorthin; für Straße und PLZ (Platzhalter) gibt es im Editor kein Feld, und die Kontrast-Warnung hat keinen Knopf, weil der Editor kein Akzentfeld hat.
- **Daten (JSON):** das Studio-JSON, das daraus erzeugte JSON-LD und „So sieht die Suche dich“, eine neutrale Vorschau, wie Suchmaschinen Name, Status, Öffnungszeiten und Einzugsgebiet aus den strukturierten Daten lesen.
- **+ Studio:** Ein neues Studio entsteht aus einer Vorlage in Sekunden. Der Check zeigt danach, was noch fehlt. Hat die gewählte Akzentfarbe als Textfarbe zu wenig Kontrast zum Hintergrund (unter 4,5:1), warnt Prüfung 11 im Qualitäts-Check.
- **Auf der Website selbst:** Hinweisleiste über dem Kopf, wenn eine Schließzeit läuft oder in den nächsten 30 Tagen beginnt, bei einem Feiertag 14 Tage vorher (aus den Daten, schließbar), Status-Pille mit Live-Status, Beratungstermin-Formular (nur freie Zeiten innerhalb der Öffnungszeiten, Schließtage gesperrt), Farbwähler unter dem Hero-Bild (nur ohne Foto) und auf dem Handy eine feste Schnellleiste (Anrufen, Termin, Besuch).

## Lokal starten

Die JSON-Dateien werden mit `fetch()` geladen, deshalb funktioniert `index.html` nicht direkt per Doppelklick. Einen einfachen Server im Projektordner starten:

```
python -m http.server 8000
```

oder

```
npx serve .
```

(`npx` lädt dafür ein npm-Paket. Das Projekt selbst braucht keins.)

Dann `http://localhost:8000` öffnen (die Demo, live gerendert).

Tests und fertige Seiten (Node 22, keine Pakete nötig):

```
node --test tests/*.test.mjs
node build.mjs
python -m http.server 8000 -d _site
```

`node build.mjs --datum=2026-11-16` baut für ein anderes Datum, `--ziel=ordner` schreibt woandershin. Das Muster `tests/*.test.mjs` ist nötig: Der Aufruf ohne Muster scheitert unter Windows.

## Neues Studio anlegen in 2 Minuten

1. Eine bestehende Datei aus `data/` kopieren, z. B. `kuechenwerk-elbtal.json` nach `data/mein-studio.json`.
2. Darin `id` (gleich dem Dateinamen), `name`, `theme` (`modern`, `landhaus` oder `atelier`), `akzent`, Kontakt, Texte, Küchen (Farben und Stil), Team, Aktionen, Öffnungszeiten, Schließtage und Nachbarorte anpassen.
3. Die ID in `js/studios.js` in die Liste `STUDIO_IDS` eintragen.

Fertig: Das Studio erscheint in der Auswahl und in „Alle Studios“, bekommt Ortsseiten, schema.org-Daten und einen Qualitäts-Check.

## Projektstruktur

```
index.html
build.mjs             baut die fertigen Seiten nach _site/ (Schema + Check als Tor)
.github/workflows/    GitHub Action: Tests, Build, Veröffentlichung, Nachtbau
data/                 eine JSON-Datei pro Studio, dazu studio.schema.json (Form der Daten)
img/                  Fotos als WebP (3 Breiten je Foto) und CREDITS.txt (Bildnachweis)
readme-bilder/        Screenshots und GIF für diese README (nicht Teil der Seite)
werkzeuge/            bilder.py und bilder.json: Originale zuschneiden und in WebP umwandeln (nur lokal, braucht Python mit Pillow)
DESIGN.md             Design-Vorlage: Tokens (Farben, Typo, Abstände, Radien, Schatten) und Bausteinregeln
css/base.css          Layout und Bausteine (nur Tokens; Standardwerte im Block oben)
css/themes/           modern.css, landhaus.css, atelier.css
css/demo.css          Demo-Leiste, Panels, Geräterahmen (getrennt von der Website)
js/app.js             Laden, Zustand (URL-Hash), Demo-Leiste, Panels
js/studios.js         Liste der Studios und Themes
js/seite.js           läuft auf den fertigen Seiten: zeitabhängige Teile mit echtem Datum neu rendern
js/schema.js          prüft die Daten gegen das Schema (Browser und Node)
js/render.js          Website aus JSON rendern (Routen und zeitabhängige Inseln)
js/bild.js            Foto als <img> mit srcset, sizes, width und height
js/text.js            kleine Textfunktionen (HTML maskieren)
js/website.js         Verhalten der Website: Sprünge, Farbwähler, Terminformular, Hinweisleiste schließen
js/zeit.js            Datum, Öffnungsstatus, Schließtage, Änderungen zwischen zwei Daten
js/feiertage.js       Osterformel und gesetzliche Feiertage je Bundesland
js/zeitstrahl.js      Balken für den Zeitstrahl
js/passend.js         Überschriften so verkleinern, dass lange Wörter nicht mitten im Wort brechen
js/meldungen.js       Meldungen der Demo (Live-Region)
js/editor.js          Live-Editor: Formular, Eingaben in Operationen umwandeln
js/concierge/        Concierge-Chat: Regeln (Zeiten, Aktionen, Team …), Gespräch mit Rückfragen und Korrektur, Panel, optionale lokale KI
js/aenderung.js       Änderungsmodell: Operationen anwenden, umkehren, beschreiben, Entwurf prüfen, Konfliktprüfung
js/verlauf.js         Stand und Verlauf je Studio im Browser speichern
js/termin.js          mögliche Beratungstermine
js/suche.js           „So sieht die Suche dich“
js/kitchen-art.js     SVG-Küchen aus Farbwerten
js/jsonld.js          schema.org-Daten
js/check.js           Qualitäts-Check
tests/                22 Testdateien, Aufruf `node --test tests/*.test.mjs` (u. a. Schema, Zeit, Feiertage, Render, JSON-LD, Qualitäts-Check, Design/Kontrast, Build, Änderungsmodell, Verlauf, Editor, Concierge, Bilder)
```

## Ehrliche Grenzen der Demo

- **Eines der zwölf Bilder ist kein Foto.** Der Hero des Studios „Atelier Kochraum“ ist mit Gemini erzeugt (KI-generiert, kein echtes Foto); es steht so im Bildnachweis und im Feld `credit`. Auf der Seite selbst steht kein sichtbarer Hinweis neben dem Bild.
- **Foto und Küchendaten können sich widersprechen.** Bei Küchen mit Foto sind `front`, `arbeitsplatte`, `wand` und `stil` nur Ersatz für das SVG und auf der Seite unsichtbar (die Karten haben keine Farbpunkte). Titel, Beschreibung und Alt-Text wurden an das Foto angepasst, die IDs der Küchen (zum Beispiel `weiss-insel`) und `stil` nicht; entfernt jemand ein Foto, passen Text und SVG nicht mehr zusammen. Die Herstellernamen der Karten sind Text und gehören nicht zu den Fotos.
- **Fotos sind weder im Editor noch im Chat änderbar.** Neue Küchen aus dem Chat haben kein Foto und zeigen das SVG (nur die lokale KI-Option `?ki` könnte ein `bild` mitschicken und wird dabei nicht gefiltert). Der Editor zeigt die Farbfelder auch bei Küchen mit Foto; Änderungen daran sind auf der Seite unsichtbar, erscheinen aber als Änderung. Ein leerer Alt-Text des Hero-Fotos lässt sich in der Demo nicht beheben, nur in der Datei.
- **Den Farbwähler gibt es nur ohne Foto.** In den drei Demo-Studios erscheint er nicht mehr, weil alle Heroes Fotos haben; ein neues Studio über „+ Studio“ ohne Foto zeigt ihn.
- **Die Bildwahl (`sizes`) schätzt über die Fensterbreite.** Container Queries gibt es bei `sizes` nicht; im Handyrahmen und in „Alle Studios“ lädt der Browser deshalb größere Dateien als nötig, und in „Alle Studios“ laden drei Heroes mit hoher Priorität. Der Hero rechnet vorsichtig mit voller Inhaltsbreite, damit auch einspaltige Themes scharf bleiben.
- **Die Scroll-Animationen brauchen einen aktuellen Browser.** Das Einblenden der Abschnitte und das Einfahren der Handy-Leiste laufen über CSS-Scroll-Zeitleisten (`animation-timeline`). Browser ohne diese Funktion zeigen alles sofort, ohne Animation; bei „weniger Bewegung“ ebenso.
- **Alle Seiten sind `noindex`.** Die Studios sind erfunden; indexierbare Seiten mit Adresse, Telefonnummer und LocalBusiness-Daten könnten als echte Firmen in Suchergebnissen auftauchen. Darum stehen `<meta name="robots" content="noindex">` auf den fertigen Seiten und in der Demo. Folge: Das Lighthouse-Audit „is-crawlable“ fällt bewusst durch, SEO liegt unter 95. Bei der letzten Messung bestanden alle übrigen SEO-Prüfungen. Im echten Betrieb gäbe es kein `noindex`. Die `sitemap.xml` entsteht trotzdem, um das Prinzip zu zeigen.
- **Ortsseiten sind jetzt echte Seiten, wirken in der Suche aber wegen `noindex` nicht:** Der Build erzeugt sie als eigene HTML-Dateien (`/<studio>/kuechenstudio-<ort>/`). In der Demo leben sie weiter hinter dem `#`. Die Texte je Ort sind kurz; echte Ortsseiten bräuchten mehr eigenen Inhalt.
- **Der Nachtbau stoppt nach 60 Tagen ohne Aktivität im Repository** (GitHub deaktiviert geplante Workflows). Dann bleibt das HTML im Stand des letzten Builds; mit JavaScript korrigiert `seite.js` die zeitabhängigen Teile weiter, ohne JavaScript wirkt die Seite veraltet.
- **Der Validator prüft nur eine Teilmenge von JSON Schema** (`type`, `required`, `properties`, `additionalProperties`, `items`, `enum`, `pattern`, `minimum`, `maximum`, `minItems`, `maxItems`). Ein unbekanntes Schlüsselwort im Schema wirft einen Fehler, statt still ignoriert zu werden. Das Schema prüft die Form, der Qualitäts-Check den Inhalt.
- **Kundenstimmen sind erfunden** und stehen nur als Text auf der Seite. Sie sind absichtlich nicht Teil der schema.org-Daten, denn erfundene Bewertungen in strukturierten Daten wären ein Verstoß gegen die Richtlinien der Suchmaschinen.
- **Das Terminformular sendet nichts.** Es zeigt nur, wie Öffnungszeiten und Schließtage die Auswahl steuern.
- **Die Freigabe wirkt nur im Browser, und nur in diesem Browser.** In der Demo wirkt die Freigabe im Browser; im echten Betrieb würde daraus ein Commit in `data/`, den die Pipeline prüft und baut. Die Dateien in `data/` schreibt die Demo nie; der Export ist eine heruntergeladene JSON-Datei. Ändern sich die Originaldaten (neuer Build), wird ein gespeicherter Stand verworfen. Neu angelegte Studios („+ Studio“) werden nicht gespeichert, und ein offener Entwurf geht beim Neuladen verloren.
- **Markierungen der Änderungen sind abschnittsweise,** nicht pro Eintrag; gelöschte Einträge sieht man nur in der Ansicht „Beide“. „Alle Studios“ zeigt nur den freigegebenen Stand. Bei „Beide“ ist die linke Seite (Vorher) nur zum Ansehen.
- **Der Concierge versteht nur geübte Sätze.** Er arbeitet mit Regeln, nicht mit einem Sprachmodell: Stichwörter, Datums- und Uhrzeitmuster, kleine Tippfehler und fehlende Umlaute gleicht er aus, freie Formulierungen versteht er nicht und sagt das dann, mit Beispielen. Jede Aktion braucht ein Enddatum (so verlangt es das Datenmodell). Neue Küchen entstehen nur als Illustration, ein Foto per Chat gibt es noch nicht. Der Chat-Verlauf wird nicht gespeichert.
- **Die optionale KI läuft nur lokal.** Mit `?ki` in der Adresse und einer laufenden lokalen Ollama-Instanz (`localhost:11434`) lässt sich der Concierge auf ein lokales Sprachmodell umschalten. Auf GitHub Pages und ohne `?ki` fragt die Seite nie danach und zeigt keine Auswahl. Das Modell erzeugt nur Änderungsvorschläge, die dieselbe Prüfung durchlaufen; den Antworttext schreibt die Demo selbst. Ohne laufendes Ollama meldet Chrome bei `?ki` eine verweigerte Verbindung in der Konsole.
- **Urheber im Verlauf** ist „Editor“, „Concierge“ oder „Editor und Concierge“, je nachdem, wer den Entwurf gefüllt hat.
- **Die Hinweisleiste kann auf gebauten Seiten kurz aufblitzen.** Sie steht im fertigen HTML; hat jemand sie in der Sitzung schon geschlossen, blendet `seite.js` sie erst nach dem Laden aus, und die Seite rückt dabei etwas nach oben. Dasselbe passiert, wenn Bautag und echter Tag verschiedene Hinweise ergeben.
- **Feiertage gibt es nur für Sachsen und nur die gesetzlichen.** `bundesland` kennt heute nur `SN`; weitere Länder bräuchten eine neue Tabellenzeile in `js/feiertage.js`. Fronleichnam und Feiertage einzelner Gemeinden fehlen. Ein Feiertag zählt nur an Tagen, an denen das Studio sonst öffnen würde, und eigene Schließzeiten gehen vor. Die Feiertage stehen nicht im Zeitstrahl und `bundesland` lässt sich weder im Editor noch im Chat ändern. In den schema.org-Daten stehen die Feiertage der nächsten 365 Tage ab Bautag bzw. simuliertem Datum; ein `image` (Hero-Foto) gibt es nur auf den gebauten Seiten, weil nur dort die absolute Adresse feststeht.
- **Die Hinweisleiste kennt nur Schließzeiten und Feiertage.** Sie zeigt den Text zu aktuellen oder in 30 Tagen beginnenden Schließzeiträumen aus den Daten; ein freier Hinweistext (z. B. für eine Messe) ist im Datenmodell nicht vorgesehen. Geschlossen bleibt sie nur für die Browser-Sitzung (`sessionStorage`).
- **Das Design ist ein eigener Entwurf nach Mustern, keine Kopie.** Ohne Foto sind die Küchenbilder SVG-Illustrationen aus den Farbwerten; der Look meines eigenen Entwurfs „Küchenstudio Weimar“ (ein erfundenes Mockup, warm, hell, dunkler Hauptknopf) dient als Stimmung, nicht als 1:1-Vorlage. Die Fotos in Hero und Karten sind echte Fotos (und ein KI-Bild, siehe unten).
- **Touch-Bedienung ungeprüft auf echten Geräten.** Der Zeitstrahl mit größerem Griff und die größeren Schaltflächen auf dem Handy sind nur in einem emulierten Handy-Fenster gesehen, nicht auf einem echten Gerät.
- **Panels überlagern bei wenig Platz.** Unter etwa 1170 px (schmales Panel) bzw. 1430 px (breites Panel) Fensterbreite liegt ein offenes Panel über der Website, statt daneben zu stehen.
- **Tab-Reihenfolge der Leiste:** Am Desktop folgt sie der Anordnung auf dem Bildschirm (Auswahl, Zeit, Werkzeuge). Auf dem Handy stehen „Steuerung“ und die Auswahl im Quelltext vor „Heute“ und „Zeitraffer“, weil die Zeitsteuerung dort oben sichtbar bleibt und die übrigen Gruppen hinter „Steuerung“ aufklappen.
- **Der Zeitraffer baut die Seite bei jedem Schritt neu auf.** Das ist auf einem normalen Rechner flüssig, kostet aber pro Schritt einige Millisekunden Layout-Arbeit.

## Bildnachweis

Fotos von Unsplash (Unsplash-Lizenz: kostenlos, auch kommerziell, ohne Genehmigung; Namensnennung ist nicht Pflicht, wird hier aber gemacht). Zugeschnitten und verkleinert (WebP). Fotografin oder Fotograf und Quelle je Datei: [img/CREDITS.txt](img/CREDITS.txt). Lizenz: Unsplash-Lizenz, außer beim KI-Bild. Die Menschen und Orte auf den Fotos haben nichts mit den erfundenen Studios zu tun. Ausnahme: Der Hero von „Atelier Kochraum“ ist KI-generiert (Gemini).

## Qualität

- Semantisches HTML, Alt-Texte für alle Bilder, Tastaturbedienung mit Sprunglink „Zum Inhalt springen“, sichtbare Fokusrahmen, `prefers-reduced-motion` wird respektiert.
- Kontraste der Website wurden für alle 3 × 3 Studio-Design-Kombinationen per Skript geprüft (mindestens AA).
- Lighthouse (gemessen mit PageSpeed Insights auf den veröffentlichten Seiten am 01.12.2026, nach Phase 8, mit `noindex`; die Werte unterscheiden sich von Messung zu Messung um einige Punkte):

  | Seite | Gerät | Performance | Accessibility | Best Practices | SEO |
  |---|---|---|---|---|---|
  | Demo | Mobil | 100 | 100 | 100 | 63 |
  | Demo | Desktop | 99 | 100 | 100 | 63 |
  | Elbtal-Startseite | Mobil | 100 | 100 | 100 | 66 |
  | Elbtal-Startseite | Desktop | 100 | 100 | 100 | 66 |
  | Ortsseite Dresden | Mobil | 100 | 100 | 100 | 66 |
  | Ortsseite Dresden | Desktop | 100 | 100 | 100 | 66 |

  Bei den gebauten Seiten fällt beim SEO-Wert ausschließlich das Audit „Page is blocked from indexing“ (`is-crawlable`) durch, und zwar mit Absicht wegen `noindex` (siehe „Ehrliche Grenzen“). Alle anderen SEO-Prüfungen bestanden bei dieser Messung. Die Demo liegt 3 Punkte tiefer; den zusätzlichen Grund habe ich nicht untersucht.

  <!-- TODO: Lighthouse-Screenshot ergänzen -->
- Der Layout-Versatz (CLS) der Demo lag früher durch die per Skript eingefügte Leiste zwischen 0,025 und 0,101 und wurde bei der neuen Messung nicht einzeln erfasst.

## Wie dieses Projekt entstanden ist

Ich habe dieses Projekt mit **Claude Code** gebaut. Dabei hat die KI den größten Teil des Codes geschrieben, die Richtung und die Qualitätskontrolle kamen von mir.

**1. Recherche und Konzept**
Ausgangspunkt war die Frage, woran Websites von Küchenstudios typischerweise scheitern: Aktionen laufen ab und bleiben online, Öffnungszeiten und Schließtage sind veraltet, der eigene Ort fehlt im Seitentitel, Nachbarorte werden nicht abgedeckt, viele Seiten sind auf dem Handy schwach. Daraus habe ich mit Unterstützung von Claude eine Projektbeschreibung mit Datenmodell, Funktionen und Akzeptanzkriterien erarbeitet.

**2. Schrittweiser Aufbau**
Claude Code hat das Projekt nicht in einem Durchgang erzeugt. Ich habe es in einzelnen Schritten bauen lassen: erst ein Studio in einem Design, dann die weiteren Designs, die Küchen-Grafiken, das Ablaufdatum für Aktionen, die Ortsseiten, die Google-Daten und den Qualitäts-Check. Bei größeren Schritten habe ich mir vorher einen Plan zeigen lassen und erst danach die Umsetzung freigegeben.

**3. Testen und Fehler finden**
Nach jedem Schritt habe ich die Seite selbst im Browser geprüft, auf dem Desktop und in der Handy-Ansicht, in verschiedenen Kombinationen aus Studio und Design. Fehler wie falsche Umbrüche, überlappende Elemente oder Logikfehler bei Öffnungszeiten habe ich gesucht, beschrieben (oft mit Screenshot) und gezielt beheben lassen. Seit den Erweiterungen (Zeitstrahl, Editor usw.) ist jeder Stand als eigener Git-Commit gespeichert.

**4. Ziel und Ausbau**
Gebaut habe ich das Projekt als Portfolio für eine Bewerbung als Webentwickler bei einem Anbieter, der Websites für Küchenstudios als Dauerservice betreibt. Es soll deren Arbeitsweise zeigen: Inhalt getrennt von Gestaltung, Änderungen klein und prüfbar, nichts geht live ohne Freigabe. Nach dem ersten Stand kamen in Phasen dazu: ein Änderungsmodell mit Entwurf, Vorschau, Freigabe und Rücknahme; der Concierge-Chat, der aus einem früheren eigenen Projekt hierher übernommen wurde; ein Build mit GitHub-Action für fertige statische Seiten; Fotos statt reiner Illustrationen; eine überarbeitete Design-Vorlage; gesetzliche Feiertage und zwei weitere Prüfungen im Qualitäts-Check. Jede Phase hatte einen schriftlichen Plan, den ich vor der Umsetzung freigegeben habe. Den fertigen Stand des ganzen Repositorys hat zum Schluss ein zweiter, frischer KI-Durchgang ohne den Kontext des Bauens geprüft.

**Meine Entscheidungen:** der Concierge gehört in dieses Projekt und nicht in ein zweites Repository; alle Seiten bleiben `noindex`, weil die Studios erfunden sind; es darf nichts kosten (keine Dienste, keine Pakete); im Team stehen nur Initialen statt erfundener Gesichter; Zahlen aus der Marktstudie gibt es nur mit Quelle.

**5. Was ich dabei gelernt habe**
- Gute Ergebnisse mit KI entstehen durch klare Anforderungen, kleine Schritte und konsequentes Prüfen, nicht durch einen einzelnen Prompt.
- Inhalt und Gestaltung zu trennen (JSON + Design-Layer) macht ein System skalierbar: Ein neues Studio ist nur eine neue Datei.
- Die KI liegt öfter knapp daneben, besonders bei Layout-Details und Sonderfällen. Das zu erkennen und präzise zu beschreiben, ist der wichtigste Teil der Arbeit.

> Alle Studios, Personen, Adressen und Telefonnummern in diesem Projekt sind frei erfunden.

## Nicht Teil dieses Projekts

Kein echtes CMS, kein Backend, keine Formulare, die etwas senden, kein Cookie-Banner, kein Tracking. Vorschau, Freigabe und der Concierge-Chat gehören zur Demo, arbeiten aber nur im Browser und speichern nichts auf einem Server. Das frühere eigene Concierge-Projekt ist hier aufgegangen.
