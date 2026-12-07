// aenderung.js – Änderungsmodell: Operationen anwenden, umkehren und in Kundensprache beschreiben.
// Reine Funktionen ohne DOM. Operationen adressieren per Pfad und Listenindex, weil die meisten Listen
// in den Studiodaten keine `id` haben.
//
// @typedef {{op:'set',pfad:string,wert:any}
//   | {op:'unset',pfad:string}
//   | {op:'add',liste:string,eintrag:object,position?:number}
//   | {op:'remove',liste:string,position:number}} Op

import { validiere } from './schema.js';
import { pruefe } from './check.js';
import { parseDatum } from './zeit.js';

export const TAGNAMEN = {
  mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag',
};

/** Welcher Teil der Website ändert sich bei welchem Feld? (Beschriftung für die Meldung, Abschnitte zum Markieren) */
const BEREICHE = {
  seo: { name: 'Seitentitel', abschnitte: [] },
  hero: { name: 'Hero-Text', abschnitte: ['hero-titel'] },
  kontakt: { name: 'Kontaktdaten', abschnitte: ['besuch'] },
  oeffnungszeiten: { name: 'Öffnungszeiten', abschnitte: ['besuch'] },
  aktionen: { name: 'Aktionen', abschnitte: ['aktionen'] },
  schliesstage: { name: 'Schließtage', abschnitte: ['besuch'] },
  kuechen: { name: 'Küchenbild', abschnitte: ['kuechen', 'hero-titel'] },
  nachbarorte: { name: 'Nachbarorte', abschnitte: ['orte'] },
  team: { name: 'Team', abschnitte: ['team'] },
  faq: { name: 'Häufige Fragen', abschnitte: ['faq-titel'] },
  marken: { name: 'Marken', abschnitte: ['marken-titel'] },
  slogan: { name: 'Slogan', abschnitte: ['hero-titel'] },
};

export function bereichFuer(pfad) {
  return BEREICHE[pfad.split('.')[0]] ?? { name: 'Daten', abschnitte: [] };
}

/** Eindeutige Vereinigung der Website-Abschnitte, die von den Operationen berührt werden. */
export function abschnitteVon(ops) {
  const alle = [];
  for (const op of ops) {
    for (const a of bereichFuer(op.pfad ?? op.liste).abschnitte) {
      if (!alle.includes(a)) alle.push(a);
    }
  }
  return alle;
}

// ---------- Pfade ----------

