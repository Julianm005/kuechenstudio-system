// Tests für das Änderungsmodell: Operationen anwenden, umkehren, beschreiben.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  wendeOpsAn, umkehren, beschreibe, beschreibeAlle, abschnitteVon,
  fuegeOpHinzu, pruefeEntwurf, kannUmkehren, baueRuecknahme,
} from '../js/aenderung.js';
import { pruefe } from '../js/check.js';
import { parseDatum } from '../js/zeit.js';

const laden = (id) => JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'));
const live = () => laden('kuechenwerk-elbtal');
const schema = JSON.parse(fs.readFileSync(new URL('../data/studio.schema.json', import.meta.url), 'utf8'));
const heute = parseDatum('2026-12-01');
const AKTION = { titel: 'Neu', text: 'T', gueltigAb: '2026-12-01', gueltigBis: '2026-12-10' };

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

// ---------- Entwurf sammeln ----------

test('fuegeOpHinzu: gleicher Pfad ersetzt', () => {
  const l = live();
  let ops = fuegeOpHinzu(l, [], { op: 'set', pfad: 'seo.titel', wert: 'Meißen A' });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'seo.titel', wert: 'Meißen B' });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].wert, 'Meißen B');
});

test('fuegeOpHinzu: Rücksetzen auf den Originalwert ergibt leeren Entwurf', () => {
  const l = live();
  let ops = fuegeOpHinzu(l, [], { op: 'set', pfad: 'seo.titel', wert: 'Anders' });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'seo.titel', wert: l.seo.titel });
  assert.deepEqual(ops, []);
});

test('fuegeOpHinzu: Sets über eine Strukturänderung hinweg werden nicht verschmolzen', () => {
  const l = live();
  let ops = fuegeOpHinzu(l, [], { op: 'set', pfad: 'aktionen.0.titel', wert: 'A' });
  ops = fuegeOpHinzu(l, ops, { op: 'remove', liste: 'aktionen', position: 0 });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'aktionen.0.titel', wert: 'B' });
  assert.equal(ops.length, 3);
});

test('pruefeEntwurf: leer und netto leer sperren', () => {
  const l = live();
  const leer = pruefeEntwurf(l, [], heute, schema);
  assert.equal(leer.gesperrt, true);
  assert.equal(leer.funde[0].text, 'Es liegt keine Änderung vor.');
  const netto = pruefeEntwurf(l, [
    { op: 'add', liste: 'aktionen', eintrag: AKTION, position: l.aktionen.length },
    { op: 'remove', liste: 'aktionen', position: l.aktionen.length },
  ], heute, schema);
  assert.equal(netto.gesperrt, true);
  assert.equal(netto.funde[0].text, 'Es liegt keine Änderung vor.');
});

test('pruefeEntwurf: gesperrter Pfad id und unbekannte Teile', () => {
  const l = live();
  assert.equal(pruefeEntwurf(l, [{ op: 'set', pfad: 'id', wert: 'x' }], heute, schema).gesperrt, true);
  assert.equal(pruefeEntwurf(l, [{ op: 'set', pfad: 'kuechen.0.id', wert: 'x' }], heute, schema).gesperrt, true);
  assert.equal(pruefeEntwurf(l, [{ op: 'set', pfad: 'aktionen.9.titel', wert: 'x' }], heute, schema).funde[0].text, 'Der Eintrag wurde nicht gefunden.');
  assert.equal(pruefeEntwurf(l, [{ op: 'remove', liste: 'aktionen', position: 9 }], heute, schema).funde[0].text, 'Der Eintrag wurde nicht gefunden.');
  assert.equal(pruefeEntwurf(l, [{ op: 'add', liste: 'seo', eintrag: {} }], heute, schema).funde[0].text, 'Dieser Bereich darf nicht geändert werden.');
  assert.equal(pruefeEntwurf(l, [{ op: 'kaputt' }], heute, schema).funde[0].text, 'Dieser Bereich darf nicht geändert werden.');
});

test('pruefeEntwurf: Schema auf dem Ergebnis', () => {
  const r = pruefeEntwurf(live(), [{ op: 'set', pfad: 'kontakt.telefon', wert: 5 }], heute, schema);
  assert.ok(r.funde.some((f) => f.regel === 'Schema' && f.stufe === 'fehler'));
  assert.equal(r.gesperrt, true);
});

// Entfernen geht ebenfalls durch Schema und Check.
test('pruefeEntwurf: Entfernen wird geprüft', () => {
  const l = live();
  const ops = l.kuechen.map(() => ({ op: 'remove', liste: 'kuechen', position: 0 }));
  assert.equal(pruefeEntwurf(l, ops, heute, schema).gesperrt, true);
  const orte = l.nachbarorte.map(() => ({ op: 'remove', liste: 'nachbarorte', position: 0 }));
  assert.equal(pruefeEntwurf(l, orte, heute, schema).gesperrt, true);
});

test('pruefeEntwurf: Aktionsende vor Beginn', () => {
  const r = pruefeEntwurf(live(), [{ op: 'set', pfad: 'aktionen.0.gueltigBis', wert: '2026-01-01' }], heute, schema);
  assert.ok(r.funde.some((f) => f.regel === 'Daten'));
  assert.equal(r.gesperrt, true);
});

test('pruefeEntwurf: Warnung sperrt nicht', () => {
  const l = live();
  assert.equal(pruefe(l, heute).ergebnisse.find((e) => e.id === 'titel').status, 'ok');
  const r = pruefeEntwurf(l, [{ op: 'set', pfad: 'seo.titel', wert: 'Küchen' }], heute, schema);
  assert.ok(r.funde.some((f) => f.stufe === 'warnung'));
  assert.equal(r.gesperrt, false);
  assert.ok(r.checks.punkte < r.checksVorher.punkte);
});

