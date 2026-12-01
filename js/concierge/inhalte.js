// inhalte.js – Regeln für Aktionen, häufige Fragen, Kontakt und Slogan (Team, Marken, Orte folgen unten).
// Wird von interpretiere() in regeln.js zuerst aufgerufen. Erzeugt nur Operationen (set/add/remove per Pfad und Index).
// Ergebnis: null (nicht zuständig) | { antwort, chips?, offen? } (Rückfrage/Hinweis) | { ops, antwort }.
// Rückfragen liefern `offen(text)`: nimmt die nächste Nachricht als Antwort und gibt wieder ein Ergebnis
// (oder null, wenn die Antwort nicht passt) zurück. Die Operationen beziehen sich auf den übergebenen Stand `daten`.
import { aktionSichtbar, deKurz, isoDatum, tagPlusN } from '../zeit.js';

const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const NACH = ' Schauen Sie kurz in die Vorschau. Passt das so?';
export const ROLLE = /planer|berater|monteur|meister|leiter|inhaber|verkauf|verkäuf|leitung|assistent|assistenz|azubi|auszubildend|büro|projekt|service|designer|tischler|schreiner|disponent|logistik|innendienst|außendienst|kauffrau|kaufmann/i;

export function interpretiereInhalte(eingabe, text, daten, heute, findeDaten) {
  const orig = eingabe.replace(/\s+/g, ' ').trim();
  const h = { daten, heute, findeDaten };
  return faq(orig, daten)
    ?? faqEntfernen(orig, text, daten)
    ?? kontakt(orig, daten)
    ?? telefon(orig, daten)
    ?? slogan(orig, daten)
    ?? aktionAnlegen(orig, h)
    ?? aktionAendern(orig, text, h);
}

// ---------- FAQ ----------

function faq(orig, daten) {
  const m = /(?:füg\w*\s+hinzu|neue\s+faq|faq)\s*[:,-]\s*(.+)$/i.exec(orig);
  if (!m) return null;
  const q = m[1].indexOf('?');
  const frage = q >= 0 ? m[1].slice(0, q + 1).trim() : '';
  const antwort = q >= 0 ? m[1].slice(q + 1).trim() : '';
  if (!frage || !antwort) {
    return { antwort: 'Für die häufigen Fragen brauche ich die Frage und die Antwort. Zum Beispiel: „Füg hinzu: Liefern Sie auch nach Dresden? Ja, kostenlos.“' };
  }
  if (daten.faq.some((f) => f.frage.toLowerCase() === frage.toLowerCase())) {
    return { antwort: `Diese Frage steht schon bei den häufigen Fragen: „${gross(frage)}“.` };
  }
  return {
    ops: [{ op: 'add', liste: 'faq', eintrag: { frage: gross(frage), antwort: gross(antwort) } }],
    antwort: `Ich habe die Frage „${gross(frage)}“ zu den häufigen Fragen hinzugefügt.${NACH}`,
  };
}

function faqEntfernen(orig, text, daten) {
  if (!/\b(?:frage|faq)\b/.test(text) || !/lösch|entfern|streich/.test(text) || /hinzu/.test(text)) return null;
  const treffer = daten.faq.filter((f) => f.frage.toLowerCase().split(/[^a-zäöüß0-9]+/)
    .some((w) => w.length >= 5 && !['frage', 'fragen', 'häufige'].includes(w) && text.includes(w)));
  const entfernen = (f) => ({
    ops: [{ op: 'remove', liste: 'faq', position: daten.faq.indexOf(f) }],
    antwort: `Ich habe die Frage „${f.frage}“ entfernt.${NACH}`,
  });
  if (treffer.length === 1) return entfernen(treffer[0]);
  return {
    antwort: treffer.length > 1 ? 'Welche Frage meinen Sie?' : 'Welche Frage soll ich entfernen?',
    chips: (treffer.length > 1 ? treffer : daten.faq).map((f) => ({ text: f.frage, kurz: f.frage.length > 40 ? `${f.frage.slice(0, 38)}…` : f.frage })),
    offen: (antwort) => {
      const g = daten.faq.filter((f) => f.frage.toLowerCase() === antwort.toLowerCase());
      return g.length === 1 ? entfernen(g[0]) : null;
    },
  };
}

// ---------- E-Mail und Adresse ----------