export function holePfad(obj, pfad) {
  return pfad.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/** Elternobjekt und letzter Schlüssel; wirft, wenn der Elternpfad fehlt. */
function elternVon(daten, pfad) {
  const teile = pfad.split('.');
  const schluessel = teile.pop();
  const eltern = teile.length ? holePfad(daten, teile.join('.')) : daten;
  if (eltern == null || typeof eltern !== 'object') throw new Error(`Pfad nicht vorhanden: ${pfad}`);
  return { eltern, schluessel };
}

function holeListe(daten, liste) {
  const l = holePfad(daten, liste);
  if (!Array.isArray(l)) throw new Error(`Liste nicht vorhanden: ${liste}`);
  return l;
}

const vorhanden = (eltern, schluessel) => (Array.isArray(eltern)
  ? Number(schluessel) < eltern.length
  : Object.prototype.hasOwnProperty.call(eltern, schluessel));

// ---------- Anwenden und Umkehren ----------

/**
 * Wendet Operationen der Reihe nach auf eine tiefe Kopie an. Die Eingabe bleibt unverändert.
 * Angewendete Operationen tragen den alten Zustand (alt, altFehlt, position), damit man sie umkehren kann.
 * @returns {{daten: object, angewendet: object[]}}
 */
export function wendeOpsAn(studio, ops) {
  const daten = structuredClone(studio);
  const angewendet = ops.map((op) => {
    switch (op.op) {
      case 'set': {
        const { eltern, schluessel } = elternVon(daten, op.pfad);
        const fehlt = !vorhanden(eltern, schluessel);
        const alt = eltern[schluessel];
        eltern[schluessel] = structuredClone(op.wert);
        return fehlt
          ? { op: 'set', pfad: op.pfad, wert: structuredClone(op.wert), altFehlt: true }
          : { op: 'set', pfad: op.pfad, wert: structuredClone(op.wert), alt: structuredClone(alt) };
      }
      case 'unset': {
        const { eltern, schluessel } = elternVon(daten, op.pfad);
        if (!vorhanden(eltern, schluessel)) throw new Error(`Pfad nicht vorhanden: ${op.pfad}`);
        const alt = eltern[schluessel];
        delete eltern[schluessel];
        return { op: 'unset', pfad: op.pfad, alt: structuredClone(alt) };
      }
      case 'add': {
        const l = holeListe(daten, op.liste);
        const position = op.position ?? l.length;
        if (!Number.isInteger(position) || position < 0 || position > l.length) {
          throw new Error(`Position nicht vorhanden: ${op.liste} ${position}`);
        }
        l.splice(position, 0, structuredClone(op.eintrag));
        return { op: 'add', liste: op.liste, eintrag: structuredClone(op.eintrag), position };
      }
      case 'remove': {
        const l = holeListe(daten, op.liste);
        if (!Number.isInteger(op.position) || op.position < 0 || op.position >= l.length) {
          throw new Error(`Position nicht vorhanden: ${op.liste} ${op.position}`);
        }
        const [alt] = l.splice(op.position, 1);
        return { op: 'remove', liste: op.liste, position: op.position, alt: structuredClone(alt) };
      }
      default:
        throw new Error(`Unbekannte Operation: ${op.op}`);
    }
  });
  return { daten, angewendet };
}

/** Kehrt angewendete Operationen um (umgekehrte Reihenfolge). */
export function umkehren(angewendet) {
  return [...angewendet].reverse().map((op) => {
    switch (op.op) {
      case 'set':
        return op.altFehlt
          ? { op: 'unset', pfad: op.pfad }
          : { op: 'set', pfad: op.pfad, wert: structuredClone(op.alt) };
      case 'unset':
        return { op: 'set', pfad: op.pfad, wert: structuredClone(op.alt) };
      case 'add':
        return { op: 'remove', liste: op.liste, position: op.position };
      case 'remove':
        return { op: 'add', liste: op.liste, eintrag: structuredClone(op.alt), position: op.position };
      default:
        throw new Error(`Unbekannte Operation: ${op.op}`);
    }
  });
}

// ---------- Beschreiben ----------

const FELDER = {
  titel: 'Titel', text: 'Text', gueltigAb: 'Gültig ab', gueltigBis: 'Gültig bis', von: 'Von', bis: 'Bis',
  grund: 'Grund', telefon: 'Telefon', email: 'E-Mail', name: 'Name', km: 'Entfernung (km)', slug: 'Adresse',
  stil: 'Stil', front: 'Front', arbeitsplatte: 'Arbeitsplatte', wand: 'Wand', alt: 'Bildbeschreibung',
  beschreibung: 'Beschreibung', rolle: 'Rolle', seit: 'Seit', frage: 'Frage', antwort: 'Antwort', slogan: 'Slogan',
  strasse: 'Straße', plz: 'Postleitzahl', ort: 'Ort',
};
const LISTEN = {
  aktionen: 'Aktion', schliesstage: 'Schließzeitraum', nachbarorte: 'Ort', kuechen: 'Küche',
  team: 'Teammitglied', faq: 'Frage', marken: 'Marke',
};

function datumKurz(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : text;
}

function wertText(wert) {
  if (wert == null) return 'nicht gesetzt';
  if (Array.isArray(wert)) return `${wert[0]}–${wert[1]} Uhr`;
  return `„${datumKurz(String(wert))}“`;
}

function eintragName(liste, eintrag) {
  const kopf = typeof eintrag === 'string' ? eintrag : (eintrag?.titel ?? eintrag?.name ?? eintrag?.grund ?? eintrag?.frage);
  return kopf ? `${LISTEN[liste] ?? 'Eintrag'} „${kopf}“` : (LISTEN[liste] ?? 'Eintrag');
}

/** Lesbare Bezeichnung eines Pfades, z. B. „Aktion „Winter“ – Titel“. `stand` liefert Namen von Listeneinträgen. */
export function bezeichnung(pfad, stand) {
  const t = pfad.split('.');
  if (t[0] === 'oeffnungszeiten') {
    const tag = `Öffnungszeiten ${TAGNAMEN[t[1]] ?? t[1]}`;
    return t.length === 3 ? `${tag} (${t[2] === '0' ? 'von' : 'bis'})` : tag;
  }
  if (LISTEN[t[0]] && t.length >= 3) {
    const eintrag = stand ? holePfad(stand, `${t[0]}.${t[1]}`) : null;
    return `${eintragName(t[0], eintrag)} – ${FELDER[t[2]] ?? t[2]}`;
  }
  if (t[0] === 'seo' && t[1] === 'titel') return 'Seitentitel';
  if (t[0] === 'hero' && t[1] === 'titel') return 'Überschrift der Startseite';
  if (t[0] === 'kontakt') return FELDER[t[1]] ?? t[1];
  return FELDER[pfad] ?? pfad;
}

/** Zeitraum eines neuen oder entfernten Eintrags: ohne ihn gäbe man Termine ungesehen frei. */
function zeitraumText(eintrag) {
  const von = eintrag?.von ?? eintrag?.gueltigAb;
  const bis = eintrag?.bis ?? eintrag?.gueltigBis;
  if (!von || !bis) return '';
  return von === bis ? ` (am ${datumKurz(von)})` : ` (${datumKurz(von)} bis ${datumKurz(bis)})`;
}

/** Ein deutscher Satz zur Operation. `stand` = Daten direkt vor der Operation. */
export function beschreibe(op, stand) {
  switch (op.op) {
    case 'set': {
      const alt = holePfad(stand, op.pfad);
      const t = op.pfad.split('.');
      const name = t[0] === 'oeffnungszeiten'
        ? bezeichnung(op.pfad, stand).replace('Öffnungszeiten ', '')
        : bezeichnung(op.pfad, stand);
      const f = (w) => (t[0] === 'oeffnungszeiten' && w == null ? 'geschlossen' : wertText(w));
      return `${name}: bisher ${f(alt)}, neu ${f(op.wert)}`;
    }
    case 'unset':
      return `Entfernt: ${bezeichnung(op.pfad, stand)} (bisher ${wertText(holePfad(stand, op.pfad))})`;
    case 'add':
      return `Neu: ${eintragName(op.liste, op.eintrag)}${zeitraumText(op.eintrag)}`;
    case 'remove': {
      const eintrag = op.alt ?? holePfad(stand, op.liste)?.[op.position];
      return `Entfernt: ${eintragName(op.liste, eintrag)}${zeitraumText(eintrag)}`;
    }
    default:
      return `Unbekannte Änderung (${op.op})`;
  }
}

/** Beschreibt alle Operationen; jede gegen den Stand direkt vor ihr. */
export function beschreibeAlle(ops, studio) {
  const zeilen = [];
  let stand = studio;
  for (const op of ops) {
    zeilen.push(beschreibe(op, stand));
    stand = wendeOpsAn(stand, [op]).daten;
  }
  return zeilen;
}

// ---------- Entwurf sammeln ----------

/** Urheber eines Entwurfs: wer Operationen hineingelegt hat („Editor“, „Concierge“ oder beide). */
export function mischeUrheber(alt, neu) {
  if (!alt || alt === neu) return neu;
  return 'Editor und Concierge';
}

/** Tiefer Vergleich von JSON-Werten (Reihenfolge der Schlüssel egal). */
export function gleich(a, b) {
  if (a === b) return true;
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.hasOwn(b, k) && gleich(a[k], b[k]));
}

