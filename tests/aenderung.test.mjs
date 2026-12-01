// Tests für das Änderungsmodell: Operationen anwenden, umkehren, beschreiben.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { wendeOpsAn, umkehren, beschreibe, beschreibeAlle, abschnitteVon } from '../js/aenderung.js';

const laden = (id) => JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'));
const live = () => laden('kuechenwerk-elbtal');

test('set: ändert nur die Kopie und merkt den alten Wert', () => {
  const l = live();
  const { daten, angewendet } = wendeOpsAn(l, [{ op: 'set', pfad: 'oeffnungszeiten.sa', wert: ['09:00', '13:00'] }]);
  assert.deepEqual(daten.oeffnungszeiten.sa, ['09:00', '13:00']);
  assert.deepEqual(l.oeffnungszeiten.sa, ['10:00', '14:00']);
  assert.deepEqual(angewendet[0].alt, ['10:00', '14:00']);
});

test('add und remove: Position und alter Eintrag werden festgehalten', () => {
  const l = live();
  const eintrag = { titel: 'Neu', text: 'T', gueltigAb: '2026-12-01', gueltigBis: '2026-12-10' };
  const a = wendeOpsAn(l, [{ op: 'add', liste: 'aktionen', eintrag, position: 0 }]);
  assert.deepEqual(a.daten.aktionen[0], eintrag);
  assert.equal(a.angewendet[0].position, 0);
  const r = wendeOpsAn(l, [{ op: 'remove', liste: 'aktionen', position: 1 }]);
  assert.deepEqual(r.angewendet[0].alt, l.aktionen[1]);
  assert.equal(r.daten.aktionen.length, l.aktionen.length - 1);
});

test('umkehren stellt den Ausgangsstand her', () => {
  const l = live();
  const ops = [
    { op: 'set', pfad: 'seo.titel', wert: 'Anders' },
    { op: 'add', liste: 'schliesstage', eintrag: { von: '2027-02-01', bis: '2027-02-03', grund: 'X' } },
    { op: 'remove', liste: 'aktionen', position: 0 },
    { op: 'set', pfad: 'nachbarorte.0.text', wert: 'Neuer Text' },
  ];
  const { daten, angewendet } = wendeOpsAn(l, ops);
  assert.notDeepEqual(daten, l);
  assert.deepEqual(wendeOpsAn(daten, umkehren(angewendet)).daten, l);
});

test('umkehren: set auf fehlendes Feld wird zu unset (altFehlt)', () => {
  const l = live();
  delete l.nachbarorte[0].text;
  const { daten, angewendet } = wendeOpsAn(l, [{ op: 'set', pfad: 'nachbarorte.0.text', wert: 'Neu' }]);
  assert.equal(angewendet[0].altFehlt, true);
  assert.deepEqual(wendeOpsAn(daten, umkehren(angewendet)).daten, l);
});

test('Hinzufügen, Bearbeiten, Entfernen desselben Eintrags (Indexverschiebung)', () => {
  const l = live();
  const eintrag = { titel: 'Neu', text: 'T', gueltigAb: '2026-12-01', gueltigBis: '2026-12-10' };
  const n = l.aktionen.length;
  const { daten } = wendeOpsAn(l, [
    { op: 'add', liste: 'aktionen', eintrag, position: n },
    { op: 'set', pfad: `aktionen.${n}.titel`, wert: 'Geändert' },
    { op: 'remove', liste: 'aktionen', position: n },
  ]);
  assert.deepEqual(daten, l);
});

test('set auf nicht vorhandenen Elternpfad wirft', () => {
  assert.throws(() => wendeOpsAn(live(), [{ op: 'set', pfad: 'aktionen.9.titel', wert: 'x' }]), /Pfad nicht vorhanden/);
});

test('beschreibe: Kundensprache', () => {
  const l = live();
  const ops = [
    { op: 'set', pfad: 'oeffnungszeiten.sa', wert: ['09:00', '13:00'] },
    { op: 'add', liste: 'aktionen', eintrag: { titel: 'Neue Aktion', text: 'T', gueltigAb: '2026-12-01', gueltigBis: '2026-12-10' } },
    { op: 'remove', liste: 'aktionen', position: 0 },
  ];
  const [a, b, c] = beschreibeAlle(ops, l);
  assert.match(a, /Samstag/);
  assert.match(a, /bisher/);
  assert.match(a, /neu/);
  assert.match(b, /^Neu:/);
  assert.match(c, /^Entfernt:/);
  assert.equal(typeof beschreibe(ops[0], l), 'string');
});

test('abschnitteVon: kontakt und aktionen', () => {
  const ops = [
    { op: 'set', pfad: 'kontakt.telefon', wert: '1' },
    { op: 'set', pfad: 'aktionen.0.titel', wert: 'x' },
    { op: 'set', pfad: 'kontakt.email', wert: 'a@b.example' },
  ];
  assert.deepEqual(abschnitteVon(ops), ['besuch', 'aktionen']);
});
