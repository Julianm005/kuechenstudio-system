// check.js – Qualitäts-Check: prüft ein Studio-JSON auf die typischen Probleme von Küchenstudio-Websites.
// Jede Prüfung liefert Status + einen erklärenden Satz. Reine Funktionen, das Datum kommt von außen.

import { parseDatum } from './zeit.js';
import { erzeugeJsonLd } from './jsonld.js';
import { kontrastVerhaeltnis } from './render.js';

/** Status: ok ✅ | auto ⚙️ (automatisch gelöst) | warnung ⚠️ | fehler ❌ */
export const STATUS_ZEICHEN = {
  ok: { zeichen: '✅', name: 'in Ordnung' },
  auto: { zeichen: '⚙️', name: 'automatisch gelöst' },
  warnung: { zeichen: '⚠️', name: 'Warnung' },
  fehler: { zeichen: '❌', name: 'Fehler' },
};

const TAGE = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
const WERBEWOERTER = /aktion|angebot|neuheiten|messe|rabatt/i;
// Felder, in denen Jahreszahlen normal sind
const JAHR_IGNORIEREN = new Set(['seit', 'gueltigAb', 'gueltigBis', 'von', 'bis']);

/** ziel: Feld im Live-Editor, an dem sich das Problem beheben lässt (oder null). */
function ergebnis(id, titel, status, text, ziel = null) {
  return { id, titel, status, text, ziel };
}

/** Alle Texte im JSON (rekursiv) mit ihrem Pfad, außer in den ignorierten Feldern. */
function* alleTexte(wert, schluessel, pfad = '') {
  if (JAHR_IGNORIEREN.has(schluessel)) return;
  if (typeof wert === 'string') yield { text: wert, pfad };
  else if (Array.isArray(wert)) {
    for (const [i, w] of wert.entries()) yield* alleTexte(w, schluessel, pfad ? `${pfad}.${i}` : String(i));
  } else if (wert && typeof wert === 'object') {
    for (const [k, w] of Object.entries(wert)) yield* alleTexte(w, k, pfad ? `${pfad}.${k}` : k);
  }
}

function pruefeOrtImTitel(studio) {
  const titel = 'Ort steht im Seitentitel';
  return studio.seo.titel.includes(studio.kontakt.ort)
    ? ergebnis('titel', titel, 'ok', `„${studio.seo.titel}“ nennt ${studio.kontakt.ort}. Bei Google zählt der Ort im Titel für die lokale Suche.`)
    : ergebnis('titel', titel, 'warnung', `Der Titel „${studio.seo.titel}“ nennt ${studio.kontakt.ort} nicht. Laut Marktstudie von Noonu (Juli 2026) verschenken 54 % der Küchenstudios so lokale Treffer.`, 'seo.titel');
}

function pruefeNachbarorte(studio) {
  const titel = 'Mindestens 3 Seiten für Nachbarorte';
  const n = studio.nachbarorte.length;
  if (n >= 3) return ergebnis('orte', titel, 'ok', `${n} Ortsseiten werden automatisch erzeugt, zum Beispiel für ${studio.nachbarorte[0].name}.`);
  if (n > 0) return ergebnis('orte', titel, 'warnung', `Nur ${n} Nachbarort${n === 1 ? '' : 'e'} hinterlegt. Mit mindestens 3 Ortsseiten wird das Studio in der Umgebung besser gefunden.`, 'ort-neu');
  return ergebnis('orte', titel, 'fehler', 'Keine Nachbarorte hinterlegt: Es gibt keine einzige Ortsseite für die lokale Suche.', 'ort-neu');
}

function pruefeAbgelaufeneAktionen(studio, datum) {
  const titel = 'Abgelaufene Aktionen';
  const abgelaufen = studio.aktionen.filter((a) => parseDatum(a.gueltigBis) < datum).length;
  const kommend = studio.aktionen.filter((a) => parseDatum(a.gueltigAb) > datum).length;
  const kommendText = kommend ? ` ${kommend} kommende Aktion${kommend === 1 ? '' : 'en'} erscheint von selbst zum Startdatum.` : '';
  if (abgelaufen) {
    return ergebnis('abgelaufen', titel, 'auto', `${abgelaufen} abgelaufene Aktion${abgelaufen === 1 ? '' : 'en'} automatisch ausgeblendet.${kommendText}`);
  }
  return ergebnis('abgelaufen', titel, 'ok', `Keine abgelaufenen Aktionen. Sie würden automatisch ausgeblendet.${kommendText}`);
}