/** Entfernt `set`-Operationen ohne Wirkung (Wert gleich dem Wert direkt davor). */
export function bereinige(live, ops) {
  const behalten = [];
  let stand = live;
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    if (op.op === 'set') {
      const t = op.pfad.split('.');
      const letzter = t.pop();
      const eltern = t.length ? holePfad(stand, t.join('.')) : stand;
      if (eltern != null && typeof eltern === 'object' && vorhanden(eltern, letzter) && gleich(eltern[letzter], op.wert)) continue;
    }
    behalten.push(op);
    try {
      stand = wendeOpsAn(stand, [op]).daten;
    } catch {
      // Ungültige Operation: Rest unverändert lassen, die Prüfung meldet den Fehler.
      return [...behalten, ...ops.slice(i + 1)];
    }
  }
  return behalten;
}

/**
 * Hängt eine Operation an den Entwurf. Ein `set` auf denselben Pfad (oder darüber) ersetzt frühere `set`/`unset`,
 * solange dazwischen keine Strukturänderung (add/remove) lag; Operationen ohne Wirkung fallen weg.
 * Wer einen eben erst hinzugefügten Eintrag wieder entfernt, hat nichts geändert.
 */
export function fuegeOpHinzu(live, ops, op) {
  const neu = [...ops];
  if (op.op === 'remove') {
    const i = neu.findLastIndex((o) => o.liste === op.liste);
    if (neu[i]?.op === 'add') {
      const stelle = neu[i].position ?? holePfad(wendeOpsAn(live, neu.slice(0, i)).daten, op.liste).length;
      if (stelle === op.position) {
        const eigene = `${op.liste}.${stelle}.`;
        return bereinige(live, neu.filter((o, j) => j !== i && !(j > i && o.pfad?.startsWith(eigene))));
      }
    }
  }
  if (op.op === 'set') {
    for (let i = neu.length - 1; i >= 0; i -= 1) {
      const frueher = neu[i];
      if (frueher.op === 'add' || frueher.op === 'remove') break;
      // Gleicher Pfad oder Kindpfad (z. B. Tag schließen, nachdem seine Zeit geändert wurde): überschrieben.
      if (frueher.pfad === op.pfad || frueher.pfad?.startsWith(`${op.pfad}.`)) neu.splice(i, 1);
    }
  }
  neu.push(op);
  return bereinige(live, neu);
}

