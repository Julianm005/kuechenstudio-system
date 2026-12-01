// texte.js – Antworten des Concierge in Kundensprache (Sie-Form, kurz, ohne Fachwörter) und Beispiel-Sätze.
import { TAGNAMEN } from '../aenderung.js';

/**
 * Beispiel-Wünsche für die Schnellwahl, aus den Daten des Studios erzeugt (Namen, Öffnungszeiten),
 * damit jeder Satz in jedem Studio etwas bewirkt.
 */
export function szenarien(studio) {
  const liste = [];
  const tag = Object.entries(studio.oeffnungszeiten).find(([, z]) => z && Number(z[1].slice(0, 2)) > Number(z[0].slice(0, 2)) + 1);
  if (tag) {
    const bis = Number(tag[1][1].slice(0, 2)) - 1;
    liste.push({ kurz: `${TAGNAMEN[tag[0]]} kürzer`, text: `${TAGNAMEN[tag[0]]}s nur noch bis ${bis} Uhr` });
  }
  liste.push({ kurz: 'Inventur', text: 'Am 20.1. Inventur' });
  liste.push({ kurz: 'Neue Aktion', text: 'Neue Aktion: 10 % auf alle Geräte' });
  liste.push({ kurz: 'Neu im Team', text: 'Neu im Team: Lisa Hoffmann, Küchenplanerin' });
  const letzte = studio.team.at(-1);
  if (letzte) liste.push({ kurz: `${letzte.name.split(' ')[0]} geht`, text: `${letzte.name.split(' ')[0]} ist nicht mehr bei uns` });
  liste.push({ kurz: 'Neue Küche', text: 'Neue Küche in Anthrazit, grifflos' });
  return liste;
}

export const TEXTE = {
  begruessung: 'Guten Tag! Ich bin Ihr Concierge. Schreiben Sie mir einfach, was sich auf Ihrer Website ändern soll. Ich lege es als Entwurf an; online geht nur, was Sie im Panel „Änderungen“ prüfen und freigeben.',
  nichtVerstanden: 'Das habe ich leider nicht verstanden. Ich kann zum Beispiel Öffnungszeiten, Betriebsferien, Aktionen, Team, Telefonnummer, Marken, Einzugsorte, neue Küchen und häufige Fragen ändern. Probieren Sie eines dieser Beispiele:',
  teamAufgabe: 'Das ändere ich nicht selbst. Texte der Startseite, Seitentitel, Design, Kundenstimmen und vorhandene Küchen gehören zur Pflege der Website. Alles andere erledige ich gern, zum Beispiel Öffnungszeiten, Aktionen oder Team.',
  leer: 'Schreiben Sie mir, was sich ändern soll, zum Beispiel:',
  zuLang: 'Bitte schreiben Sie kürzer, höchstens 500 Zeichen.',
  ruecknahmeOffen: 'Bitte geben Sie zuerst die Rücknahme frei oder verwerfen Sie sie. Danach kümmere ich mich um Ihren Wunsch.',
  verfallen: 'Der Entwurf hat sich inzwischen geändert. Bitte schreiben Sie den Wunsch noch einmal, damit ich ihn auf den aktuellen Stand beziehe.',
  nichtsNeu: 'Das steht schon so auf Ihrer Website, es ändert sich nichts.',
};
