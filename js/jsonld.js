// jsonld.js – erzeugt aus dem Studio-JSON die schema.org-Daten (JSON-LD) für Suchmaschinen.
// Typ „FurnitureStore“ mit Adresse, Kontakt, Öffnungszeiten, Schließtagen und Einzugsgebiet.

import { schliessung, tagPlusN, isoDatum } from './zeit.js';

const TAG_ENGLISCH = {
  mo: 'Monday', di: 'Tuesday', mi: 'Wednesday', do: 'Thursday', fr: 'Friday', sa: 'Saturday', so: 'Sunday',
};
const TAG_REIHENFOLGE = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];

/** Tage mit gleichen Zeiten werden zu einem Eintrag zusammengefasst; Ruhetage (null) entfallen. */
function oeffnungszeiten(studio) {
  const gruppen = new Map();
  for (const tag of TAG_REIHENFOLGE) {
    const zeiten = studio.oeffnungszeiten[tag];
    if (!zeiten) continue;
    const schluessel = zeiten.join('-');
    if (!gruppen.has(schluessel)) gruppen.set(schluessel, { zeiten, tage: [] });
    gruppen.get(schluessel).tage.push(TAG_ENGLISCH[tag]);
  }
  return [...gruppen.values()].map(({ zeiten, tage }) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: tage,
    opens: zeiten[0],
    closes: zeiten[1],
  }));
}

function geschlossen(von, bis) {
  return { '@type': 'OpeningHoursSpecification', opens: '00:00', closes: '00:00', validFrom: von, validThrough: bis };
}

/**
 * Schließzeiträume: „geschlossen“ wird in schema.org als opens = closes = 00:00 ausgedrückt.
 * Mit heute kommen die gesetzlichen Feiertage der nächsten 365 Tage dazu (dieselbe Regel wie auf der Seite).
 */
function schliesstage(studio, heute) {
  const eigene = studio.schliesstage.map((s) => geschlossen(s.von, s.bis));
  if (!heute) return eigene;
  const feiertage = [];
  for (let n = 0; n <= 365; n += 1) {
    const tag = tagPlusN(heute, n);
    if (schliessung(studio, tag)?.feiertag) feiertage.push(geschlossen(isoDatum(tag), isoDatum(tag)));
  }
  return [...eigene, ...feiertage];
}

/**
 * @param {object} studio
 * @param {{url?: string, basis?: string, heute?: Date}} [optionen]  url = Adresse der fertigen Seite, basis =
 *   Adresse der Website (beides kennt nur der Build; ohne basis kein image), heute = Datum für die Feiertage
 * @returns {object} JSON-LD-Objekt für ein Studio
 */
export function erzeugeJsonLd(studio, { url, basis, heute } = {}) {
  const k = studio.kontakt;
  return {
    '@context': 'https://schema.org',
    '@type': 'FurnitureStore',
    name: studio.name,
    ...(url ? { url } : {}),
    description: studio.seo.beschreibung,
    ...(basis && studio.hero.bild ? { image: [new URL(`${studio.hero.bild.datei}-1280.webp`, basis).href] } : {}),
    address: {
      '@type': 'PostalAddress',
      streetAddress: k.strasse,
      postalCode: k.plz,
      addressLocality: k.ort,
      addressCountry: 'DE',
    },
    telephone: k.telefon,
    email: k.email,
    openingHoursSpecification: oeffnungszeiten(studio),
    specialOpeningHoursSpecification: schliesstage(studio, heute),
    areaServed: [k.ort, ...studio.nachbarorte.map((o) => o.name)].map((name) => ({
      '@type': 'City',
      name,
    })),
  };
}

/**
 * Fertiges <script>-Element für das statische HTML. Im JSON wird jedes „<“ zu \u003c: sonst könnte ein Text
 * wie „</script>“ im Studionamen das Element vorzeitig schließen und Markup einschleusen.
 * (setzeJsonLd unten braucht das nicht: textContent wird nie als HTML gelesen.)
 */
export function jsonLdSkript(daten) {
  const json = JSON.stringify(daten, null, 2).replaceAll('<', '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}

/** Schreibt (oder ersetzt) das JSON-LD-Skript im <head>. */
export function setzeJsonLd(daten) {
  let skript = document.getElementById('json-ld');
  if (!skript) {
    skript = document.createElement('script');
    skript.type = 'application/ld+json';
    skript.id = 'json-ld';
    document.head.append(skript);
  }
  skript.textContent = JSON.stringify(daten, null, 2);
}
