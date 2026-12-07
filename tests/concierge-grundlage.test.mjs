// Tests für die Grundlage des Concierge-Chats: Schemapfade, Sprache, Datums- und Zeiterkennung, Beschriftungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { erlaubtImChat } from '../js/concierge/felder.js';
import { korrigiere } from '../js/concierge/sprache.js';
import { findeDaten, findeZeiten, findeWochentage } from '../js/concierge/datum.js';
import { beschreibeAlle, mischeUrheber } from '../js/aenderung.js';
import { parseDatum, tagKuerzel, deDatum, deKurz } from '../js/zeit.js';

const lies = (pfad) => JSON.parse(fs.readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const schema = lies('../data/studio.schema.json');
const studio = lies('../data/kuechenwerk-elbtal.json');
const heute = parseDatum('2026-12-01');

test('erlaubtImChat: Kontakt, Öffnungszeit, Listen erlaubt', () => {
  const ops = [
    { op: 'set', pfad: 'kontakt.telefon', wert: '1' },
    { op: 'set', pfad: 'oeffnungszeiten.sa', wert: null },
    { op: 'add', liste: 'aktionen', eintrag: {} },
    { op: 'remove', liste: 'team', position: 0 },
    { op: 'add', liste: 'marken', eintrag: 'X' },
    { op: 'add', liste: 'nachbarorte', eintrag: {} },
    { op: 'set', pfad: 'team.1.rolle', wert: 'X' },
  ];
  for (const op of ops) assert.equal(erlaubtImChat(op, schema), true, JSON.stringify(op));
});

test('erlaubtImChat: Team-Bereiche und erfundene Pfade gesperrt', () => {
  const ops = [
    { op: 'set', pfad: 'theme', wert: 'modern' },
    { op: 'set', pfad: 'hero.titel', wert: 'x' },
    { op: 'set', pfad: 'seo.titel', wert: 'x' },
    { op: 'add', liste: 'stimmen', eintrag: {} },
    { op: 'set', pfad: 'akzent', wert: '#000000' },
    { op: 'set', pfad: 'bundesland', wert: 'SN' },
    { op: 'set', pfad: 'kontakt.fax', wert: '1' },
    { op: 'remove', liste: 'kuechen', position: 0 },
    { op: 'set', pfad: 'kuechen.0.front', wert: '#000000' },
    { op: 'set', pfad: 'id', wert: 'x' },
    { op: 'update', pfad: 'name', wert: 'x' },
  ];
  for (const op of ops) assert.equal(erlaubtImChat(op, schema), false, JSON.stringify(op));
});

test('erlaubtImChat: Küchen nur hinzufügen', () => {
  assert.equal(erlaubtImChat({ op: 'add', liste: 'kuechen', eintrag: {} }, schema), true);
});

test('korrigiere: Umlaute und Tippfehler', () => {
  assert.equal(korrigiere('verlaengern Kuechenplanerin'), 'verlängern Küchenplanerin');
  assert.equal(korrigiere('Montage'), 'Montage');
});

test('findeDaten: 30.2. gibt Fehler, Zeitraum und relative Tage', () => {
  assert.match(findeDaten('am 30.2.', heute).fehler, /gibt es im Kalender nicht/);
  const z = findeDaten('vom 24.12. bis 1.1.', heute).daten;
  assert.deepEqual(z.map((d) => d.iso), ['2026-12-24', '2027-01-01']);
  assert.equal(findeDaten('morgen', heute).daten[0].iso, '2026-12-02');
  assert.equal(findeDaten('morgen', parseDatum('2026-12-28')).daten[0].iso, '2026-12-29');
});

test('findeDaten: Anfangstag ohne Monat übernimmt den Monat des Endes', () => {
  const iso = (text) => findeDaten(text, heute).daten.map((d) => d.iso);
  assert.deepEqual(iso('vom 15. bis 19.3. inventur'), ['2027-03-15', '2027-03-19']);
  assert.deepEqual(iso('15.-19.3.'), ['2027-03-15', '2027-03-19']);
  assert.deepEqual(iso('vom 15. bis 19. märz'), ['2027-03-15', '2027-03-19']);
  assert.deepEqual(iso('vom 28. bis 3.1.'), ['2026-12-28', '2027-01-03']); // Anfang im Vormonat
  assert.deepEqual(iso('vom 2. bis 6.1.2028'), ['2028-01-02', '2028-01-06']);
});

test('findeZeiten: 25 Uhr ungültig, Zeitraum gelesen', () => {
  assert.equal(findeZeiten('bis 25 uhr').ungueltig, true);
  assert.deepEqual(findeZeiten('von 9 bis 18 uhr'), { von: '09:00', bis: '18:00' });
});

test('findeWochentage: Bereich und Einzelne, einmalige zählen nicht', () => {
  assert.deepEqual(findeWochentage('montag bis freitag'), ['mo', 'di', 'mi', 'do', 'fr']);
  assert.deepEqual(findeWochentage('am freitag'), []);
  assert.deepEqual(findeWochentage('samstags'), ['sa']);
});

test('zeit.js: tagKuerzel, deDatum, deKurz', () => {
  assert.equal(tagKuerzel(parseDatum('2026-12-01')), 'di');
  assert.equal(deDatum('2026-12-01'), '01.12.2026');
  assert.equal(deKurz('2026-12-24', 2026), '24.12.');
});

test('beschreibeAlle: Team, FAQ, Marken mit Namen', () => {
  const zeilen = beschreibeAlle([
    { op: 'add', liste: 'team', eintrag: { name: 'Lisa Hoffmann', rolle: 'Küchenplanerin', seit: 2026 } },
    { op: 'add', liste: 'faq', eintrag: { frage: 'Liefern Sie?', antwort: 'Ja.' } },
    { op: 'add', liste: 'marken', eintrag: 'Gaggenau' },
  ], studio);
  assert.match(zeilen[0], /^Neu: .*Lisa Hoffmann/);
  assert.match(zeilen[1], /^Neu: .*Liefern Sie\?/);
  assert.match(zeilen[2], /^Neu: .*Gaggenau/);
  for (const z of zeilen) assert.doesNotMatch(z, /Eintrag/);
});

test('mischeUrheber', () => {
  assert.equal(mischeUrheber(null, 'Concierge'), 'Concierge');
  assert.equal(mischeUrheber('Editor', 'Concierge'), 'Editor und Concierge');
  assert.equal(mischeUrheber('Concierge', 'Concierge'), 'Concierge');
  assert.equal(mischeUrheber('Editor und Concierge', 'Editor'), 'Editor und Concierge');
});
