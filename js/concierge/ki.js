// ki.js – Optionaler Interpreter über eine lokale Ollama-Instanz (http://localhost:11434). Nur lokal, nie online.
// Das Modell bekommt die Nachricht, den aktuellen Stand und die erlaubten Änderungen und muss JSON liefern.
// Die Antwort läuft danach durch dieselbe Prüfung wie jeder Regel-Vorschlag (gespraech.js). Das Modell erzeugt nie HTML.
// Online und ohne ?ki wird nichts angefragt, die Auswahl bleibt unsichtbar.
import { beschreibeAlle, TAGNAMEN } from '../aenderung.js';
import { isoDatum, tagKuerzel } from '../zeit.js';
import { erlaubtImChat } from './felder.js';

const SERVER = 'http://localhost:11434';
const ERLAUBTE_OPS = ['set', 'add', 'remove'];
const ERLAUBTE_FELDER = ['op', 'pfad', 'wert', 'liste', 'eintrag', 'position'];
const MAX_OPS = 8;

/** Ollama wird nur angefragt, wenn die Seite lokal mit ?ki geöffnet wird. Browser melden eine verweigerte Verbindung
 *  sonst als Konsolenfehler, auch wenn man sie abfängt; ohne ?ki (und online) gibt es deshalb gar keine Anfrage. */
export function kiGewuenscht() {
  const ort = globalThis.location;
  if (!ort) return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(ort.hostname) && new URLSearchParams(ort.search).has('ki');
}

