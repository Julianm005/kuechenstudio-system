import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { berlinJetzt, oeffnungsStatus, isoDatum, parseDatum } from '../js/zeit.js';

const studio = (id) => JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'));
const elbtal = studio('kuechenwerk-elbtal');
const landhaus = studio('landhaus-moritzburg');

test('berlinJetzt: kurz vor Mitternacht UTC ist in Berlin schon der nächste Tag', () => {
  const { heute, minuten } = berlinJetzt(new Date('2026-12-01T23:30:00Z'));
  assert.equal(isoDatum(heute), '2026-12-02');
  assert.equal(minuten, 30);
});

test('berlinJetzt: Sommerzeit (UTC+2)', () => {
  const { heute, minuten } = berlinJetzt(new Date('2026-07-01T22:15:00Z'));
  assert.equal(isoDatum(heute), '2026-07-02');
  assert.equal(minuten, 15);
});

test('berlinJetzt: Mitternacht Berlin ergibt 0 Minuten, nicht 1440', () => {
  const { heute, minuten } = berlinJetzt(new Date('2026-12-01T23:00:00Z'));
  assert.equal(isoDatum(heute), '2026-12-02');
  assert.equal(minuten, 0);
});

test('zeitneutral: Elbtal Dienstag zeigt die Zeiten aus der JSON', () => {
  const { offen, text } = oeffnungsStatus(elbtal, parseDatum('2026-12-01'), null);
  assert.equal(offen, true);
  const [von, bis] = elbtal.oeffnungszeiten.di;
  assert.ok(text.startsWith('Heute geöffnet ·'), text);
  assert.ok(text.includes(von) && text.includes(bis), text);
});

test('zeitneutral: Landhaus Montag (Ruhetag) ist geschlossen', () => {
  const { offen, text } = oeffnungsStatus(landhaus, parseDatum('2026-11-30'), null);
  assert.equal(offen, false);
  assert.ok(text.startsWith('Heute geschlossen'), text);
});

test('zeitneutral: Betriebsferien nennen den Grund, wie mit Minuten', () => {
  const tag = parseDatum('2026-12-28');
  const neutral = oeffnungsStatus(elbtal, tag, null);
  assert.ok(neutral.text.startsWith('Heute geschlossen ·'), neutral.text);
  assert.ok(neutral.text.includes('Betriebsferien'), neutral.text);
  assert.deepEqual(neutral, oeffnungsStatus(elbtal, tag, 12 * 60));
});

test('mit Minuten: Elbtal Dienstag mittags ist jetzt geöffnet', () => {
  const { offen, text } = oeffnungsStatus(elbtal, parseDatum('2026-12-01'), 12 * 60);
  assert.equal(offen, true);
  assert.ok(text.startsWith('Jetzt geöffnet'), text);
});
