// Prüft die Design-Vorlage: DESIGN.md, Token-Block in base.css, Themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lese = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8');

export const designMd = () => lese('DESIGN.md');
export const baseCss = () => lese('css/base.css');

/** Pflicht-Variablen, die jedes Theme setzt (stehen nicht im Token-Block von base.css). */
const THEME_PFLICHT = [
  '--bg', '--surface', '--text', '--muted', '--line', '--accent', '--accent-contrast',
  '--font-head', '--font-body', '--radius',
];

/** Namen der Tokens (`--name`), die DESIGN.md in Backticks nennt. */
export function tokensAusDesign(text) {
  return new Set([...text.matchAll(/`(--[a-z0-9-]+)`/g)].map((t) => t[1]));
}

/** Der Token-Block `:where(.website) { … }` aus base.css: { text, tokens: Map(name → wert) }. */
export function tokenBlock(css) {
  const start = css.indexOf(':where(.website) {');
  assert.ok(start >= 0, 'Token-Block ":where(.website) {" fehlt in base.css');
  const ende = css.indexOf('\n}', start);
  const text = css.slice(start, ende + 2);
  const tokens = new Map();
  for (const m of text.matchAll(/^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/gm)) tokens.set(m[1], m[2].trim());
  return { text, tokens };
}

/** base.css ohne Token-Block und ohne Kommentare. */
function cssOhneBlock(css) {
  const { text } = tokenBlock(css);
  return css.replace(text, '').replace(/\/\*[\s\S]*?\*\//g, '');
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

test('Token-Sync: jedes Token im Block von base.css steht in DESIGN.md', () => {
  const inDesign = tokensAusDesign(designMd());
  const fehlen = [...tokenBlock(baseCss()).tokens.keys()].filter((t) => !inDesign.has(t));
  assert.deepEqual(fehlen, [], `in DESIGN.md nicht erklärt: ${fehlen.join(', ')}`);
});

test('Token-Sync: jedes Token in DESIGN.md kommt in den Stylesheets vor', () => {
  const css = baseCss() + lese('css/themes/modern.css') + lese('css/themes/landhaus.css') + lese('css/themes/atelier.css');
  const unbekannt = [...tokensAusDesign(designMd())].filter((t) => !css.includes(t));
  assert.deepEqual(unbekannt, [], `in keinem Stylesheet: ${unbekannt.join(', ')}`);
});

test('base.css: keine festen Farben außerhalb des Token-Blocks', () => {
  const treffer = cssOhneBlock(baseCss()).match(/#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])|rgba?\(|hsla?\(/g) ?? [];
  assert.deepEqual(treffer, []);
});

test('base.css: keine festen rem-Abstände in padding, margin und gap', () => {
  const css = cssOhneBlock(baseCss());
  const abstand = /(?:^|[;{\s])((?:padding|margin)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|gap|row-gap|column-gap)\s*:\s*([^;}]+)/g;
  const fest = [];
  for (const m of css.matchAll(abstand)) {
    if (/\d*\.?\d+rem/.test(m[2])) fest.push(`${m[1]}: ${m[2].trim()}`);
  }
  assert.deepEqual(fest, []);
});

test('base.css: jede benutzte Variable ohne Rückfallwert ist definiert', () => {
  const css = baseCss();
  const bekannt = new Set([...THEME_PFLICHT, ...tokenBlock(css).tokens.keys()]);
  const unbekannt = new Set();
  for (const m of cssOhneBlock(css).matchAll(/var\((--[a-z0-9-]+)\s*([,)])/g)) {
    if (m[2] === ')' && !bekannt.has(m[1])) unbekannt.add(m[1]);
  }
  assert.deepEqual([...unbekannt], []);
});

test('base.css: Standardwerte stehen mit Spezifität 0 (:where), damit Themes sie überschreiben', () => {
  assert.match(baseCss(), /^:where\(\.website\) \{/m);
});