/** Prüft, ob Ollama erreichbar ist. Liefert die Namen der Chat-Modelle (ohne Embedding-Modelle), kleinste zuerst, oder []. Wirft nie. */
export async function findeOllama() {
  if (!kiGewuenscht()) return [];
  try {
    const abbruch = new AbortController();
    const timer = setTimeout(() => abbruch.abort(), 1200);
    const res = await fetch(`${SERVER}/api/tags`, { signal: abbruch.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const modelle = (await res.json()).models ?? [];
    return modelle.filter((m) => !/embed/i.test(m.name)).sort((a, b) => a.size - b.size).map((m) => m.name);
  } catch {
    return [];
  }
}

/** Der Stand als Text mit Positionen („aktionen[1]: …“), damit das Modell Einträge per Position ansprechen kann. */
function standText(basis) {
  const zeilen = [
    `name: ${basis.name}`,
    `slogan: ${basis.slogan}`,
    `kontakt: ${Object.entries(basis.kontakt).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    `oeffnungszeiten: ${Object.entries(basis.oeffnungszeiten).map(([t, z]) => `${t}=${z ? z.join('-') : 'geschlossen'}`).join(', ')}`,
    `marken: ${basis.marken.join(', ')}`,
  ];
  const liste = (name, eintraege, text) => eintraege.forEach((e, i) => zeilen.push(`${name}[${i}]: ${text(e)}`));
  liste('schliesstage', basis.schliesstage, (s) => `${s.von} bis ${s.bis}, ${s.grund}`);
  liste('aktionen', basis.aktionen, (a) => `${a.titel} (${a.gueltigAb} bis ${a.gueltigBis})`);
  liste('team', basis.team, (p) => `${p.name}, ${p.rolle}`);
  liste('faq', basis.faq, (f) => f.frage);
  liste('nachbarorte', basis.nachbarorte, (o) => `${o.name}, ${o.km} km`);
  return zeilen.join('\n');
}

export function systemPrompt(basis, heute) {
  return `Du bist der Concierge eines Küchenstudios und hilfst dem Studio, die Website zu pflegen. Du siezt, antwortest kurz auf Deutsch und benutzt nie die Wörter JSON, Pfad oder Operation.
Heute ist ${TAGNAMEN[tagKuerzel(heute)]}, der ${isoDatum(heute)}. Datumsangaben schreibst du als JJJJ-MM-TT. Ohne Jahresangabe meint der Studioinhaber das nächste Vorkommen.

Du änderst die Website nie direkt, du schlägst nur Änderungen vor. Antworte ausschließlich mit einem JSON-Objekt:
{"ops": [ ... ]}
Fehlt eine Angabe oder ist der Wunsch unklar, antworte stattdessen mit {"rueckfrage": "eine kurze Frage"}.
Passt der Wunsch nicht zu den Möglichkeiten, antworte mit {"rueckfrage": "..."} und nenne, was du kannst.

Erlaubte Änderungen (ops), Positionen zählen ab 0 wie im Stand unten:
- {"op":"set","pfad":"oeffnungszeiten.mo","wert":["10:00","18:00"]} (Tage mo di mi do fr sa so; wert null = geschlossen)
- {"op":"set","pfad":"kontakt.telefon","wert":"0123 4567890"} (weitere Pfade: name, slogan, kontakt.strasse, kontakt.plz, kontakt.ort, kontakt.email)
- {"op":"set","pfad":"aktionen.1.gueltigBis","wert":"JJJJ-MM-TT"} (Aktion verlängern; ebenso team.0.rolle, team.0.name)
- {"op":"add","liste":"schliesstage","eintrag":{"von":"2026-12-24","bis":"2027-01-01","grund":"Betriebsferien"}}
- {"op":"add","liste":"aktionen","eintrag":{"titel":"...","text":"...","gueltigAb":"JJJJ-MM-TT","gueltigBis":"JJJJ-MM-TT"}} (ein Enddatum ist Pflicht)
- {"op":"add","liste":"team","eintrag":{"name":"Vor- und Nachname","rolle":"...","seit":2026}}
- {"op":"add","liste":"faq","eintrag":{"frage":"...?","antwort":"..."}}
- {"op":"add","liste":"marken","eintrag":"Markenname"}
- {"op":"add","liste":"nachbarorte","eintrag":{"name":"Ort","slug":"ort","km":12}}
- {"op":"remove","liste":"aktionen|schliesstage|team|faq|marken|nachbarorte","position":0}
Erfinde nichts, was der Studioinhaber nicht gesagt hat. Alles andere (Design, Texte der Startseite, Kundenstimmen, Küchen) macht das Team: dann fragst du nach oder lehnst höflich ab.

Aktueller Stand:
${standText(basis)}`;
}

/** Entfernt alles, was keine erlaubte Operation ist. Gibt null zurück, wenn nichts Brauchbares übrig bleibt. */
export function bereinige(ops, schema) {
  if (!Array.isArray(ops) || !ops.length || ops.length > MAX_OPS) return null;
  const sauber = [];
  for (const o of ops) {
    if (!o || typeof o !== 'object' || !ERLAUBTE_OPS.includes(o.op)) return null;
    const neu = {};
    for (const k of ERLAUBTE_FELDER) if (k in o) neu[k] = o[k];
    if (!erlaubtImChat(neu, schema)) return null;
    sauber.push(neu);
  }
  return sauber;
}

/**
 * Fragt das Modell. verlauf: bisherige Nachrichten [{role, content}] (die letzten werden mitgegeben).
 * Ergebnis wie bei den Regeln: null (unbrauchbar) | { antwort } (Rückfrage) | { ops, antwort }.
 */
export async function interpretiereKI(text, basis, heute, modell, verlauf, schema) {
  try {
    const abbruch = new AbortController();
    const timer = setTimeout(() => abbruch.abort(), 90000);
    const res = await fetch(`${SERVER}/api/chat`, {
      method: 'POST',
      signal: abbruch.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modell,
        stream: false,
        think: false, // Denk-Modelle (z. B. Qwen) sollen direkt antworten
        format: 'json',
        options: { temperature: 0 },
        messages: [{ role: 'system', content: systemPrompt(basis, heute) }, ...verlauf.slice(-6), { role: 'user', content: text }],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const antwort = JSON.parse((await res.json()).message?.content ?? '');
    if (typeof antwort.rueckfrage === 'string' && antwort.rueckfrage.trim()) return { antwort: antwort.rueckfrage.trim().slice(0, 400) };
    const ops = bereinige(antwort.ops, schema);
    if (!ops) return null;
    // Den Text schreibt nicht das Modell (es kann Angaben erfinden), sondern wir beschreiben die tatsächliche Änderung.
    let satz = 'Ich habe Ihren Wunsch vorbereitet.';
    try { satz = `Ich habe Folgendes vorbereitet: ${beschreibeAlle(ops, basis).join('; ')}.`; } catch { /* Standardtext */ }
    return { ops, antwort: `${satz} Schauen Sie kurz in die Vorschau. Passt das so?` };
  } catch {
    return null;
  }
}
