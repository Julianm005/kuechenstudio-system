# Design-Vorlage

Diese Datei beschreibt, wie die Website eines Studios aussieht und wie sich das Aussehen austauschen lässt, ohne Inhalte oder Aufbau anzufassen. Sie ist die Vorlage für neue Themes. Die Werte selbst stehen in `css/base.css` (Standardwerte aller Tokens) und in `css/themes/<theme>.css` (was ein Theme ändert). Ein Test (`tests/design.test.mjs`) hält diese Datei und `base.css` synchron: Jedes Token steht in beiden Dateien.

Alle Studios, Namen und Orte sind erfunden. Referenzen (ein eigener Entwurf und einige echte Kundenseiten) dienten nur als Muster für Aufbau und Stimmung. Es gibt keine fremden Logos, Farben oder Bilder.

## Haltung

Warm, hell, viel Weißraum, klare serifenlose Systemschrift, ein dunkler Hauptknopf, ein kleiner Farbtupfer für Status und Fokus. Die Seite wirkt ruhig und vertrauenswürdig, die Küchen sind das Bunteste darauf. Keine externen Schriften, keine Bilder aus fremden Quellen; Küchenbilder sind Fotos (WebP aus dem Ordner `img/`); ohne Foto zeigt die Seite ein SVG aus den Farbwerten der Studiodatei.

Drei Themes teilen sich dieselben Bausteine und Tokens:

| Theme | Charakter |
|---|---|
| `modern` | Hauptrichtung: hell, klar, Weißraum, Sans-Schrift, dunkler Hauptknopf |
| `landhaus` | warm, Serifenschrift, Zierlinie unter Überschriften, dunkler Fuß |
| `atelier` | dunkel, Gold, eckig, Versalien mit Laufweite |

## Farben

Ein Theme muss zehn Tokens setzen (`--bg`, `--surface`, `--text`, `--muted`, `--line`, `--accent`, `--accent-contrast`, `--font-head`, `--font-body`, `--radius`). Alles andere in der Tabelle hat einen Standardwert in `base.css`.

| Token | Zweck |
|---|---|
| `--bg` | Seitenhintergrund |
| `--surface` | Karten, Kopf, Fuß, Formularflächen |
| `--text` | Fließtext und Überschriften |
| `--muted` | Nebentext (Beschriftungen, Hinweise) |
| `--line` | Rahmen, Trenner, Küchenbild-Hintergrund |
| `--accent` | Fokusring, Statuspunkt, Linien, Marker (nicht der Hauptknopf) |
| `--accent-contrast` | Text auf Flächen in `--accent` (Nummern, Avatare, Marke „heute“) |
| `--knopf-bg` | Fläche des Hauptknopfs; Standard `--accent`, in `modern` dunkles Schiefergrau |
| `--knopf-text` | Text auf dem Hauptknopf; Standard `--accent-contrast` |
| `--hinweis-bg` | Fläche der Hinweisleiste; Standard `--text` (Leiste in Textfarbe), in `modern` warmer Sand, in `atelier` Gold |
| `--hinweis-text` | Text auf der Hinweisleiste; Standard `--bg` |
| `--knopf-rand` | Rand des Zweitknopfs (mindestens 3 : 1 zur Fläche); Standard `--text` |
| `--pille-bg` | Fläche der Status-Pille; Standard `--bg`, in `modern` ein sanftes Salbeigrün, in `atelier` ein etwas helleres Anthrazit als der Kopf |
| `--status-offen` | Punkt der Status-Pille bei „geöffnet“ |
| `--status-zu` | Punkt der Status-Pille bei „geschlossen“ |
| `--flaeche-alt` | abgesetzte Abschnitte (Besuch, Termin); Standard `--surface` |
| `--fuss-bg` | Fuß; Standard `--surface`, in `landhaus` dunkler Holzton |
| `--fuss-linie` | Linie über dem Fuß; Standard `--line` |
| `--fuss-text` | Text im Fuß; Standard `--text` |
| `--fuss-muted` | Nebentext im Fuß (Rechtliches, Demo-Hinweis); Standard `--muted` |

Die Studiofarbe `akzent` aus der JSON-Datei überschreibt `--accent` nur im Standard-Theme des Studios. Weil der Hauptknopf eine eigene Fläche hat, kann ein schwacher Akzent den Hauptknopf nicht unlesbar machen.

## Typografie

Nur Systemschriften. Zwei Rollen: `--font-head` (Überschriften, Logo) und `--font-body` (Text). Überschriften lassen sich über `--head-weight`, `--head-transform` und `--head-spacing` abwandeln.