function pruefeJahreszahlen(studio, datum) {
  const titel = 'Keine veralteten Jahreszahlen';
  const jahr = datum.getFullYear();
  const treffer = [];
  for (const { text, pfad } of alleTexte(studio)) {
    if (!WERBEWOERTER.test(text)) continue;
    const alt = [...text.matchAll(/\b(19|20)\d\d\b/g)].map((m) => Number(m[0])).find((j) => j < jahr);
    if (alt) treffer.push({ text, jahr: alt, pfad });
  }
  if (!treffer.length) return ergebnis('jahre', titel, 'ok', `Keine Aktions- oder Angebotstexte mit einer Jahreszahl vor ${jahr}.`);
  const t = treffer[0];
  const mehr = treffer.length > 1 ? ` (und ${treffer.length - 1} weitere)` : '';
  return ergebnis('jahre', titel, 'warnung', `„${t.text}“ nennt ${t.jahr}, aber es ist ${jahr}${mehr}. Veraltete Jahreszahlen wirken wie eine vergessene Website.`, t.pfad);
}

function pruefeAltTexte(studio) {
  const titel = 'Alle Bilder haben Alt-Texte';
  const leer = (text) => !text || !text.trim();
  const fotoHeroOhneAlt = studio.hero.bild && leer(studio.hero.bild.alt);
  const fehlen = studio.kuechen.filter((k) => leer(k.alt));
  const ersteFehlende = studio.kuechen.findIndex((k) => leer(k.alt));
  const anzahl = studio.kuechen.length + (studio.hero.bild ? 1 : 0);
  if (fotoHeroOhneAlt) {
    return ergebnis('alt', titel, 'fehler', `Das Hero-Foto hat keinen Alt-Text (${fehlen.length + 1} von ${anzahl} Bildern ohne Beschreibung).`, 'hero.bild.alt');
  }
  return fehlen.length
    ? ergebnis('alt', titel, 'fehler', `${fehlen.length} von ${anzahl} Bildern ohne Alt-Text (zum Beispiel „${fehlen[0].titel}“).`, `kuechen.${ersteFehlende}.alt`)
    : ergebnis('alt', titel, 'ok', `Alle ${anzahl} Bilder sind für Screenreader beschrieben.`);
}

// Platzhalter, die nie auf eine fertige Seite gehören (ohne Beachtung der Groß-/Kleinschreibung)
const PLATZHALTER = /\bTODO\b|\bLorem\b|\[[^\]]*ergänzt[^\]]*\]|Musterstra(?:ß|ss)e|(?<!\d)00000(?!\d)/i;

const FARBWERT = /^#[0-9a-f]{6}$/i; // Farben (akzent, Küchenfarben) können „00000“ enthalten

function pruefePlatzhalter(studio) {
  const titel = 'Keine Platzhaltertexte';
  const treffer = [...alleTexte(studio)].filter(({ text }) => !FARBWERT.test(text) && PLATZHALTER.test(text));
  if (!treffer.length) return ergebnis('platzhalter', titel, 'ok', 'Kein „TODO“, „Lorem“, „[… wird ergänzt]“, „Musterstraße“ oder „00000“ in den Texten.');
  const t = treffer[0];
  const mehr = treffer.length > 1 ? ` (und ${treffer.length - 1} weitere)` : '';
  return ergebnis('platzhalter', titel, 'warnung', `„${t.text}“ sieht nach einem Platzhalter aus${mehr}. Vor der Veröffentlichung durch echte Angaben ersetzen.`, t.pfad);
}

/** Seiten- und Flächenfarbe je Theme (gleich mit css/themes/*.css, ein Test hält sie synchron). */
export const THEME_FARBEN = {
  modern: { bg: '#f8f6f1', surface: '#ffffff' },
  landhaus: { bg: '#f4ecdc', surface: '#fbf6ea' },
  atelier: { bg: '#0f0f10', surface: '#19191b' },
};

/** Die Akzentfarbe steht auf der Seite auch als Text (Sterne, Beschriftungen): 4,5:1 zu Seite und Fläche. */
function pruefeKontrast(studio) {
  const titel = 'Akzentfarbe gut lesbar (Kontrast)';
  const flaechen = THEME_FARBEN[studio.theme];
  if (!flaechen || !/^#[0-9a-f]{6}$/i.test(studio.akzent ?? '')) {
    return ergebnis('kontrast', titel, 'ok', 'Das Design nutzt seine Standard-Akzentfarbe, sie ist auf Kontrast geprüft.');
  }
  const verhaeltnis = Math.min(...[flaechen.bg, flaechen.surface].map((f) => kontrastVerhaeltnis(studio.akzent, f)));
  const zahl = verhaeltnis.toFixed(1).replace('.', ',');
  return verhaeltnis >= 4.5
    ? ergebnis('kontrast', titel, 'ok', `Akzentfarbe ${studio.akzent} erreicht ${zahl}:1 auf Seite und Fläche (nötig: 4,5:1, WCAG AA).`)
    : ergebnis('kontrast', titel, 'warnung', `Akzentfarbe ${studio.akzent} hat nur ${zahl}:1 Kontrast zum Hintergrund. Als Textfarbe (Sterne, Beschriftungen) sind 4,5:1 nötig. Eine dunklere oder kräftigere Farbe wählen.`);
}

