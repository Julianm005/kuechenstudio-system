// Tests: Chat versteht Team, Marken, Einzugsorte und neue Küchen.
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
const posTeam = (name) => daten.team.findIndex((p) => p.name.includes(name));

// ---------- Team ----------

test('Neu im Team: vollständig und mit Rückfrage', () => {
  const r = ich('Neu im Team: Lisa Hoffmann, Küchenplanerin');
  assert.deepEqual(r.ops, [{ op: 'add', liste: 'team', eintrag: { name: 'Lisa Hoffmann', rolle: 'Küchenplanerin', seit: 2026 } }]);
  assert.ok(gueltig(daten, r.ops));
  const frage = ich('Neu im Team: Lisa Hoffmann');
  assert.equal(frage.ops, undefined);
  assert.match(frage.antwort, /Welche Rolle/);
  assert.equal(frage.offen('Küchenplanerin').ops[0].eintrag.rolle, 'Küchenplanerin');
});

test('Neu im Team: Name vorn, Rolle mit „als“; Rückfrage ohne geratenes Geschlecht', () => {
  const r = ich('Jonas Krüger ist neu im Team als Küchenplaner');
  assert.deepEqual(r.ops?.[0]?.eintrag, { name: 'Jonas Krüger', rolle: 'Küchenplaner', seit: 2026 });
  assert.match(ich('Jonas Krüger ist jetzt neu bei uns').antwort, /^Welche Rolle hat Jonas Krüger\?$/);
  const nurVorname = ich('Neu im Team: Mira').antwort;
  assert.match(nurVorname, /der Nachname/);
  assert.doesNotMatch(nurVorname, /\b(ihr|sein)\b/);
});

test('Neu im Team: Name schon vorhanden', () => {
  const r = ich('Neu im Team: Sandra Weber, Planerin');
  assert.equal(r.ops, undefined);
  assert.match(r.antwort, /schon im Team/);
});

test('Teammitglied geht', () => {
  const r = ich('Tobias ist nicht mehr bei uns');
  assert.deepEqual(r.ops, [{ op: 'remove', liste: 'team', position: posTeam('Tobias') }]);
  const unbekannt = ich('Max ist nicht mehr bei uns');
  assert.equal(unbekannt.ops, undefined);
  assert.deepEqual(unbekannt.chips.map((c) => c.text), daten.team.map((p) => p.name));
});

test('Rolle und Name ändern', () => {
  const rolle = ich('Tobias Richter ist jetzt Teamleiter');
  assert.deepEqual(rolle.ops, [{ op: 'set', pfad: `team.${posTeam('Tobias')}.rolle`, wert: 'Teamleiter' }]);
  const name = ich('Sandra heißt jetzt Sandra Weber-Klein');
  assert.deepEqual(name.ops, [{ op: 'set', pfad: `team.${posTeam('Sandra')}.name`, wert: 'Sandra Weber-Klein' }]);
  assert.ok(gueltig(daten, name.ops));
});

// ---------- Marken ----------

test('Marken: dazu, weg, doppelt', () => {
  const dazu = ich('Wir führen jetzt auch Gaggenau');
  assert.deepEqual(dazu.ops, [{ op: 'add', liste: 'marken', eintrag: 'Gaggenau' }]);
  assert.ok(gueltig(daten, dazu.ops));
  const weg = ich('Wir führen Bosch nicht mehr');
  assert.deepEqual(weg.ops, [{ op: 'remove', liste: 'marken', position: daten.marken.indexOf('Bosch') }]);
  const doppelt = ich('Wir führen jetzt auch Miele');
  assert.equal(doppelt.ops, undefined);
  assert.match(doppelt.antwort, /steht schon/);
  assert.match(ich('Wir führen Siemens nicht mehr').antwort, /nicht/);
});

// ---------- Orte ----------

test('Einzugsort mit Kilometern', () => {
  const r = ich('Neuer Einzugsort: Nossen, 22 km');
  assert.deepEqual(r.ops, [{ op: 'add', liste: 'nachbarorte', eintrag: { name: 'Nossen', slug: 'nossen', km: 22 } }]);
  assert.ok(gueltig(daten, r.ops));
});

test('Einzugsort ohne Kilometer fragt, vorhandener Ort wird abgelehnt', () => {
  const r = ich('Neuer Einzugsort: Lommatzsch');
  assert.equal(r.ops, undefined);
  assert.match(r.antwort, /Kilometer/);
  assert.equal(r.offen('25').ops[0].eintrag.km, 25);
  assert.equal(r.offen('weit weg'), null);
  const doppelt = ich('Neuer Einzugsort: Coswig, 9 km');
  assert.equal(doppelt.ops, undefined);
  assert.match(doppelt.antwort, /steht schon/);
});

test('Einzugsort entfernen', () => {
  const r = ich('Entferne den Ort Coswig');
  assert.deepEqual(r.ops, [{ op: 'remove', liste: 'nachbarorte', position: daten.nachbarorte.findIndex((o) => o.name === 'Coswig') }]);
});
