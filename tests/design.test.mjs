// Prüft die Design-Vorlage: DESIGN.md, Token-Block in base.css, Themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lese = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8');

export const designMd = () => lese('DESIGN.md');
export const baseCss = () => lese('css/base.css');

/** Namen der Tokens (`--name`), die DESIGN.md in Backticks nennt. */
export function tokensAusDesign(text) {
  return new Set([...text.matchAll(/`(--[a-z0-9-]+)`/g)].map((t) => t[1]));
}

test('DESIGN.md nennt alle fünf Bausteine als Überschrift', () => {
  const text = designMd();
  for (const baustein of ['Kopf mit Status-Pille', 'Hinweisleiste', 'Hero', 'Karten', 'Mobilleiste']) {
    assert.match(text, new RegExp(`^#{2,3} ${baustein}`, 'm'), baustein);
  }
});

test('DESIGN.md hat die Abschnitte Tokens und Regeln für Themes', () => {
  const text = designMd();
  for (const titel of ['Farben', 'Typografie', 'Abstände', 'Radien und Schatten', 'Kontrast', 'Regeln für Themes']) {
    assert.match(text, new RegExp(`^## ${titel}`, 'm'), titel);
  }
});

test('DESIGN.md nennt Tokens in Backticks', () => {
  assert.ok(tokensAusDesign(designMd()).size > 20);
});
