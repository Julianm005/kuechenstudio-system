// build.mjs – baut aus den Studio-JSON-Dateien fertige, statische Seiten nach _site/.
// Reines Node, keine Pakete. Dieselben Bausteine wie die Demo (js/render.js), nur mit Pfad-Routen.
// Tor: Schema-Fehler oder Check-Status „fehler“ → es wird nichts geschrieben, Exit-Code 1.
//
//   node build.mjs [--datum=YYYY-MM-DD] [--ziel=pfad]
//
// Die Uhr wird hier gelesen (Standard-Datum, Berliner Zeit); alle Module bekommen das Datum übergeben.

import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STUDIO_IDS } from './js/studios.js';
import { validiere } from './js/schema.js';
import { pruefe } from './js/check.js';
import { berlinJetzt, parseDatum, isoDatum } from './js/zeit.js';
import { renderSeite, pfadRouten, seitenAttribute, esc } from './js/render.js';
import { erzeugeJsonLd, jsonLdSkript } from './js/jsonld.js';

export const BASIS_URL = 'https://julianm005.github.io/kuechenstudio-system/';

const WURZEL = dirname(fileURLToPath(import.meta.url));
const lies = (pfad) => JSON.parse(readFileSync(join(WURZEL, pfad), 'utf8'));

/** Titel und Beschreibung wie in der Demo (js/app.js), damit beide dasselbe zeigen. */
function kopfdaten(studio, ort) {
  if (!ort) return { titel: studio.seo.titel, beschreibung: studio.seo.beschreibung };
  return {
    titel: `Küchenstudio für ${ort.name} | ${studio.name}`,
    beschreibung: `Küchenstudio für ${ort.name}: ${studio.name} in ${studio.kontakt.ort}, nur ${ort.km} km entfernt. ${studio.seo.beschreibung}`,
  };
}

/** Vollständige HTML-Seite. tiefe 0 = <id>/, tiefe 1 = <id>/kuechenstudio-<slug>/ */
function seitenHtml(studio, ort, datum) {
  const tiefe = ort ? 1 : 0;
  const hoch = '../'.repeat(tiefe + 1); // von der Seite zurück ins Wurzelverzeichnis von _site
  const url = `${BASIS_URL}${studio.id}/${ort ? `kuechenstudio-${ort.slug}/` : ''}`;
  const { titel, beschreibung } = kopfdaten(studio, ort);
  const attribute = seitenAttribute(studio, studio.theme);
  const inhalt = renderSeite(studio, {
    theme: studio.theme, heute: parseDatum(datum), minuten: null, ort, routen: pfadRouten(tiefe),
  });
  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(titel)}</title>
  <meta name="description" content="${esc(beschreibung)}">
  <link rel="canonical" href="${esc(url)}">
  <meta name="robots" content="noindex">
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="${hoch}css/base.css">
  <link rel="stylesheet" href="${hoch}css/themes/${esc(studio.theme)}.css">
  ${jsonLdSkript(erzeugeJsonLd(studio, { url, basis: BASIS_URL, heute: parseDatum(datum) }))}
</head>
<body>
  <main class="website" data-theme="${esc(attribute['data-theme'])}"${attribute.style ? ` style="${esc(attribute.style)}"` : ''} data-studio="${esc(studio.id)}" data-ort="${esc(ort?.slug ?? '')}" data-tiefe="${tiefe}" data-daten="${hoch}data/${esc(studio.id)}.json">${inhalt}</main>
  <script type="module" src="${hoch}js/seite.js"></script>
