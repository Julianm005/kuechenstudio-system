// Regressionstests aus dem Review von Phase 5.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { interpretiere } from '../js/concierge/regeln.js';
import { neuesGespraech, verarbeite } from '../js/concierge/gespraech.js';
import { wendeOpsAn } from '../js/aenderung.js';
import { parseDatum } from '../js/zeit.js';

const lies = (pfad) => JSON.parse(fs.readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const schema = lies('../data/studio.schema.json');
const live = lies('../data/kuechenwerk-elbtal.json');
const heute = parseDatum('2026-12-01');
const ich = (text, daten = live) => interpretiere(text, daten, heute);
const kontext = (ops = []) => ({ live, ops, undoVon: null, heute, schema });

test('Aktion mit Beginn, aber ohne Ende fragt nach dem Ende (kein Absturz)', () => {
  const r = ich('Neue Aktion: Sale ab 1.2.');
  assert.match(r.antwort, /Bis wann/);
  assert.deepEqual(
    [r.offen('bis 28.2.').ops[0].eintrag.gueltigAb, r.offen('bis 28.2.').ops[0].eintrag.gueltigBis],
    ['2027-02-01', '2027-02-28'],
  );
});

test('Beginn einer Aktion: „ab morgen“, „vom … bis …“, „ab Januar“', () => {
  const morgen = ich('Neue Aktion: Sale ab morgen bis 31.1.').ops[0].eintrag;
  assert.deepEqual([morgen.titel, morgen.gueltigAb, morgen.gueltigBis], ['Sale', '2026-12-02', '2027-01-31']);
  const vom = ich('Neue Aktion: Sale vom 1.2. bis 28.2.').ops[0].eintrag;
  assert.deepEqual([vom.titel, vom.gueltigAb, vom.gueltigBis], ['Sale', '2027-02-01', '2027-02-28']);
  const monat = ich('Neue Aktion: Winterrabatt ab Januar');
  assert.match(monat.antwort, /Bis wann/);
  assert.equal(monat.offen('bis 31.1.').ops[0].eintrag.gueltigAb, '2027-01-01');
  assert.equal(monat.offen('bis 31.1.').ops[0].eintrag.titel, 'Winterrabatt');
});

test('Antwort auf „Anderer Zeitraum“ ändert die vorhandene Schließzeit statt eine neue anzulegen', () => {
  const frage = verarbeite(neuesGespraech(), 'Vom 24.12. bis 1.1. Betriebsferien', kontext());
  const antwort = verarbeite(frage.g, 'Anderer Zeitraum', kontext());
  const zeitraum = verarbeite(antwort.g, 'Vom 27.12. bis 5.1.', kontext());
  const i = live.schliesstage.findIndex((s) => s.von === '2026-12-24');
  assert.deepEqual(zeitraum.entwurf, [
    { op: 'set', pfad: `schliesstage.${i}.von`, wert: '2026-12-27' },
    { op: 'set', pfad: `schliesstage.${i}.bis`, wert: '2027-01-05' },
  ]);
});

test('Korrektur trifft die Operationen des letzten Wunsches, auch wenn frühere Sets ersetzt wurden', () => {
  let g = neuesGespraech();
  let ops = [];
  for (const text of ['Samstags bis 13 Uhr', 'Sonntags von 10 bis 12 Uhr', 'Samstags und Freitags bis 16 Uhr', 'mach 15 Uhr']) {
    const r = verarbeite(g, text, kontext(ops));
    assert.notEqual(r.entwurf, null, text);
    g = r.g;
    ops = r.entwurf;
  }
  const stand = wendeOpsAn(live, ops).daten.oeffnungszeiten;
  assert.deepEqual(stand.sa, ['10:00', '15:00']);
  assert.deepEqual(stand.fr, ['10:00', '15:00']);
  assert.deepEqual(stand.so, ['10:00', '12:00']);
});

test('Korrektur nach einem ersetzten Set („bis 13“, „bis 16“, „mach 15 Uhr“)', () => {
  let g = neuesGespraech();
  let ops = [];
  for (const text of ['Samstags bis 13 Uhr', 'Samstags bis 16 Uhr', 'mach 15 Uhr']) {
    const r = verarbeite(g, text, kontext(ops));
    assert.notEqual(r.entwurf, null, text);
    g = r.g;
    ops = r.entwurf;
  }
  assert.deepEqual(wendeOpsAn(live, ops).daten.oeffnungszeiten.sa, ['10:00', '15:00']);
});

test('Vorschlag der KI verfällt, wenn sich der Stand seit der Anfrage geändert hat', () => {
  const vorgabe = { ops: [{ op: 'remove', liste: 'aktionen', position: 1 }], antwort: 'x', basis: live };
  const geaendert = [{ op: 'remove', liste: 'aktionen', position: 0 }];
  const r = verarbeite(neuesGespraech(), 'Lösch die Winter-Aktion', kontext(geaendert), vorgabe);
  assert.equal(r.entwurf, null);
  assert.match(r.antwort, /inzwischen geändert/);
  const ok = verarbeite(neuesGespraech(), 'Lösch die Winter-Aktion', kontext(), vorgabe);
  assert.equal(ok.entwurf.length, 1);
});

test('Sonderzeichen in Namen lassen die Teamsuche nicht abstürzen', () => {
  const daten = structuredClone(live);
  daten.team.push({ name: 'Max M(ueller', rolle: 'Planer', seit: 2026 }, { name: 'Özil Kunze', rolle: 'Monteur', seit: 2026 });
  const r = ich('Kunze geht', daten);
  assert.ok(r.chips || r.ops);
  assert.deepEqual(ich('Özil ist nicht mehr bei uns', daten).ops, [{ op: 'remove', liste: 'team', position: daten.team.length - 1 }]);
  assert.deepEqual(ich('Max ist nicht mehr bei uns', daten).ops, [{ op: 'remove', liste: 'team', position: daten.team.length - 2 }]);
});
