// Tests: Chat versteht Aktionen, häufige Fragen, Kontakt, Slogan, Team, Marken und Orte.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { interpretiere } from '../js/concierge/regeln.js';
import { pruefeEntwurf } from '../js/aenderung.js';
import { parseDatum } from '../js/zeit.js';

const lies = (pfad) => JSON.parse(fs.readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const schema = lies('../data/studio.schema.json');
const daten = lies('../data/kuechenwerk-elbtal.json');
const heute = parseDatum('2026-12-01');
const gueltig = (basis, ops) => pruefeEntwurf(basis, ops, heute, schema).gesperrt === false;
const ich = (text) => interpretiere(text, daten, heute);
const posAktion = (teil) => daten.aktionen.findIndex((a) => a.titel.includes(teil));

// ---------- Aktionen ----------

test('Neue Aktion mit Enddatum', () => {
  const r = ich('Neue Aktion: 10 % auf alle Geräte bis 31.1.');
  assert.deepEqual(r.ops, [{ op: 'add', liste: 'aktionen', eintrag: {
    titel: '10 % auf alle Geräte', text: 'Jetzt bei Küchenwerk Elbtal: 10 % auf alle Geräte.', gueltigAb: '2026-12-01', gueltigBis: '2027-01-31',
  } }]);
  assert.ok(gueltig(daten, r.ops));
});

test('Aktion mit Zeitraum wird nie zur Schließzeit', () => {
  for (const satz of ['Aktion: 10 % auf alle Geräte vom 1.3. bis 31.3.', 'Und neue Aktion: Gratis Spülmaschine vom 1.2. bis 28.2.', 'Bitte eine neue Aktion: Gratis Spülmaschine vom 1.2. bis 28.2.']) {
    const r = ich(satz);
    assert.equal(r.ops?.[0]?.liste, 'aktionen', satz);
    assert.match(r.ops[0].eintrag.gueltigAb, /^2027-0[23]-01$/, satz);
  }
  // Nicht als neue Aktion erkannt: lieber nachfragen als still eine Schließzeit eintragen
  const unklar = ich('Die Aktion Frühjahr vom 1.3. bis 31.3.');
  assert.notEqual(unklar?.ops?.[0]?.liste, 'schliesstage');
});

test('Neue Aktion ohne Datum fragt, ohne Enddatum geht nicht', () => {
  const r = ich('Neue Aktion: Küchenberatung gratis');
  assert.match(r.antwort, /Bis wann soll die Aktion laufen\?/);
  assert.equal(r.offen('4 Wochen').ops[0].eintrag.gueltigBis, '2026-12-29');
  assert.equal(r.offen('3 Monate').ops[0].eintrag.gueltigBis, '2027-03-01');
  const ohne = r.offen('ohne Enddatum');
  assert.equal(ohne.ops, undefined);
  assert.match(ohne.antwort, /Enddatum/);
  assert.equal(typeof ohne.offen, 'function');
  assert.equal(ohne.offen('Ende des Monats').ops[0].eintrag.gueltigBis, '2026-12-31');
});

test('Aktion verlängern', () => {
  const r = ich('Winter-Aktion verlängern bis 31.12.');
  assert.deepEqual(r.ops, [{ op: 'set', pfad: `aktionen.${posAktion('Winter')}.gueltigBis`, wert: '2026-12-31' }]);
  assert.ok(gueltig(daten, r.ops));
});

test('Aktion beenden: laufende bekommt gestern als Ende', () => {
  const r = ich('Die Aktion Winter ist vorbei');
  assert.deepEqual(r.ops, [{ op: 'set', pfad: `aktionen.${posAktion('Winter')}.gueltigBis`, wert: '2026-11-30' }]);
  assert.equal(r.ohneWarnung, true);
  assert.ok(gueltig(daten, r.ops));
});

test('Aktion löschen mit Auswahl', () => {
  const r = ich('Lösch die Aktion');
  assert.equal(r.ops, undefined);
  assert.deepEqual(r.chips.map((c) => c.text), daten.aktionen.map((a) => a.titel));
  assert.deepEqual(r.offen(daten.aktionen[0].titel).ops, [{ op: 'remove', liste: 'aktionen', position: 0 }]);
});

test('Aktion gibt es schon: Verlängern und Beenden', () => {
  const r = ich('Neue Aktion: Ausstellungsküchen-Abverkauf');
  assert.deepEqual(r.chips.map((c) => c.text), ['Verlängern', 'Beenden']);
  // noch nicht gestartet: Beenden entfernt sie
  assert.deepEqual(r.offen('Beenden').ops, [{ op: 'remove', liste: 'aktionen', position: posAktion('Abverkauf') }]);
});

test('HTML und Sonderzeichen bleiben im Titel Text', () => {
  const r = ich('Neue Aktion: <b>x</b> & Co bis 31.1.');
  assert.equal(r.ops[0].eintrag.titel, '<b>x</b> & Co');
});

// ---------- FAQ ----------

test('FAQ hinzufügen, doppelt, entfernen', () => {
  const r = ich('Füg hinzu: Liefern Sie auch nach Dresden? Ja, kostenlos.');
  assert.deepEqual(r.ops, [{ op: 'add', liste: 'faq', eintrag: { frage: 'Liefern Sie auch nach Dresden?', antwort: 'Ja, kostenlos.' } }]);
  assert.ok(gueltig(daten, r.ops));
  const doppelt = ich(`Füg hinzu: ${daten.faq[0].frage} Ja.`);
  assert.equal(doppelt.ops, undefined);
  assert.match(doppelt.antwort, /steht schon/);
  const wort = daten.faq[1].frage.split(/[^A-Za-zÄÖÜäöüß]+/).find((w) => w.length >= 6);
  const weg = ich(`Lösch die Frage ${wort}`);
  assert.ok(weg.ops?.[0]?.op === 'remove' || weg.chips, 'entfernt oder fragt nach');
});

// ---------- Kontakt und Slogan ----------

test('Telefon, E-Mail, Adresse', () => {
  assert.deepEqual(ich('Die Telefonnummer ist 03521 555 77').ops, [{ op: 'set', pfad: 'kontakt.telefon', wert: '03521 555 77' }]);
  assert.match(ich(`Die Telefonnummer ist ${daten.kontakt.telefon}`).antwort, /steht bereits/);
  assert.deepEqual(ich('E-Mail ist neu@kuechenwerk.example').ops, [{ op: 'set', pfad: 'kontakt.email', wert: 'neu@kuechenwerk.example' }]);
  const adr = ich('Neue Adresse: Musterstraße 5, 01662 Meißen');
  assert.ok(adr.ops.every((o) => o.op === 'set' && o.pfad.startsWith('kontakt.')));
  assert.ok(gueltig(daten, adr.ops));
});

test('Slogan', () => {
  const r = ich('Unser neuer Slogan: Küchen mit Herz');
  assert.deepEqual(r.ops, [{ op: 'set', pfad: 'slogan', wert: 'Küchen mit Herz' }]);
  assert.ok(gueltig(daten, r.ops));
});
