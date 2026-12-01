// Hinweisleiste: geschlossener Zustand pro Sitzung (sessionStorage), nie ein Fehler ohne Speicher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hinweisIstZu, merkeHinweisZu } from '../js/website.js';

const speicher = () => {
  const werte = new Map();
  return { getItem: (k) => werte.get(k) ?? null, setItem: (k, v) => werte.set(k, v), werte };
};

test('Hinweis ist erst zu, nachdem er gemerkt wurde', () => {
  const s = speicher();
  assert.equal(hinweisIstZu(s, 'a|Text'), false);
  merkeHinweisZu(s, 'a|Text');
  assert.equal(hinweisIstZu(s, 'a|Text'), true);
});

test('Ein anderer Text (andere Schließzeit) erscheint wieder', () => {
  const s = speicher();
  merkeHinweisZu(s, 'a|Betriebsferien vom 24.12. bis 01.01.');
  assert.equal(hinweisIstZu(s, 'a|Inventur am 20.01.'), false);
});

test('Anderes Studio ist unabhängig', () => {
  const s = speicher();
  merkeHinweisZu(s, 'a|Text');
  assert.equal(hinweisIstZu(s, 'b|Text'), false);
});

test('Ohne Speicher oder bei Fehlern: kein Absturz, Hinweis bleibt sichtbar', () => {
  const kaputt = { getItem() { throw new Error('gesperrt'); }, setItem() { throw new Error('voll'); } };
  assert.equal(hinweisIstZu(null, 'a|Text'), false);
  assert.equal(hinweisIstZu(kaputt, 'a|Text'), false);
  assert.doesNotThrow(() => merkeHinweisZu(null, 'a|Text'));
  assert.doesNotThrow(() => merkeHinweisZu(kaputt, 'a|Text'));
});
