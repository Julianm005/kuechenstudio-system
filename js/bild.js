// bild.js – Foto als <img> mit srcset (reines Modul, kein DOM).
// Die WebP-Dateien erzeugt werkzeuge/bilder.py: <datei>-640.webp, -1280.webp, -2000.webp.
// Seitenverhältnis je Rolle fest (Hero 3:2, Galerie 4:3), damit width/height stimmen und nichts springt.

import { esc } from './text.js';

export const BREITEN = [640, 1280, 2000];
const MITTE = 1280;

const ROLLEN = {
  hero: { hoehe: 853, sizes: '(min-width: 70rem) 70rem, 100vw', lade: 'loading="eager" fetchpriority="high"' },
  galerie: { hoehe: 960, sizes: '(min-width: 60rem) 33vw, (min-width: 40rem) 50vw, 100vw', lade: 'loading="lazy"' },
};

/** Fotos aus einem Studio entfernen (Vorlage für neue Studios: ohne Foto zeigt die Seite SVG und Farbwähler). */
export function entferneFotos(studio) {
  delete studio.hero.bild;
  for (const k of studio.kuechen) delete k.bild;
  return studio;
}

/**
 * @param {{bild: {datei: string}, alt: string, rolle: 'hero'|'galerie', wurzel: string}} optionen
 *   wurzel: Pfad von der Seite zurück ins Wurzelverzeichnis (routen.wurzel).
 */
export function bildHtml({ bild, alt, rolle, wurzel }) {
  const r = ROLLEN[rolle];
  if (!r) throw new Error(`Unbekannte Rolle „${rolle}“ für Bild`);
  const pfad = (breite) => esc(`${wurzel}${bild.datei}-${breite}.webp`);
  const srcset = BREITEN.map((b) => `${pfad(b)} ${b}w`).join(', ');
  return `<img src="${pfad(MITTE)}" srcset="${srcset}" sizes="${r.sizes}" width="${MITTE}" height="${r.hoehe}" alt="${esc(alt)}" ${r.lade} decoding="async">`;
}