| Token | Richtwert | Verwendung |
|---|---|---|
| `--text-xs` | 0,75 rem | Marke „heute“ |
| `--text-klein` | 0,85 rem | Status, Marken, Kleingedrucktes, Beschriftungen |
| `--text-mittel` | 0,95 rem | Navigation, Hinweise, kleine Knöpfe |
| `--text-lead` | 1,1 rem | Einleitungstext im Hero, Markenliste |
| `--text-gross` | 1,2 rem | Logo, Avatar-Initialen |
| `--text-h3` | 1,25 rem | Kartenüberschriften |
| `--text-h2` | fließend, 1,55 bis 2,1 rem | Abschnittsüberschriften |
| `--text-h1` | fließend, 1,95 bis 3 rem | Seitenüberschrift |

Fließende Größen nutzen `clamp()` mit `cqi` (Container-Breite), damit Handy und Desktop-Spalte dieselbe Regel haben.

## Abstände

Ein 4-Punkt-Raster in `rem`. Bausteine benutzen nur diese Stufen, keine freien Zahlen.

| Token | Wert | Beispiel |
|---|---|---|
| `--abstand-1` | 0,25 rem | Lücke zwischen Nav-Zeilen |
| `--abstand-2` | 0,5 rem | Lücke in Kopfzeile, Tag-Listen |
| `--abstand-3` | 0,75 rem | Knopf-Lücke, Beschriftung zu Inhalt |
| `--abstand-4` | 1 rem | Kartenraster, Seitenrand |
| `--abstand-5` | 1,25 rem | Karteninnenabstand |
| `--abstand-6` | 1,5 rem | Galerie-Raster, Fuß |
| `--abstand-7` | 2 rem | Hero-Lücke, Raster auf Handy |
| `--abstand-8` | 2,5 rem | Orte, Fußabstand oben |
| `--abstand-9` | 3 rem | Hero-Lücke auf Desktop |
| `--abschnitt-abstand` | fließend, 2,5 bis 4,5 rem | Abstand oben und unten je Abschnitt |
| `--hero-abstand` | fließend, 2 bis 4,5 rem | Abstand oben und unten im Hero |

Layoutgrößen: `--inhalt-breite` (Inhaltsspalte, 70 rem), `--inhalt-schmal` (Lesespalte, 46 rem), `--tipp-flaeche` (kleinste Tipp-Höhe 2,75 rem, WCAG 2.5.8).

## Bewegung

| Token | Verwendung |
|---|---|
| `--dauer-kurz` | Hover und Fokus (Knöpfe, Navigation), 160 ms |
| `--dauer-mittel` | Bildzoom in der Galerie, 480 ms |
| `--kurve` | gemeinsame Kurve: startet schnell, bremst weich |

Bewegung ist sparsam: Knöpfe heben sich 1 px, die Navigation blendet ihre Unterstreichung ein, Küchenbilder zoomen leicht, Abschnitte blenden beim ersten Scrollen ein, und die Mobilleiste fährt ein, sobald die Hero-Knöpfe aus dem Bild sind. Einblenden und Mobilleiste laufen rein in CSS über Scroll-Zeitleisten (`animation-timeline`); Browser ohne Unterstützung zeigen alles sofort. Bei „weniger Bewegung“ gibt es nur kurze Farbwechsel, keine Verschiebung. Themes ändern diese Tokens nicht.

## Radien und Schatten

| Token | Verwendung |
|---|---|
| `--radius` | Standard-Ecke (Knöpfe, Felder, Karten) |
| `--radius-gross` | große Flächen (Hero-Bild, Karten in `modern`); Standard `--radius` |
| `--radius-rund` | Nummern und Avatare; Standard 50 % |
| `--radius-pille` | Status-Pille, Marke „heute“; Standard 999 px |
| `--schatten-karte` | ruhiger Schatten unter Karten; Standard keiner, in `modern` weich (dort ohne Linie) |
| `--schatten-leiste` | Schatten der Mobilleiste nach oben; Standard keiner |

Tiefe entsteht zuerst durch Fläche und Linie (`--surface` auf `--bg`, dünne `--line`). Schatten sind sparsam und weich, nie schwarz auf Weiß.

## Layout

Die Website ist ein Container (`container-type: inline-size`). Alle Umbrüche folgen der Breite dieses Containers, nicht der Fensterbreite, deshalb zeigen Handy-Rahmen und „Alle Studios“ echte Handy-Layouts. Der Aufbau pro Theme steht in `--hero-spalten`, `--hero-bild-order`, `--hero-text-ausrichtung` und `--galerie-min`.