function kontakt(orig, daten) {
  const mail = /(?:e-?mail(?:-adresse)?|mail)\s*(?:ist|lautet|:)?\s*[:,-]?\s*([^\s@,;]+@[^\s@,;]+\.[^\s@,;.]+)/i.exec(orig);
  if (mail) {
    if (mail[1] === daten.kontakt.email) return { antwort: `Die E-Mail-Adresse ${mail[1]} steht bereits auf Ihrer Website.` };
    return { ops: [{ op: 'set', pfad: 'kontakt.email', wert: mail[1] }], antwort: `Ich habe die E-Mail-Adresse auf ${mail[1]} geändert.${NACH}` };
  }
  const adr = /^(?:die\s+)?(?:neue\s+)?adresse\s*(?:ist|lautet)?\s*[:,-]?\s*(.+)$/i.exec(orig);
  if (!adr) return null;
  const m = /^(.+?\s\d{1,4}\s?[a-z]?)\s*,?\s*(\d{5})\s+(.+)$/i.exec(adr[1].trim());
  if (!m) return { antwort: 'Wie lautet die neue Adresse genau? Bitte mit Straße, Hausnummer, Postleitzahl und Ort, zum Beispiel: „Neue Adresse: Musterstraße 5, 01662 Meißen“.' };
  const [, strasse, plz, ort] = m;
  const felder = [['strasse', strasse.trim()], ['plz', plz], ['ort', ort.trim()]].filter(([k, v]) => daten.kontakt[k] !== v);
  if (!felder.length) return { antwort: 'Diese Adresse steht bereits auf Ihrer Website.' };
  return {
    ops: felder.map(([k, v]) => ({ op: 'set', pfad: `kontakt.${k}`, wert: v })),
    antwort: `Ich habe die Adresse auf ${strasse.trim()}, ${plz} ${ort.trim()} geändert.${NACH}`,
  };
}

// ---------- Telefonnummer ----------

function telefon(orig, daten) {
  const m = /(?:nummer|telefon\w*|rufnummer|erreichbar unter)\s*(?:ist|lautet|:)?\s*([+0-9][0-9 +/()-]*)/i.exec(orig);
  if (!m) return null;
  const nummer = m[1].trim();
  if (nummer === daten.kontakt.telefon) return { antwort: `Die Telefonnummer ${nummer} steht bereits auf Ihrer Website.` };
  return {
    ops: [{ op: 'set', pfad: 'kontakt.telefon', wert: nummer }],
    antwort: `Ich habe die Telefonnummer auf ${nummer} geändert.${NACH}`,
  };
}

// ---------- Aktionen ----------

/** Datumsangaben aus einem Text schneiden; liefert { ohne, ende, start, fehler }. */
function trenneDaten(orig, heute, findeDaten) {
  const { daten: dat, fehler } = findeDaten(orig.toLowerCase(), heute);
  if (fehler) return { fehler };
  let ohne = orig;
  let ende = null;
  let start = null;
  for (const d of [...dat].reverse()) {
    if (d.art === 'relativ' || d.art === 'tag') continue;
    const davor = ohne.slice(0, d.idx);
    if (/\bab\s*$/i.test(davor)) start = d.iso; else ende = ende ?? d.iso;
    ohne = davor.replace(/\b(?:bis|ab|vom|zum|noch)\s*$/i, '') + ohne.slice(d.idx + d.len);
  }
  return { ohne: ohne.replace(/\s+/g, ' ').replace(/[\s,.:;-]+$/, '').trim(), ende, start };
}

/** Antwort auf „Bis wann?“: ISO-Datum, null (ohne Enddatum) oder undefined (nicht verstanden). */
export function leseEnde(t, h) {
  const x = t.toLowerCase();
  if (/ohne (?:end|datum)|unbefristet|kein(?:en)? (?:end|datum)|offen/.test(x)) return null;
  if (/(?:ende (?:des|dieses) monats|monatsende)/.test(x)) return isoDatum(new Date(h.heute.getFullYear(), h.heute.getMonth() + 1, 0));
  let m = /(\d{1,2})\s*wochen?/.exec(x);
  if (m) return isoDatum(tagPlusN(h.heute, 7 * +m[1]));
  m = /(\d{1,2})\s*monate?/.exec(x);
  if (m) return isoDatum(new Date(h.heute.getFullYear(), h.heute.getMonth() + +m[1], h.heute.getDate()));
  m = /(\d{1,3})\s*tage?/.exec(x);
  if (m) return isoDatum(tagPlusN(h.heute, +m[1]));
  const d = trenneDaten(t, h.heute, h.findeDaten);
  return d.ende ?? undefined;
}