function pruefeOeffnungszeiten(studio) {
  const titel = 'Öffnungszeiten für alle 7 Tage gepflegt';
  const gueltig = (w) => w === null || (Array.isArray(w) && w.length === 2 && w.every((z) => /^\d\d:\d\d$/.test(z)));
  const luecken = TAGE.filter((t) => !gueltig(studio.oeffnungszeiten[t]));
  return luecken.length
    ? ergebnis('zeiten', titel, 'fehler', `Für ${luecken.join(', ')} fehlt eine gültige Angabe. Ruhetage müssen bewusst als geschlossen eingetragen sein.`)
    : ergebnis('zeiten', titel, 'ok', 'Jeder Wochentag hat Zeiten oder ist bewusst als geschlossen eingetragen.');
}

function pruefeSchliesstage(studio, jsonLd) {
  const titel = 'Schließtage hinterlegt und an Google übergeben';
  const n = studio.schliesstage.length;
  if (!n) return ergebnis('schliess', titel, 'warnung', 'Keine Schließtage hinterlegt. Google zeigt dann an Feiertagen und in den Betriebsferien falsche Öffnungszeiten.', 'pause-neu');
  const uebergeben = jsonLd?.specialOpeningHoursSpecification?.length ?? 0;
  return uebergeben === n
    ? ergebnis('schliess', titel, 'ok', `${n} Schließzeitraum${n === 1 ? '' : 'e'} hinterlegt und als strukturierte Daten übergeben.`)
    : ergebnis('schliess', titel, 'fehler', 'Schließtage sind hinterlegt, landen aber nicht in den strukturierten Daten.');
}

function pruefeStrukturierteDaten(jsonLd) {
  const titel = 'Strukturierte Daten (schema.org) erzeugt';
  const vollstaendig = jsonLd && jsonLd['@type'] && jsonLd.address && jsonLd.openingHoursSpecification?.length;
  return vollstaendig
    ? ergebnis('jsonld', titel, 'auto', 'Adresse, Kontakt, Öffnungszeiten und Einzugsgebiet werden automatisch aus den Daten erzeugt.')
    : ergebnis('jsonld', titel, 'fehler', 'Die strukturierten Daten sind unvollständig (Adresse oder Öffnungszeiten fehlen).');
}

function pruefeKontakt(studio) {
  const titel = 'Telefon und E-Mail vollständig und klickbar';
  const k = studio.kontakt;
  const telefonOk = k.telefon.replace(/\D/g, '').length >= 6;
  const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k.email);
  if (telefonOk && mailOk) return ergebnis('kontakt', titel, 'ok', 'Telefon (tel:) und E-Mail (mailto:) sind als Links hinterlegt, auf dem Handy reicht ein Tipp.');
  return ergebnis('kontakt', titel, 'fehler', `${!telefonOk ? 'Die Telefonnummer ist unvollständig. ' : ''}${!mailOk ? 'Die E-Mail-Adresse ist ungültig.' : ''}`.trim(), telefonOk ? 'kontakt.email' : 'kontakt.telefon');
}

/**
 * Führt alle 11 Prüfungen aus.
 * @param {object} studio  Studio-JSON
 * @param {Date} datum  simuliertes Datum (lokale Mitternacht)
 * @returns {{ergebnisse: object[], punkte: number, gesamt: number, schlechtester: string}}
 *   Punkte zählen ✅ und ⚙️; schlechtester = schlechtester Status (für die Farbe des Badges)
 */
export function pruefe(studio, datum) {
  const jsonLd = erzeugeJsonLd(studio);
  const ergebnisse = [
    pruefeOrtImTitel(studio),
    pruefeNachbarorte(studio),
    pruefeAbgelaufeneAktionen(studio, datum),
    pruefeJahreszahlen(studio, datum),
    pruefeAltTexte(studio),
    pruefeOeffnungszeiten(studio),
    pruefeSchliesstage(studio, jsonLd),
    pruefeStrukturierteDaten(jsonLd),
    pruefeKontakt(studio),
    pruefePlatzhalter(studio),
    pruefeKontrast(studio),
  ];
  const punkte = ergebnisse.filter((e) => e.status === 'ok' || e.status === 'auto').length;
  const schlechtester = ['fehler', 'warnung'].find((s) => ergebnisse.some((e) => e.status === s)) ?? 'ok';
  return { ergebnisse, punkte, gesamt: ergebnisse.length, schlechtester };
}
