// kueche.js – „Neue Ausstellungsküche“ per Text. Es entsteht eine Illustration aus den Farbwörtern; Fotos folgen mit Phase 7.
// Ergebnisformat wie inhalte.js: null | { antwort, chips?, offen? } | { ops, antwort }.
import { slugFuer } from '../editor.js';

const NACH = ' Schauen Sie kurz in die Vorschau. Passt das so?';
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const FARBEN = {
  anthrazit: '#4a4d52', schwarz: '#2b2b2b', weiß: '#f2f0ec', weiss: '#f2f0ec', grau: '#9a9ea3', salbei: '#8aa595', grün: '#6f8f7a',
  blau: '#5b7c99', beige: '#d9cdb8', sand: '#d9cdb8', creme: '#efe6d2', eiche: '#b98d5f', holz: '#b98d5f', rot: '#a8473f',
};
const STILE = [[/grifflos/, 'grifflos'], [/landhaus/, 'landhaus'], [/insel/, 'insel']];

/** Zuständig, wenn „Neue … Küche“ geschrieben wird. Das Schema verlangt eine Marke; fehlt sie, wird nachgefragt. */
export function interpretiereKueche(eingabe, text, daten) {
  if (!/^(?:neue[rsmn]?|eine neue)\s+\S*küche/.test(text)) return null;
  const rest = eingabe.replace(/\s+/g, ' ').trim().replace(/^(?:eine\s+)?neue[rsmn]?\s+/i, '')
    .replace(/^\S*küche\s*[:–—]\s*/i, '') // „Neue Küche: Grifflos in Salbei“ → der Titel folgt nach dem Doppelpunkt
    .replace(/[\s.!]+$/, '');
  return bauen(rest, daten);
}

function bauen(text, daten, markeVorgabe = null) {
  const teile = text.split(/\s*[:–—.]\s+|\s*[:–—]\s*|,\s+/);
  const titel = gross(teile[0]).slice(0, 80);
  if (titel.length < 3) return { antwort: 'Wie soll die Küche heißen? Zum Beispiel: „Neue Küche in Anthrazit, grifflos“.' };
  if (daten.kuechen.some((k) => k.titel.toLowerCase() === titel.toLowerCase())) {
    return { antwort: `Eine Küche „${titel}“ gibt es schon in Ihrer Ausstellung.` };
  }
  const t = text.toLowerCase();
  const marke = markeVorgabe ?? daten.marken.find((m) => t.includes(m.toLowerCase()));
  if (!marke) {
    return {
      antwort: 'Von welcher Marke ist die Küche?',
      chips: daten.marken.map((m) => ({ text: m })),
      offen: (antwort) => (antwort.trim().length >= 2 && antwort.trim().length <= 40 ? bauen(text, daten, gross(antwort.trim())) : null),
    };
  }
  const besonderes = teile.slice(1).join(', ').trim();
  const farbe = Object.keys(FARBEN).find((w) => t.includes(w));
  const eintrag = {
    id: slugFuer(titel, daten.kuechen.map((k) => k.id)),
    titel,
    stil: STILE.find(([re]) => re.test(t))?.[1] ?? 'grifflos',
    front: FARBEN[farbe] ?? '#8aa595',
    arbeitsplatte: '#e9e4da',
    wand: '#f3f1ec',
    marke,
    beschreibung: (besonderes ? gross(besonderes) : `Neu in unserer Ausstellung: ${titel}. Kommen Sie vorbei und erleben Sie die Küche live.`).slice(0, 300),
    alt: `Illustration der Küche: ${titel}`.slice(0, 200),
  };
  return {
    ops: [{ op: 'add', liste: 'kuechen', eintrag }],
    antwort: `Ich habe die Küche „${titel}“ (${marke}) zur Ausstellung hinzugefügt. Als Bild zeige ich eine Illustration${farbe ? ` in ${gross(farbe)}` : ''}, ein Foto ist später möglich.${NACH}`,
  };
}
