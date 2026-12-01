// Tests: „Neue Küche“ per Text (ohne Foto, Fotos kommen erst mit Phase 7).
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
const ich = (text) => interpretiere(text, daten, heute);

test('Neue Küche mit Stichwörtern und Marke', () => {
  const r = ich('Neue Küche in Anthrazit, grifflos: Matte Fronten, Marke Nobilia');
  const e = r.ops[0].eintrag;
  assert.equal(r.ops[0].op, 'add');
  assert.equal(r.ops[0].liste, 'kuechen');
  assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.equal(e.stil, 'grifflos');
  assert.equal(e.front, '#4a4d52');
  assert.equal(e.marke, 'Nobilia');
  assert.match(e.alt, /^Illustration/);
  assert.equal(pruefeEntwurf(daten, r.ops, heute, schema).gesperrt, false);
});

test('Neue Küche ohne Marke fragt mit den Marken des Studios', () => {
  const r = ich('Neue Küche in Salbei, Landhaus');
  assert.equal(r.ops, undefined);
  assert.deepEqual(r.chips.map((c) => c.text), daten.marken);
  const fertig = r.offen('Miele');
  assert.equal(fertig.ops[0].eintrag.marke, 'Miele');
  assert.equal(fertig.ops[0].eintrag.stil, 'landhaus');
});

test('Id wird eindeutig, gleicher Titel wird abgelehnt', () => {
  const vorhanden = daten.kuechen[0];
  const r = ich(`Neue Küche: ${vorhanden.titel}, Marke Miele`);
  assert.equal(r.ops, undefined);
  assert.match(r.antwort, /gibt es schon/);
  const kopie = { ...daten, kuechen: [...daten.kuechen, { ...vorhanden, id: 'kueche-in-anthrazit', titel: 'Andere' }] };
  const neu = interpretiere('Neue Küche in Anthrazit, Marke Miele', kopie, heute);
  assert.equal(neu.ops[0].eintrag.id, 'kueche-in-anthrazit-2');
});