## Bausteine

Jeder Baustein liest nur Tokens. Ein Theme darf seine Form ändern, ohne Markup anzufassen.

### Kopf mit Status-Pille

Name als Wortmarke links, Navigation, Hauptknopf „Beratung vereinbaren“. Der Status („Jetzt geöffnet · bis 18:00“) ist eine Pille: Punkt in `--status-offen` oder `--status-zu`, Text in `--text-klein`, getönte Fläche, `--radius-pille`. Die Pille steht in jeder Breite unter dem Namen (nie in einer schmalen Spalte neben dem Knopf), die Navigation darunter oder, breit, neben dem Namen. Der Status liest immer die echte oder simulierte Zeit und gehört zur Insel `kopf`.

### Hinweisleiste

Schmale Leiste über dem Kopf mit einem Hinweis zu Schließzeiten (aktuell oder in den nächsten 30 Tagen), Link zu den Öffnungszeiten und einem Schließen-Knopf. Der Text kommt aus den Daten (Schließtage), nie aus dem HTML; ohne Schließzeit in Sicht gibt es keine Leiste. Fläche `--hinweis-bg`, Text `--hinweis-text`, Fokusring in Textfarbe. Geschlossen bleibt sie für die Sitzung zu (`sessionStorage`), ein neuer Hinweistext erscheint wieder. Der Fokus springt nach dem Schließen zum Namen.

### Hero

Überschrift groß, Einleitung in `--muted`, zwei Knöpfe (Hauptknopf, Zweitknopf mit Linie), Bild in `--radius-gross`. Abstand oben und unten `--hero-abstand`. Das Bild ist ein Foto (`hero.bild`); ohne Foto ein SVG aus den Küchenfarben, nur dann gibt es den Farbwähler. Mit Foto (Klasse `hero-foto`) steht es am Handy (Container unter 52 rem) oben und läuft nach unten in `--bg` aus, der Text beginnt im Auslauf; darüber füllt es den ganzen Hero und der Text liegt links auf einem Verlauf in `--bg`. So bleibt er in hellen und dunklen Themes lesbar. Mit SVG gilt weiter der Aufbau über `--hero-spalten`.

### Karten

Küchen, Team, Aktionen, Stimmen: Fläche `--surface`, Linie `--line`, `--radius-gross` (Standard: `--radius`), Innenabstand `--abstand-5`, optional `--schatten-karte`. Küchenkarten tragen das Foto mit der Marke als Glas-Pille oben links (`--surface` zu 78 % mit Unschärfe), darunter Titel und Beschreibung (Farbpunkte gibt es nicht). Aktionen tragen den ganzen Rand in `--accent` (kein Randstreifen nur an einer Seite). Elevation wird einmal erklärt: Karten tragen die Linie, `--schatten-karte` ist für Themes gedacht, die statt der Linie einen Schatten wollen (nie beides).

### Mobilleiste

Am Handy (Container unter 40 rem) fest am unteren Rand: Anrufen, Termin, Besuch. Fläche `--surface`, Linie oben, optional `--schatten-leiste` (in `modern` ein weicher Schatten nach oben, weil die Leiste über dem Inhalt liegt). Sie klebt am unteren Rand des Containers, am Seitenende steht sie unter dem Fuß; beim Anspringen fokussierter Elemente bleibt unten Platz in Leistenhöhe (WCAG 2.4.11).

## Kontrast

WCAG AA: Text 4,5 : 1, große Schrift und Bedienelemente-Rahmen 3 : 1. Ein Test rechnet das für jedes Theme nach (Text und Nebentext auf Hintergrund und Fläche, Knopftext auf Knopf, `--accent-contrast` auf `--accent`, Status-Punkte auf Fläche). Fällt ein Paar durch, wird der Wert im Theme angepasst, nicht der Test.

## Regeln für Themes

- Ein Theme setzt Tokens unter `[data-theme="…"]` und höchstens wenige Zierregeln (Linie unter Überschriften, Versalien). Keine festen Farben in Selektoren.
- `base.css` setzt Standardwerte mit `:where(.website)`, damit jedes Theme sie ohne Streit überschreibt.
- Neue Inhalte, neue Bausteine oder neues Markup gehören nicht in ein Theme.
- Das Demo-Gerüst (`css/demo.css`, Leiste, Panels) bleibt neutral (helle Glas-Leiste, helle Panels mit dunklem Kopf), benutzt keines dieser Tokens und wird nie vom Theme gestylt.
- Neues Studio: nur eine neue JSON-Datei, kein neues CSS.