const ENDE_CHIPS = [{ text: 'Ende des Monats' }, { text: '4 Wochen' }, { text: '3 Monate' }];

function aktionErgebnis(titel, ab, bis, h) {
  const eintrag = { titel, text: `Jetzt bei ${h.daten.name}: ${titel}.`, gueltigAb: ab, gueltigBis: bis };
  const jahr = h.heute.getFullYear();
  const dauer = `bis ${deKurz(bis, jahr)}`;
  const beginn = ab === isoDatum(h.heute) ? 'ab heute' : `ab ${deKurz(ab, jahr)}`;
  return {
    ops: [{ op: 'add', liste: 'aktionen', eintrag }],
    antwort: `Ich habe die Aktion „${titel}“ angelegt: ${beginn}, ${dauer}${dauer.endsWith('.') ? '' : '.'}${NACH}`,
  };
}

function aktionAnlegen(orig, h) {
  const m = /^(?:neue|neues)\s+aktion\s*[:,-]?\s*(.*)$/i.exec(orig);
  if (!m) return null;
  const t = trenneDaten(m[1], h.heute, h.findeDaten);
  if (t.fehler) return { antwort: t.fehler };
  if (t.ohne.length < 3) {
    return { antwort: 'Wie soll die Aktion heißen? Zum Beispiel: „Neue Aktion: 10 % auf alle Geräte bis Ende Januar“.' };
  }
  const titel = gross(t.ohne);
  const vorhanden = h.daten.aktionen.find((a) => a.titel.toLowerCase() === titel.toLowerCase());
  if (vorhanden) return aktionVorhanden(vorhanden, h);
  const ab = t.start ?? isoDatum(h.heute);
  if (t.ende || t.start) return aktionErgebnis(titel, ab, t.ende, h); // Datum genannt: keine Rückfrage
  return fragEnde('Bis wann soll die Aktion laufen?', titel, ab, h);
}

/** Jede Aktion braucht ein Enddatum (Schema); „ohne Enddatum“ wird freundlich abgelehnt und die Frage bleibt offen. */
function fragEnde(frage, titel, ab, h) {
  return {
    antwort: frage,
    chips: ENDE_CHIPS,
    offen: (antwort) => {
      const ende = leseEnde(antwort, h);
      if (ende === undefined) return null;
      if (ende === null) return fragEnde('Jede Aktion braucht ein Enddatum, sonst bliebe sie für immer stehen. Bis wann soll sie laufen?', titel, ab, h);
      return aktionErgebnis(titel, ab, ende, h);
    },
  };
}

/** „Gibt es schon“: Auswahl Verlängern / Beenden, die Antwort wird weiterverarbeitet. */
function aktionVorhanden(a, h) {
  return {
    antwort: `Eine Aktion „${a.titel}“ gibt es schon. Möchten Sie sie verlängern oder beenden?`,
    chips: [{ text: 'Verlängern' }, { text: 'Beenden' }],
    offen: (antwort) => {
      const x = antwort.toLowerCase();
      if (/verläng/.test(x)) return aktionErledigen('verlaengern', a, trenneDaten(antwort, h.heute, h.findeDaten).ende ?? null, h);
      if (/lösch|entfern|streich/.test(x)) return aktionErledigen('loeschen', a, null, h);
      if (/beend|vorbei|stopp|aufhör/.test(x)) return aktionErledigen('beenden', a, null, h);
      return null;
    },
  };
}

/** Aktionen, deren Titelwort (ab 5 Buchstaben, ohne „Aktion“, oder Zahl) im Text vorkommt. */
function findeAktionen(text, liste) {
  return liste.filter((a) => a.titel.toLowerCase().split(/[^a-zäöüß0-9]+/)
    .some((w) => (w.length >= 5 && w !== 'aktion' && text.includes(w))
      || (/^\d+$/.test(w) && new RegExp(`(?<![\\d.])${w}(?![\\d.])`).test(text))));
}

