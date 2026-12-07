// Tests: Chat versteht Öffnungszeiten und Schließzeiten und erzeugt nur Operationen im Änderungsmodell.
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

test('Wochentag bis Uhrzeit', () => {
  assert.ok(daten.oeffnungszeiten.mo);
  const r = interpretiere('Montags nur noch bis 17 Uhr', daten, heute);
  assert.deepEqual(r.ops, [{ op: 'set', pfad: 'oeffnungszeiten.mo', wert: [daten.oeffnungszeiten.mo[0], '17:00'] }]);
  assert.ok(gueltig(daten, r.ops));
  assert.match(r.antwort, /Passt das so\?$/);
});

test('„Am Samstag … ab sofort“ ändert jeden Samstag, „am Samstag“ allein nicht', () => {
  const r = interpretiere('Am Samstag haben wir ab sofort bis 14 Uhr offen', daten, heute);
  assert.deepEqual(r.ops, [{ op: 'set', pfad: 'oeffnungszeiten.sa', wert: [daten.oeffnungszeiten.sa[0], '14:00'] }]);
  const zu = interpretiere('Künftig am Montag geschlossen', daten, heute);
  assert.deepEqual(zu.ops, [{ op: 'set', pfad: 'oeffnungszeiten.mo', wert: null }]);
  // Ohne „ab sofort“ o. Ä. bleibt „am Samstag“ ein einzelner Tag
  assert.notEqual(interpretiere('Am Samstag geschlossen', daten, heute)?.ops?.[0]?.pfad, 'oeffnungszeiten.sa');
});

test('Mehrere Tage, gleiche Zeit', () => {
  const r = interpretiere('Montag bis Mittwoch von 9 bis 18 Uhr', daten, heute);
  assert.deepEqual(r.ops.map((o) => [o.pfad, o.wert]), [
    ['oeffnungszeiten.mo', ['09:00', '18:00']],
    ['oeffnungszeiten.di', ['09:00', '18:00']],
    ['oeffnungszeiten.mi', ['09:00', '18:00']],
  ]);
  assert.match(r.antwort, /Montags, Dienstags und Mittwochs/);
});

test('Tag schließen', () => {
  const r = interpretiere('Samstags geschlossen', daten, heute);
  assert.deepEqual(r.ops, [{ op: 'set', pfad: 'oeffnungszeiten.sa', wert: null }]);
});

test('Geschlossener Tag ohne Zeiten fragt nach', () => {
  const r = interpretiere('Sonntags bis 14 Uhr', daten, heute);
  assert.equal(r.ops, undefined);
  assert.match(r.antwort, /Von wann bis wann/);
  assert.deepEqual(r.offen('von 10 bis 14 Uhr').ops, [{ op: 'set', pfad: 'oeffnungszeiten.so', wert: ['10:00', '14:00'] }]);
});

test('Neue Schließzeit', () => {
  const r = interpretiere('Am 20.1. Inventur', daten, heute);
  assert.deepEqual(r.ops, [{ op: 'add', liste: 'schliesstage', eintrag: { von: '2027-01-20', bis: '2027-01-20', grund: 'Inventur' } }]);
  assert.ok(gueltig(daten, r.ops));
});

test('Schließzeit gibt es schon: Entfernen und anderer Zeitraum', () => {
  const r = interpretiere('Vom 24.12. bis 1.1. Betriebsferien', daten, heute);
  assert.equal(r.ops, undefined);
  assert.deepEqual(r.chips.map((c) => c.text), ['Entfernen', 'Anderer Zeitraum']);
  const i = daten.schliesstage.findIndex((s) => s.von === '2026-12-24');
  assert.deepEqual(r.offen('Entfernen').ops, [{ op: 'remove', liste: 'schliesstage', position: i }]);
  const neu = r.offen('Vom 27.12. bis 5.1.');
  assert.deepEqual(neu.ops, [
    { op: 'set', pfad: `schliesstage.${i}.von`, wert: '2026-12-27' },
    { op: 'set', pfad: `schliesstage.${i}.bis`, wert: '2027-01-05' },
  ]);
});

test('Ungültiges wird nicht übernommen', () => {
  assert.match(interpretiere('Am 30.2. geschlossen', daten, heute).antwort, /Kalender nicht/);
  assert.match(interpretiere('Samstags bis 25 Uhr', daten, heute).antwort, /Uhrzeit gibt es leider nicht/);
  const r = interpretiere('Vom 5.1. bis 2.1. Ferien', daten, heute);
  assert.equal(r.ops, undefined);
  assert.match(r.antwort, /Ende liegt vor dem Beginn/);
});

test('Öffnungszeit ohne Angabe fragt nach, Fremdes wird nicht verstanden', () => {
  const r = interpretiere('Ich will die Öffnungszeiten ändern', daten, heute);
  assert.equal(r.ops, undefined);
  assert.match(r.antwort, /Für welchen Wochentag/);
  assert.equal(interpretiere('Mach die Seite rot', daten, heute), null);
  assert.equal(interpretiere('', daten, heute), null);
});

test('Datum zählt: „nächsten Freitag geschlossen“ rechnet mit dem simulierten Datum', () => {
  assert.equal(interpretiere('Am nächsten Freitag geschlossen', daten, heute).ops[0].eintrag.von, '2026-12-04');
  assert.equal(interpretiere('Am nächsten Freitag geschlossen', daten, parseDatum('2026-12-28')).ops[0].eintrag.von, '2027-01-01');
});
