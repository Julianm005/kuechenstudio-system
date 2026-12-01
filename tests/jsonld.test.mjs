import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erzeugeJsonLd, jsonLdSkript } from '../js/jsonld.js';
import { parseDatum } from '../js/zeit.js';

const elbtal = () => JSON.parse(readFileSync(new URL('../data/kuechenwerk-elbtal.json', import.meta.url), 'utf8'));

test('url wird gesetzt, wenn übergeben', () => {
  assert.equal(erzeugeJsonLd(elbtal(), { url: 'https://x.example/a/' }).url, 'https://x.example/a/');
});

test('ohne url-Option gibt es kein url-Feld', () => {
  assert.ok(!('url' in erzeugeJsonLd(elbtal())));
  assert.ok(!('url' in erzeugeJsonLd(elbtal(), {})));
});

test('</script> im Namen beendet das Skript nicht vorzeitig', () => {
  const s = elbtal();
  s.name = 'A</script><b>';
  const html = jsonLdSkript(erzeugeJsonLd(s));
  assert.equal(html.split('</script>').length - 1, 1, 'genau ein schließendes Tag');
  assert.ok(html.endsWith('</script>'));
  assert.ok(html.includes('\u003c/script>'));
  assert.ok(html.startsWith('<script type="application/ld+json">'));
});

test('eingebettetes JSON bleibt nach dem Entschärfen gleichwertig lesbar', () => {
  const s = elbtal();
  s.name = 'A</script><b>&"x';
  const daten = erzeugeJsonLd(s);
  const inhalt = jsonLdSkript(daten).replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
  assert.deepEqual(JSON.parse(inhalt), daten);
});

test('Kundenstimmen kommen nie ins JSON-LD', () => {
  const s = elbtal();
  const text = JSON.stringify(erzeugeJsonLd(s));
  assert.ok(s.stimmen.length > 0);
  for (const st of s.stimmen) assert.ok(!text.includes(st.text), st.text);
  assert.ok(!text.includes('review') && !text.includes('aggregateRating'));
});

// ---------- Feiertage und image ----------

const BASIS = 'https://x.example/demo/';
const sonder = (daten) => daten.specialOpeningHoursSpecification;

test('ohne heute keine Feiertage (nur eigene Schließzeiten)', () => {
  assert.equal(sonder(erzeugeJsonLd(elbtal())).length, elbtal().schliesstage.length);
});

test('mit heute: Himmelfahrt 2027 drin, Karfreitag 2027 (Vergangenheit) nicht', () => {
  const tage = sonder(erzeugeJsonLd(elbtal(), { heute: parseDatum('2027-04-30') })).map((p) => p.validFrom);
  assert.ok(tage.includes('2027-05-06'));
  assert.ok(!tage.includes('2027-03-26'));
});

test('Feiertag in eigenen Betriebsferien steht nicht doppelt drin', () => {
  const tage = sonder(erzeugeJsonLd(elbtal(), { heute: parseDatum('2026-12-01') })).map((p) => p.validFrom);
  assert.ok(!tage.includes('2026-12-25'));
  assert.ok(tage.includes('2026-12-24'), 'Betriebsferien selbst bleiben');
});

test('Feiertagseintrag: opens = closes = 00:00, validFrom = validThrough', () => {
  const p = sonder(erzeugeJsonLd(elbtal(), { heute: parseDatum('2027-04-30') })).find((x) => x.validFrom === '2027-05-06');
  assert.deepEqual(p, {
    '@type': 'OpeningHoursSpecification', opens: '00:00', closes: '00:00', validFrom: '2027-05-06', validThrough: '2027-05-06',
  });
});

test('Feiertage nur 365 Tage voraus und nach Datum sortiert', () => {
  const tage = sonder(erzeugeJsonLd(elbtal(), { heute: parseDatum('2027-04-30') })).map((p) => p.validFrom).slice(1);
  assert.deepEqual(tage, [...tage].sort());
  assert.ok(tage.every((t) => t <= '2028-04-30'));
});

test('image: absolute .webp-URL mit basis und Hero-Foto', () => {
  const s = elbtal();
  assert.ok(s.hero.bild, 'Elbtal hat ein Hero-Foto');
  assert.deepEqual(erzeugeJsonLd(s, { basis: BASIS }).image, [`${BASIS}${s.hero.bild.datei}-1280.webp`]);
});

test('image fehlt ohne basis oder ohne Hero-Foto', () => {
  assert.ok(!('image' in erzeugeJsonLd(elbtal())));
  const s = elbtal();
  delete s.hero.bild;
  assert.ok(!('image' in erzeugeJsonLd(s, { basis: BASIS })));
});