</body>
</html>
`;
}

function sitemap(adressen, datum) {
  const eintraege = adressen.map((u) => `  <url><loc>${esc(u)}</loc><lastmod>${datum}</lastmod></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${eintraege}\n</urlset>\n`;
}

/**
 * @param {{ziel?: string, datum?: string, studios?: object[]}} [optionen]
 *   datum = Build-Tag als YYYY-MM-DD (Standard: heute in Berlin), studios = fertige Objekte (für Tests)
 * @returns {Promise<{seiten: string[], warnungen: string[], fehler: string[], zusammenfassung: string[]}>}
 */
export async function baue({ ziel = '_site', datum, studios } = {}) {
  datum ??= isoDatum(berlinJetzt(new Date()).heute);
  const fehler = [];
  const warnungen = [];
  const zusammenfassung = [];
  // Ein kaputtes Datum würde „Invalid Date“ in Seiten, Sitemap und Checks schreiben: lieber vorher abbrechen
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || isoDatum(parseDatum(datum)) !== datum) {
    return { seiten: [], warnungen, fehler: [`Datum „${datum}“ ist ungültig, erwartet wird ein echter Tag als YYYY-MM-DD.`], zusammenfassung };
  }
  const schema = lies('data/studio.schema.json');
  const liste = studios ?? STUDIO_IDS.map((id) => lies(`data/${id}.json`));
  const heute = parseDatum(datum);

  // Zuordnung: Dateiname = ID (sonst findet seite.js die Daten nicht), IDs und Ortsslugs eindeutig
  if (!studios) {
    STUDIO_IDS.forEach((id, i) => {
      if (liste[i].id !== id) fehler.push(`data/${id}.json: id „${liste[i].id}“ passt nicht zum Dateinamen.`);
    });
  }
  const ids = new Set();
  for (const studio of liste) {
    if (ids.has(studio.id)) fehler.push(`${studio.id}: Studio-ID kommt doppelt vor.`);
    ids.add(studio.id);
    const slugs = new Set();
    for (const ort of studio.nachbarorte ?? []) {
      if (slugs.has(ort.slug)) fehler.push(`${studio.id}: Slug „${ort.slug}“ kommt bei den Nachbarorten doppelt vor, eine Ortsseite würde die andere überschreiben.`);
      slugs.add(ort.slug);
    }
  }

  // 1. Prüfen: erst wenn alles in Ordnung ist, wird geschrieben
  for (const studio of liste) {
    const schemaFehler = validiere(studio, schema);
    for (const zeile of schemaFehler) fehler.push(`${studio.id ?? '(ohne ID)'}: Schema: ${zeile}`);
    if (schemaFehler.length) {
      zusammenfassung.push(`${studio.id ?? '(ohne ID)'}: Schema ${schemaFehler.length} Fehler`);
      continue; // die Checks setzen ein schemagültiges Studio voraus
    }
    const check = pruefe(studio, heute);
    for (const e of check.ergebnisse) {
      if (e.status === 'fehler') fehler.push(`${studio.id}: Check „${e.titel}“: ${e.text}`);
      if (e.status === 'warnung') warnungen.push(`${studio.id}: Check „${e.titel}“: ${e.text}`);
    }
    const mine = check.ergebnisse.filter((e) => e.status === 'warnung').length;
    zusammenfassung.push(`${studio.id}: Schema ok, Checks ${check.punkte}/${check.gesamt}, ${mine} Warnung(en), ${1 + studio.nachbarorte.length} Seiten`);
  }
  if (fehler.length) return { seiten: [], warnungen, fehler, zusammenfassung };

  // 2. Schreiben
  mkdirSync(ziel, { recursive: true });
  for (const ordner of ['css', 'js', 'data', 'img']) {
    if (existsSync(join(WURZEL, ordner))) cpSync(join(WURZEL, ordner), join(ziel, ordner), { recursive: true });
  }
  const index = readFileSync(join(WURZEL, 'index.html'), 'utf8')
    .replace('<meta name="viewport"', '<meta name="fertige-seiten" content="ja">\n  <meta name="viewport"');
  writeFileSync(join(ziel, 'index.html'), index);

  const seiten = [];
  const adressen = [];
  const schreibe = (pfad, html, url) => {
    mkdirSync(join(ziel, dirname(pfad)), { recursive: true });
    writeFileSync(join(ziel, pfad), html);
    seiten.push(pfad);
    adressen.push(url);
  };
  for (const studio of liste) {
    schreibe(`${studio.id}/index.html`, seitenHtml(studio, null, datum), `${BASIS_URL}${studio.id}/`);
    for (const ort of studio.nachbarorte) {
      schreibe(`${studio.id}/kuechenstudio-${ort.slug}/index.html`, seitenHtml(studio, ort, datum),
        `${BASIS_URL}${studio.id}/kuechenstudio-${ort.slug}/`);
    }
  }
  writeFileSync(join(ziel, 'sitemap.xml'), sitemap(adressen, datum));
  return { seiten, warnungen, fehler, zusammenfassung };
}

// Kommandozeile: nur, wenn die Datei direkt gestartet wird (nicht beim Import aus den Tests)
if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) {
  const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const ergebnis = await baue({ ziel: arg('ziel'), datum: arg('datum') });
  for (const zeile of ergebnis.zusammenfassung) console.log(zeile);
  for (const w of ergebnis.warnungen) console.log(`Warnung: ${w}`);
  if (ergebnis.fehler.length) {
    for (const f of ergebnis.fehler) console.error(`FEHLER: ${f}`);
    console.error('Build abgebrochen, es wurde nichts geschrieben.');
    process.exit(1);
  }
  console.log(`${ergebnis.seiten.length} Seiten und sitemap.xml geschrieben.`);
}
