import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erzeugeJsonLd, jsonLdSkript } from '../js/jsonld.js';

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