// ---------- Plausibilität und Prüfung ----------

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const minuten = (z) => { const [h, m] = z.split(':').map(Number); return h * 60 + m; };

/** Zusammenhänge, die das Schema nicht prüft (Ende vor Beginn). */
export function zusammenhang(daten) {
  const funde = [];
  (daten.aktionen ?? []).forEach((a, i) => {
    if (ISO.test(a?.gueltigAb) && ISO.test(a?.gueltigBis) && parseDatum(a.gueltigBis) < parseDatum(a.gueltigAb)) {
      funde.push({ pfad: `aktionen.${i}`, text: '„Bis“ darf nicht vor „Ab“ liegen.' });
    }
  });
  (daten.schliesstage ?? []).forEach((p, i) => {
    if (ISO.test(p?.von) && ISO.test(p?.bis) && parseDatum(p.bis) < parseDatum(p.von)) {
      funde.push({ pfad: `schliesstage.${i}`, text: '„Bis“ darf nicht vor „Von“ liegen.' });
    }
  });
  for (const [tag, z] of Object.entries(daten.oeffnungszeiten ?? {})) {
    if (Array.isArray(z) && /^\d\d:\d\d$/.test(z[0]) && /^\d\d:\d\d$/.test(z[1]) && minuten(z[1]) <= minuten(z[0])) {
      funde.push({ pfad: `oeffnungszeiten.${tag}`, text: 'Das Ende muss nach dem Beginn liegen.' });
    }
  }
  return funde;
}

/**
 * Pflichttexte, die nicht leer sein dürfen. Nur beim Freigeben geprüft, nicht bei jeder Eingabe:
 * Beim Umschreiben ist ein Feld kurz leer.
 */
function leereTexte(daten) {
  const funde = [];
  if (!daten.seo?.titel?.trim()) funde.push('Der Seitentitel darf nicht leer sein.');
  if (!daten.hero?.titel?.trim()) funde.push('Die Überschrift der Startseite darf nicht leer sein.');
  if (!daten.kontakt?.telefon?.trim() || !daten.kontakt?.email?.trim()) funde.push('Telefon und E-Mail dürfen nicht leer sein.');
  if (daten.aktionen?.some((a) => !a.titel?.trim())) funde.push('Jede Aktion braucht einen Titel.');
  if (daten.schliesstage?.some((s) => !s.grund?.trim())) funde.push('Jede Schließzeit braucht einen Grund.');
  if (daten.nachbarorte?.some((o) => !o.name?.trim())) funde.push('Jeder Nachbarort braucht einen Namen.');
  return funde;
}

const fund = (stufe, regel, text) => ({ stufe, regel, text });
const KEINE = 'Es liegt keine Änderung vor.';
const GESPERRT = 'Dieser Bereich darf nicht geändert werden.';
const FEHLT = 'Der Eintrag wurde nicht gefunden.';

/** Strukturprüfung vor dem Anwenden. Gibt den ersten Fund oder null zurück. */
function pruefeStruktur(live, ops) {
  let stand = live;
  for (const op of ops) {
    if (op?.op === 'set' || op?.op === 'unset') {
      const t = String(op.pfad).split('.');
      if (t[0] === 'id' || t[t.length - 1] === 'id') return fund('fehler', 'Entwurf', GESPERRT);
    } else if (op?.op === 'add' || op?.op === 'remove') {
      if (!Array.isArray(holePfad(stand, op.liste))) return fund('fehler', 'Entwurf', GESPERRT);
    } else {
      return fund('fehler', 'Entwurf', GESPERRT);
    }
    try {
      stand = wendeOpsAn(stand, [op]).daten;
    } catch {
      return fund('fehler', 'Entwurf', FEHLT);
    }
  }
  return null;
}

/**
 * Prüft einen Entwurf, bevor er freigegeben wird: Struktur, Schema auf dem Ergebnis, Zusammenhänge, Checks.
 * Nur Warnungen, die durch diese Änderung neu entstehen, werden gezeigt.
 * @returns {{daten, angewendet, funde, checks, checksVorher, gesperrt}}  checks ist null, wenn vorher abgebrochen wurde
 */