test('pruefeEntwurf: gültige Änderung ist frei und meldet Check-Stand', () => {
  const r = pruefeEntwurf(live(), [{ op: 'set', pfad: 'oeffnungszeiten.sa', wert: ['09:00', '13:00'] }], heute, schema);
  assert.equal(r.gesperrt, false);
  assert.equal(typeof r.checks.punkte, 'number');
  assert.equal(r.checks.gesamt, r.checksVorher.gesamt);
  // Der Check-Stand steht nur in checks/checksVorher (Panel-Kopfzeile), nicht noch einmal als Fund
  assert.deepEqual(r.funde, []);
});

test('pruefeEntwurf: Datum zählt', () => {
  const ops = [{ op: 'set', pfad: 'aktionen.1.titel', wert: 'Winter-Aktion 2026' }];
  const a = pruefeEntwurf(live(), ops, parseDatum('2026-12-01'), schema);
  const b = pruefeEntwurf(live(), ops, parseDatum('2027-01-05'), schema);
  assert.notEqual(a.checks.punkte, b.checks.punkte);
});

// ---------- Rücknahme ----------

const freigabe = (l, ops) => wendeOpsAn(l, ops);

test('kannUmkehren: direkt nach der Freigabe ok', () => {
  const f = freigabe(live(), [{ op: 'set', pfad: 'seo.titel', wert: 'Meißen A' }, { op: 'remove', liste: 'aktionen', position: 0 }]);
  assert.deepEqual(kannUmkehren(f.daten, f.angewendet), { ok: true });
});

test('kannUmkehren: nach späterer Änderung am selben Pfad gesperrt', () => {
  const f = freigabe(live(), [{ op: 'set', pfad: 'seo.titel', wert: 'Meißen A' }]);
  const spaeter = wendeOpsAn(f.daten, [{ op: 'set', pfad: 'seo.titel', wert: 'Meißen B' }]).daten;
  const r = kannUmkehren(spaeter, f.angewendet);
  assert.equal(r.ok, false);
  assert.match(r.grund, /erneut geändert/);
});

test('kannUmkehren: nach späterem Ändern eines hinzugefügten Eintrags gesperrt', () => {
  const l = live();
  const f = freigabe(l, [{ op: 'add', liste: 'aktionen', eintrag: AKTION, position: l.aktionen.length }]);
  const spaeter = wendeOpsAn(f.daten, [{ op: 'set', pfad: `aktionen.${l.aktionen.length}.titel`, wert: 'Anders' }]).daten;
  assert.equal(kannUmkehren(spaeter, f.angewendet).ok, false);
});

test('kannUmkehren: spätere Änderung an anderem Pfad stört nicht', () => {
  const f = freigabe(live(), [{ op: 'set', pfad: 'seo.titel', wert: 'Meißen A' }]);
  const spaeter = wendeOpsAn(f.daten, [{ op: 'set', pfad: 'kontakt.telefon', wert: '0123 999' }]).daten;
  assert.equal(kannUmkehren(spaeter, f.angewendet).ok, true);
});

test('baueRuecknahme gibt bei Konflikt {fehler} zurück, sonst Operationen', () => {
  const l = live();
  const f = freigabe(l, [{ op: 'set', pfad: 'seo.titel', wert: 'Meißen A' }]);
  const ok = baueRuecknahme(f.daten, f.angewendet);
  assert.deepEqual(wendeOpsAn(f.daten, ok.ops).daten, l);
  const spaeter = wendeOpsAn(f.daten, [{ op: 'set', pfad: 'seo.titel', wert: 'Meißen B' }]).daten;
  assert.match(baueRuecknahme(spaeter, f.angewendet).fehler, /erneut geändert/);
});

test('pruefeEntwurf: leerer Seitentitel oder leere Überschrift sperrt mit Grund', () => {
  const titel = pruefeEntwurf(live(), [{ op: 'set', pfad: 'seo.titel', wert: '  ' }], heute, schema);
  assert.equal(titel.gesperrt, true);
  assert.equal(titel.funde[0].text, 'Der Seitentitel darf nicht leer sein.');
  const hero = pruefeEntwurf(live(), [{ op: 'set', pfad: 'hero.titel', wert: '' }], heute, schema);
  assert.equal(hero.gesperrt, true);
  assert.equal(hero.funde[0].text, 'Die Überschrift der Startseite darf nicht leer sein.');
});

test('beschreibe: Öffnungszeit nennt Beginn oder Ende', () => {
  const l = live();
  assert.match(beschreibe({ op: 'set', pfad: 'oeffnungszeiten.sa.1', wert: '15:30' }, l), /Samstag \(bis\)/);
  assert.match(beschreibe({ op: 'set', pfad: 'oeffnungszeiten.sa.0', wert: '09:00' }, l), /Samstag \(von\)/);
});

test('fuegeOpHinzu: set auf Elternpfad ersetzt frühere Sets auf Kindpfaden (Tag öffnen, ändern, schließen)', () => {
  const l = live(); // so ist null
  let ops = fuegeOpHinzu(l, [], { op: 'set', pfad: 'oeffnungszeiten.so', wert: ['10:00', '18:00'] });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'oeffnungszeiten.so.0', wert: '09:00' });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'oeffnungszeiten.so', wert: null });
  assert.deepEqual(ops, []);
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'oeffnungszeiten.so', wert: ['10:00', '18:00'] });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'oeffnungszeiten.so.0', wert: '09:00' });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'oeffnungszeiten.so', wert: null });
  ops = fuegeOpHinzu(l, ops, { op: 'set', pfad: 'oeffnungszeiten.so', wert: ['11:00', '15:00'] });
  assert.equal(pruefeEntwurf(l, ops, heute, schema).gesperrt, false);
});
