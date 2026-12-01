import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  berlinJetzt, oeffnungsStatus, isoDatum, parseDatum, schliessung, schliessHinweis, aenderungen, naechsteOeffnung, zeitenAm,
} from '../js/zeit.js';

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

// ---------- Feiertage (Sachsen) ----------

test('Feiertag Werktag: Himmelfahrt 2027 schließt Elbtal, Status nennt den Namen', () => {
  const tag = parseDatum('2027-05-06');
  const pause = schliessung(elbtal, tag);
  assert.equal(pause.feiertag, true);
  assert.equal(pause.grund, 'Christi Himmelfahrt');
  assert.equal(zeitenAm(elbtal, tag), null);
  const status = oeffnungsStatus(elbtal, tag, 12 * 60);
  assert.equal(status.offen, false);
  assert.equal(status.text, 'Heute geschlossen · Christi Himmelfahrt');
  assert.deepEqual(status, oeffnungsStatus(elbtal, tag, null));
});

test('Feiertag auf Ruhetag erzeugt keine Schließung (Landhaus Montag 06.04.2026 Ostermontag)', () => {
  assert.equal(schliessung(landhaus, parseDatum('2026-04-06')), undefined);
  assert.equal(schliessHinweis(landhaus, parseDatum('2026-04-05')), null);
});

test('eigene Betriebsferien gewinnen vor dem Feiertag', () => {
  const pause = schliessung(elbtal, parseDatum('2026-12-25'));
  assert.equal(pause.grund, 'Betriebsferien');
  assert.equal(pause.feiertag, undefined);
  assert.ok(oeffnungsStatus(elbtal, parseDatum('2026-12-25'), null).text.includes('Betriebsferien'));
});

test('Hinweis 14 Tage vorher, 15 Tage vorher noch nicht', () => {
  assert.equal(schliessHinweis(elbtal, parseDatum('2026-11-16')), 'Bitte beachten: Buß- und Bettag am 18.11.');
  assert.equal(schliessHinweis(elbtal, parseDatum('2026-11-03')), null);
});

test('laufender Feiertag: Hinweisleiste nennt Grund und nächste Öffnung', () => {
  const h = schliessHinweis(elbtal, parseDatum('2026-11-18'));
  assert.ok(h.startsWith('Aktuell geschlossen (Buß- und Bettag).'), h);
  assert.ok(h.includes('Wir sind ab morgen 10:00 Uhr'), h);
  assert.ok(!h.includes(' bis '), h);
});

test('der frühere Hinweis gewinnt: Betriebsferien (38 Tage) nicht vor Feiertag (2 Tage)', () => {
  assert.equal(schliessHinweis(elbtal, parseDatum('2026-11-16')).includes('Betriebsferien'), false);
  assert.ok(schliessHinweis(elbtal, parseDatum('2026-11-25')).includes('Betriebsferien'));
});

test('ohne bundesland gibt es keine Feiertage', () => {
  const ohne = structuredClone(elbtal);
  delete ohne.bundesland;
  assert.equal(schliessung(ohne, parseDatum('2027-05-06')), undefined);
  assert.equal(oeffnungsStatus(ohne, parseDatum('2027-05-06'), 12 * 60).offen, true);
});

test('aenderungen: Feiertag schließt (🔒) und öffnet wieder (🔓), ohne „bis“', () => {
  const hin = aenderungen(elbtal, parseDatum('2027-05-05'), parseDatum('2027-05-06'));
  assert.ok(hin.some((a) => a.icon === '🔒' && a.text === 'Christi Himmelfahrt: Der Status wechselt auf „Heute geschlossen“.'), JSON.stringify(hin));
  const zurueck = aenderungen(elbtal, parseDatum('2027-05-06'), parseDatum('2027-05-07'));
  assert.ok(zurueck.some((a) => a.icon === '🔓' && a.text.startsWith('Christi Himmelfahrt vorbei')), JSON.stringify(zurueck));
});

test('naechsteOeffnung überspringt den Feiertag', () => {
  const n = naechsteOeffnung(elbtal, parseDatum('2027-05-05'));
  assert.equal(isoDatum(n.datum), '2027-05-07');
});

// ---------- Termine an Feiertagen ----------

test('Termine: Feiertag liefert keine Slots, Hinweis nennt Feiertag und nächsten Tag', async () => {
  const { terminAuswahl, ersterTerminTag } = await import('../js/termin.js');
  const a = terminAuswahl(elbtal, parseDatum('2027-05-06'), parseDatum('2027-05-01'));
  assert.deepEqual(a.slots, []);
  assert.ok(a.hinweis.startsWith('Am 06.05. ist Feiertag (Christi Himmelfahrt).'), a.hinweis);
  assert.ok(a.hinweis.includes('Nächster möglicher Tag'), a.hinweis);
  assert.equal(isoDatum(ersterTerminTag(elbtal, parseDatum('2027-05-05'))), '2027-05-07');
});

test('Termine: Betriebsferien behalten ihren Text, normaler Werktag hat Slots', async () => {
  const { terminAuswahl } = await import('../js/termin.js');
  const ferien = terminAuswahl(elbtal, parseDatum('2026-12-28'), parseDatum('2026-12-01'));
  assert.ok(ferien.hinweis.includes('wegen „Betriebsferien“ geschlossen'), ferien.hinweis);
  assert.ok(terminAuswahl(elbtal, parseDatum('2026-12-02'), parseDatum('2026-12-01')).slots.length > 0);
});

test('aenderungen: Hinweis-Meldung nennt bei Feiertag nicht „30 Tage“', () => {
  const liste = aenderungen(elbtal, parseDatum('2026-11-03'), parseDatum('2026-11-10'));
  const hinweis = liste.find((a) => a.icon === '📢');
  assert.ok(hinweis, JSON.stringify(liste));
  assert.ok(!hinweis.text.includes('30 Tage'), hinweis.text);
});