export function pruefeEntwurf(live, ops, heute, schema) {
  const vorher = pruefe(live, heute);
  const checksVorher = { punkte: vorher.punkte, gesamt: vorher.gesamt };
  const abbruch = (funde, daten = live, angewendet = []) => (
    { daten, angewendet, funde, checks: null, checksVorher, gesperrt: true });

  if (!ops.length) return abbruch([fund('fehler', 'Entwurf', KEINE)]);
  const strukturFund = pruefeStruktur(live, ops);
  if (strukturFund) return abbruch([strukturFund]);

  const { daten, angewendet } = wendeOpsAn(live, ops);
  if (gleich(daten, live)) return abbruch([fund('fehler', 'Entwurf', KEINE)]);

  const schemaFehler = validiere(daten, schema);
  if (schemaFehler.length) {
    return abbruch(schemaFehler.slice(0, 5).map((t) => fund('fehler', 'Schema', t)), daten, angewendet);
  }
  const zusammen = [...leereTexte(daten), ...zusammenhang(daten).map((z) => z.text)];
  if (zusammen.length) return abbruch(zusammen.map((t) => fund('fehler', 'Daten', t)), daten, angewendet);

  const nachher = pruefe(daten, heute);
  const bekannt = new Set(vorher.ergebnisse.map((e) => `${e.id}|${e.text}`));
  const funde = [];
  for (const e of nachher.ergebnisse) {
    if (e.status === 'fehler') funde.push(fund('fehler', e.titel, e.text));
    else if (e.status === 'warnung' && !bekannt.has(`${e.id}|${e.text}`)) funde.push(fund('warnung', e.titel, e.text));
  }
  const checks = { punkte: nachher.punkte, gesamt: nachher.gesamt };
  const gesperrt = funde.some((f) => f.stufe === 'fehler');
  if (!gesperrt) {
    funde.push(fund('ok', 'Qualitäts-Check', `Qualitäts-Check: ${checks.punkte}/${checks.gesamt} (vorher ${checksVorher.punkte}/${checksVorher.gesamt}).`));
  }
  return { daten, angewendet, funde, checks, checksVorher, gesperrt };
}

// ---------- Rücknahme ----------

/**
 * Prüft, ob angewendete Operationen noch sauber zurückgenommen werden können: Die Umkehrung wird Schritt für
 * Schritt simuliert, und vor jedem Schritt muss der aktuelle Stand noch dem entsprechen, was die Operation
 * erzeugt hat. Sonst würde die Rücknahme eine spätere Änderung still überschreiben.
 * @returns {{ok: true} | {ok: false, grund: string}}
 */
export function kannUmkehren(live, angewendet) {
  let stand = live;
  for (const op of [...angewendet].reverse()) {
    let passt;
    let name;
    switch (op.op) {
      case 'set': {
        const t = op.pfad.split('.');
        const letzter = t.pop();
        const eltern = t.length ? holePfad(stand, t.join('.')) : stand;
        passt = eltern != null && typeof eltern === 'object' && vorhanden(eltern, letzter) && gleich(eltern[letzter], op.wert);
        name = bezeichnung(op.pfad, stand);
        break;
      }
      case 'unset': {
        const t = op.pfad.split('.');
        const letzter = t.pop();
        const eltern = t.length ? holePfad(stand, t.join('.')) : stand;
        passt = eltern == null || typeof eltern !== 'object' || !vorhanden(eltern, letzter);
        name = bezeichnung(op.pfad, stand);
        break;
      }
      case 'add': {
        const l = holePfad(stand, op.liste);
        passt = Array.isArray(l) && l.length > op.position && gleich(l[op.position], op.eintrag);
        name = eintragName(op.liste, op.eintrag);
        break;
      }
      case 'remove': {
        const l = holePfad(stand, op.liste);
        passt = Array.isArray(l) && op.position <= l.length;
        name = eintragName(op.liste, op.alt);
        break;
      }
      default:
        return { ok: false, grund: `Unbekannte Änderung (${op.op}).` };
    }
    const grund = `„${name}“ wurde seitdem erneut geändert. Das Rücknehmen würde diese spätere Änderung überschreiben.`;
    if (!passt) return { ok: false, grund };
    try {
      stand = wendeOpsAn(stand, umkehren([op])).daten;
    } catch {
      return { ok: false, grund };
    }
  }
  return { ok: true };
}

/** Operationen der Rücknahme oder eine Erklärung, warum sie gesperrt ist. */
export function baueRuecknahme(live, angewendet) {
  const r = kannUmkehren(live, angewendet);
  return r.ok ? { ops: umkehren(angewendet) } : { fehler: r.grund };
}