function aktionAendern(orig, text, h) {
  if (!/aktion/.test(text)) return null;
  const verlaengern = /verläng/.test(text);
  const loeschen = /lösch|streich|entfern|\bweg\b/.test(text);
  const beenden = /vorbei|beend|endet|abgelaufen|nicht mehr/.test(text);
  if (!verlaengern && !beenden && !loeschen) return null;

  let ende = null;
  if (verlaengern) {
    const t = trenneDaten(orig, h.heute, h.findeDaten);
    if (t.fehler) return { antwort: t.fehler };
    ende = t.ende;
  }
  const modus = verlaengern ? 'verlaengern' : loeschen ? 'loeschen' : 'beenden';
  const alle = verlaengern || loeschen;
  const kandidaten = findeAktionen(text, alle ? h.daten.aktionen : h.daten.aktionen.filter((a) => aktionSichtbar(a, h.heute)));
  if (kandidaten.length === 1) return aktionErledigen(modus, kandidaten[0], ende, h);

  // Rückfrage: Auswahl unter den laufenden Aktionen
  const aktiv = loeschen ? h.daten.aktionen : h.daten.aktionen.filter((a) => aktionSichtbar(a, h.heute));
  if (!aktiv.length) return { antwort: loeschen ? 'Es gibt keine Aktion, die ich entfernen könnte.' : 'Aktuell läuft keine Aktion.' };
  return {
    antwort: 'Welche meinen Sie?',
    chips: aktiv.map((a) => ({ text: a.titel, kurz: a.titel.split(':')[0] })),
    offen: (antwort) => {
      const wahl = h.daten.aktionen.filter((a) => a.titel.toLowerCase() === antwort.toLowerCase());
      const treffer = wahl.length ? wahl : findeAktionen(antwort.toLowerCase(), aktiv);
      return treffer.length === 1 ? aktionErledigen(modus, treffer[0], ende, h) : null;
    },
  };
}

function aktionErledigen(modus, a, ende, h) {
  const jahr = h.heute.getFullYear();
  const position = h.daten.aktionen.indexOf(a);
  const entfernen = { op: 'remove', liste: 'aktionen', position };
  if (modus === 'loeschen') {
    return { ops: [entfernen], antwort: `Ich habe die Aktion „${a.titel}“ gelöscht.${NACH}` };
  }
  if (modus === 'verlaengern') {
    if (!ende) {
      return {
        antwort: `Bis wann soll „${a.titel}“ verlängert werden?`,
        chips: ENDE_CHIPS.slice(0, 2),
        offen: (antwort) => {
          const e = leseEnde(antwort, h);
          return e ? aktionErledigen(modus, a, e, h) : null;
        },
      };
    }
    return {
      ops: [{ op: 'set', pfad: `aktionen.${position}.gueltigBis`, wert: ende }],
      antwort: `Ich habe „${a.titel}“ bis ${deKurz(ende, jahr)} verlängert.${NACH}`,
    };
  }
  const gestern = isoDatum(tagPlusN(h.heute, -1));
  if (a.gueltigAb > gestern) {
    return { ops: [entfernen], antwort: `Ich habe „${a.titel}“ entfernt, sie wäre noch nicht gestartet.${NACH}` };
  }
  return {
    ops: [{ op: 'set', pfad: `aktionen.${position}.gueltigBis`, wert: gestern }],
    antwort: `Ich habe „${a.titel}“ beendet. Sie erscheint nicht mehr auf der Website.${NACH}`,
    ohneWarnung: true, // Das Enddatum in der Vergangenheit ist hier gewollt
  };
}

// ---------- Slogan ----------

function slogan(orig, daten) {
  const m = /^(?:unser\s+)?(?:neue[rn]?\s+)?slogan\s*(?:ist|lautet)?\s*[:,-]?\s*(.+)$/i.exec(orig);
  if (!m) return null;
  const neu = gross(m[1].trim().replace(/^[„"]|[“"]$/g, ''));
  if (neu === daten.slogan) return { antwort: 'Dieser Slogan steht bereits auf Ihrer Website.' };
  return { ops: [{ op: 'set', pfad: 'slogan', wert: neu }], antwort: `Ich habe den Slogan auf „${neu}“ geändert.${NACH}` };
}
