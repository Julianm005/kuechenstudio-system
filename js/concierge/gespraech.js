// gespraech.js – Zustandsmaschine des Concierge-Chats, ohne DOM.
// Nimmt eine Nachricht des Studios und den Stand des Entwurfs und liefert Antwort, Schnellantworten und die
// vollständige neue Operationenliste des Entwurfs. Prüfung und Freigabe bleiben im Panel „Änderungen“.
//
// G = { offen: { fn, basis } | null, letzter: { vorherOps, nachherOps } | null }
//   offen   – Rückfrage, deren Antwort die nächste Nachricht ist; gilt nur, solange der Stand (basis) gleich bleibt.
//   letzter – der letzte Wunsch, für Korrekturen; gilt nur, solange der Entwurf seither unverändert ist.
// Kontext k = { live, ops, undoVon, heute, schema }; ops = aktueller Entwurf.
import { fuegeOpHinzu, gleich, pruefeEntwurf, wendeOpsAn } from '../aenderung.js';
import { erlaubtImChat } from './felder.js';
import { interpretiereKorrektur } from './korrektur.js';
import { interpretiere } from './regeln.js';
import { korrigiere } from './sprache.js';
import { szenarien, TEXTE } from './texte.js';

export const MAX_LAENGE = 500;

/** Wünsche, die das Team erledigt (Design, Texte der Startseite, Kundenstimmen, vorhandene Küchen). */
const TEAM_AUFGABE = /farbe|design|theme|\brot\b|\bblau\b|\bgrün\b|schrift|kundenstimme|bewertung|rezension|seitentitel|überschrift|logo|foto|\bbild\b|küche/i;

export const neuesGespraech = () => ({ offen: null, letzter: null });

const antwort = (g, text, chips = []) => ({ g, antwort: text, chips, entwurf: null });
const beispiele = (live, n) => szenarien(live).slice(0, n).map((s) => ({ text: s.text, kurz: s.kurz }));

/**
 * @param {object} g  Gespräch (wird nicht verändert)
 * @param {string} text  Nachricht des Studios
 * @param {object} k  Kontext
 * @param {object} [vorgabe]  fertiges Ergebnis eines anderen Interpreters (KI) statt der Regeln
 * @returns {{g: object, antwort: string, chips: {text: string, kurz?: string}[], entwurf: object[] | null}}
 */
export function verarbeite(g, text, k, vorgabe = null) {
  text = (text ?? '').trim();
  if (!text) return antwort(g, TEXTE.leer, beispiele(k.live, 3));
  if (text.length > MAX_LAENGE) return antwort(g, TEXTE.zuLang);
  if (k.undoVon) return antwort(g, TEXTE.ruecknahmeOffen);

  const basis = wendeOpsAn(k.live, k.ops).daten;
  const offenAktiv = g.offen && gleich(g.offen.basis, basis);
  const letzterAktiv = g.letzter && gleich(g.letzter.nachherOps, k.ops);

  // Ein Vorschlag der KI bezieht sich auf den Stand bei der Anfrage; hat sich der Entwurf seither geändert, verfällt er
  // (Positionen in Listen würden sonst auf den falschen Eintrag zeigen).
  if (vorgabe?.basis && !gleich(vorgabe.basis, basis)) return antwort({ offen: null, letzter: g.letzter }, TEXTE.verfallen);
  // Antwort auf eine offene Rückfrage hat Vorrang: „Vom 27.12. bis 5.1.“ ist sonst selbst ein neuer Wunsch
  let r = vorgabe ?? (offenAktiv ? g.offen.fn(korrigiere(text)) : null) ?? interpretiere(text, basis, k.heute);
  let korrektur = false;
  if (!r && letzterAktiv) {
    r = interpretiereKorrektur(text, g.letzter.wunschOps, wendeOpsAn(k.live, g.letzter.vorherOps).daten, k.heute);
    korrektur = Boolean(r?.ops);
  }
  const neuesG = (aenderung) => ({ offen: null, letzter: g.letzter, ...aenderung });

  if (!r) {
    if (g.offen && !offenAktiv) return antwort(neuesG({}), TEXTE.verfallen);
    return antwort(neuesG({}), TEAM_AUFGABE.test(text) ? TEXTE.teamAufgabe : TEXTE.nichtVerstanden, TEAM_AUFGABE.test(text) ? [] : beispiele(k.live, 3));
  }
  if (r.zurueck) {
    return { g: { offen: null, letzter: null }, antwort: r.antwort, chips: [], entwurf: g.letzter.vorherOps };
  }
  if (!r.ops) {
    const offen = r.offen ? { fn: r.offen, basis } : null;
    return antwort(neuesG({ offen }), r.antwort, r.chips ?? []);
  }

  // Ein Wunsch mit Operationen: nur erlaubte Stellen, danach Prüfung wie im Panel „Änderungen“
  if (!r.ops.every((op) => erlaubtImChat(op, k.schema))) return antwort(neuesG({}), TEXTE.teamAufgabe);
  const ausgang = korrektur ? g.letzter.vorherOps : k.ops;
  const entwurf = r.ops.reduce((acc, op) => fuegeOpHinzu(k.live, acc, op), ausgang);
  if (gleich(entwurf, k.ops)) return antwort(neuesG({}), TEXTE.nichtsNeu);
  const pruef = pruefeEntwurf(k.live, entwurf, k.heute, k.schema);
  if (pruef.gesperrt) {
    const grund = pruef.funde.find((f) => f.stufe === 'fehler')?.text ?? 'Die Prüfung ist fehlgeschlagen.';
    return antwort(neuesG({}), `Das kann ich so nicht übernehmen: ${grund}`);
  }
  const warnung = r.ohneWarnung ? '' : pruef.funde.filter((f) => f.stufe === 'warnung').map((f) => f.text).join(' ');
  return {
    g: { offen: null, letzter: { vorherOps: ausgang, nachherOps: entwurf, wunschOps: r.ops } },
    antwort: warnung ? `${r.antwort} ${warnung}` : r.antwort,
    chips: [],
    entwurf,
  };
}
