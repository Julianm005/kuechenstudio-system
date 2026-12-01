// Tests für die Eingabe-Umwandlung des Editors: erzeugt Operationen, mutiert nichts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { leseEingabe, opsFuerTag, opsFuerListe } from '../js/editor.js';
import { parseDatum } from '../js/zeit.js';

const studio = () => JSON.parse(fs.readFileSync(new URL('../data/kuechenwerk-elbtal.json', import.meta.url), 'utf8'));
const datum = parseDatum('2026-12-01');

test('leseEingabe: ungültige Uhrzeit', () => {
  const r = leseEingabe(studio(), 'oeffnungszeiten.sa.1', '');
  assert.equal(r.ok, false);
  assert.deepEqual(r.ops, []);
});

test('leseEingabe: km wird Zahl', () => {
  const r = leseEingabe(studio(), 'nachbarorte.0.km', '12');
  assert.equal(r.ok, true);
  assert.equal(r.ops[0].wert, 12);
});

test('leseEingabe: negative km', () => {
  assert.equal(leseEingabe(studio(), 'nachbarorte.0.km', '-3').ok, false);
});

test('leseEingabe: Ortsname ergibt name- und slug-Operation', () => {
  const r = leseEingabe(studio(), 'nachbarorte.2.name', 'Großenhain');
  assert.deepEqual(r.ops.map((o) => [o.pfad, o.wert]), [
    ['nachbarorte.2.name', 'Großenhain'], ['nachbarorte.2.slug', 'grossenhain'],
  ]);
  const anders = leseEingabe(studio(), 'nachbarorte.2.name', 'Radebeul');
  assert.equal(anders.ops[1].wert, 'radebeul-2');
});

test('leseEingabe: Aktion Ende vor Beginn', () => {
  const r = leseEingabe(studio(), 'aktionen.0.gueltigBis', '2026-01-01');
  assert.equal(r.ok, false);
  assert.equal(r.meldung, '„Bis“ darf nicht vor „Ab“ liegen.');
});

test('leseEingabe: unvollständiges Datum und Öffnungszeit vor Beginn', () => {
  assert.equal(leseEingabe(studio(), 'aktionen.0.gueltigBis', '2026-01').ok, false);
  const r = leseEingabe(studio(), 'oeffnungszeiten.sa.1', '09:00');
  assert.equal(r.meldung, 'Das Ende muss nach dem Beginn liegen.');
});

test('leseEingabe: mutiert das Studio nicht', () => {
  const s = studio();
  leseEingabe(s, 'seo.titel', 'Anders');
  leseEingabe(s, 'nachbarorte.0.name', 'Neu');
  assert.deepEqual(s, studio());
});

test('leseEingabe: normales Textfeld ergibt ein set', () => {
  const r = leseEingabe(studio(), 'seo.titel', 'Meißen Küchen');
  assert.deepEqual(r, { ok: true, meldung: '', ops: [{ op: 'set', pfad: 'seo.titel', wert: 'Meißen Küchen' }] });
});

test('opsFuerTag: geschlossen ist null, geöffnet hat Standardzeiten', () => {
  assert.equal(opsFuerTag(studio(), 'mo', false)[0].wert, null);
  assert.deepEqual(opsFuerTag(studio(), 'so', true)[0].wert, ['10:00', '18:00']);
});

test('opsFuerListe: Aktion neu und weg', () => {
  const s = studio();
  const neu = opsFuerListe(s, 'aktion-neu', datum);
  assert.equal(neu.ops[0].op, 'add');
  assert.equal(neu.ops[0].position, s.aktionen.length);
  assert.equal(neu.fokus, `aktionen.${s.aktionen.length}.titel`);
  const weg = opsFuerListe(s, 'aktion-weg:1', datum);
  assert.deepEqual([weg.ops[0].op, weg.ops[0].position], ['remove', 1]);
  assert.equal(weg.fokus, 'aktion-neu');
});

test('opsFuerListe: Schließzeitraum und Ort', () => {
  const s = studio();
  assert.equal(opsFuerListe(s, 'pause-neu', datum).ops[0].eintrag.von, '2026-12-11');
  const ort = opsFuerListe(s, 'ort-neu', datum);
  assert.equal(ort.ops[0].eintrag.name, 'Neuer Ort');
  assert.equal(ort.fokus, `nachbarorte.${s.nachbarorte.length}.name`);
  assert.deepEqual(opsFuerListe(s, 'ort-weg:0', datum).ops[0].liste, 'nachbarorte');
  assert.deepEqual(opsFuerListe(s, 'gibtsnicht', datum), { ops: [], fokus: '' });
});
