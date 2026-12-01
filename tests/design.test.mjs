// Prüft die Design-Vorlage: DESIGN.md, Token-Block in base.css, Themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kontrastVerhaeltnis, kontrastfarbe } from '../js/render.js';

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

// ---------- Themes ----------

const THEMES = ['modern', 'landhaus', 'atelier'];
const themeCss = (name) => lese(`css/themes/${name}.css`).replace(/\/\*[\s\S]*?\*\//g, '');

/** Alle Tokens eines Themes: Standardwerte aus base.css, darüber die Werte aus der Theme-Datei. */
function themeTokens(name) {
  const karte = new Map(tokenBlock(baseCss()).tokens);
  for (const block of themeCss(name).matchAll(/\[data-theme="[a-z]+"\]\s*\{([^}]*)\}/g)) {
    for (const m of block[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) karte.set(m[1], m[2].trim());
  }
  return karte;
}

/** Löst `var(--x)`-Ketten bis zu einer Farbe `#rrggbb` auf. */
function farbe(karte, name, tiefe = 0) {
  const wert = karte.get(name);
  assert.ok(wert !== undefined && tiefe < 6, `Token ${name} nicht auflösbar`);
  const verweis = wert.match(/^var\((--[a-z0-9-]+)\)$/);
  if (verweis) return farbe(karte, verweis[1], tiefe + 1);
  assert.match(wert, /^#[0-9a-f]{6}$/i, `${name} ist keine #rrggbb-Farbe: ${wert}`);
  return wert;
}

const TEXTPAARE = [
  ['--text', '--bg'], ['--text', '--surface'], ['--text', '--flaeche-alt'],
  ['--muted', '--bg'], ['--muted', '--surface'], ['--muted', '--flaeche-alt'],
  ['--knopf-text', '--knopf-bg'], ['--accent-contrast', '--accent'],
  ['--fuss-text', '--fuss-bg'], ['--fuss-muted', '--fuss-bg'],
];
const TEXTPAARE_PILLE = [['--text', '--pille-bg'], ['--hinweis-text', '--hinweis-bg']];
// Statuspunkte liegen in der Pille, Zweitknopf-Rand und Akzent auf Seite und Fläche
const FLAECHENPAARE = [
  ['--status-offen', '--pille-bg'], ['--status-zu', '--pille-bg'], ['--accent', '--surface'],
  ['--knopf-rand', '--bg'], ['--knopf-rand', '--surface'],
];

for (const name of THEMES) {
  test(`Kontrast ${name}: Text 4,5:1, Punkte und Linien 3:1`, () => {
    const t = themeTokens(name);
    const schlecht = [];
    for (const [a, b] of [...TEXTPAARE, ...TEXTPAARE_PILLE]) {
      const k = kontrastVerhaeltnis(farbe(t, a), farbe(t, b));
      if (k < 4.5) schlecht.push(`${a} auf ${b}: ${k.toFixed(2)}`);
    }
    for (const [a, b] of FLAECHENPAARE) {
      const k = kontrastVerhaeltnis(farbe(t, a), farbe(t, b));
      if (k < 3) schlecht.push(`${a} auf ${b}: ${k.toFixed(2)}`);
    }
    assert.deepEqual(schlecht, []);
  });

  test(`Theme ${name}: keine festen Farben in Selektoren, nur [data-theme]-Selektoren`, () => {
    const css = themeCss(name);
    const ohneTokens = css.replace(/--[a-z0-9-]+\s*:[^;]+;/g, '');
    assert.deepEqual(ohneTokens.match(/#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])/g) ?? [], []);
    for (const m of css.matchAll(/([^{}]+)\{/g)) {
      for (const teil of m[1].split(',')) {
        assert.match(teil.trim(), /^\[data-theme="[a-z]+"\]/, `fremder Selektor in ${name}.css: ${teil.trim()}`);
      }
    }
  });
}

test('Studio-Akzent im eigenen Standard-Theme: Linie 3:1, Text auf Akzent 4,5:1', () => {
  for (const id of ['kuechenwerk-elbtal', 'landhaus-moritzburg', 'atelier-kochraum']) {
    const studio = JSON.parse(lese(`data/${id}.json`));
    const t = themeTokens(studio.theme);
    const flaeche = farbe(t, '--surface');
    assert.ok(kontrastVerhaeltnis(studio.akzent, flaeche) >= 3, `${id}: Akzent auf Fläche`);
    // Sterne und Beschriftungen setzen den Akzent als Text: gleiche Schwelle wie die Warnung in der Demo
    for (const grund of ['--bg', '--surface']) {
      assert.ok(kontrastVerhaeltnis(studio.akzent, farbe(t, grund)) >= 4.5, `${id}: Akzent als Text auf ${grund}`);
    }
    assert.ok(kontrastVerhaeltnis(studio.akzent, kontrastfarbe(studio.akzent)) >= 4.5, `${id}: Text auf Akzent`);
  }
});

test('Status-Pille: Regel nutzt Tokens statt fester Farben', () => {
  const regel = baseCss().match(/\.website \.status \{([^}]*)\}/);
  assert.ok(regel, 'Regel ".website .status" fehlt');
  assert.match(regel[1], /var\(--pille-bg\)/);
  assert.match(regel[1], /var\(--radius-pille\)/);
  assert.ok(!/#[0-9a-f]{3,8}/i.test(regel[1]));
});

test('modern: Hauptknopf hat eigene Farbe, folgt nicht dem Akzent', () => {
  const t = themeTokens('modern');
  assert.notEqual(t.get('--knopf-bg'), 'var(--accent)');
  assert.notEqual(farbe(t, '--knopf-bg').toLowerCase(), farbe(t, '--accent').toLowerCase());
});

test('Demo-Chrome getrennt: demo.css benutzt keines der Website-Tokens', () => {
  const demo = lese('css/demo.css');
  const geteilt = [...tokenBlock(baseCss()).tokens.keys()].filter((t) => demo.includes(`var(${t}`));
  assert.deepEqual(geteilt, []);
  assert.ok(!demo.includes('data-theme'), 'demo.css darf nicht auf data-theme zielen');
});

// ---------- Karten, Aktionen, Mobilleiste ----------

test('Karten: Radius und Schatten kommen aus Tokens', () => {
  const regel = baseCss().match(/^\.karte \{([^}]*)\}/m);
  assert.ok(regel, 'Regel ".karte" fehlt');
  assert.match(regel[1], /var\(--radius-gross\)/);
  assert.match(regel[1], /var\(--schatten-karte\)/);
});

test('Mobilleiste: Schatten kommt aus dem Token', () => {
  const regeln = [...baseCss().matchAll(/\.mobilleiste \{([^}]*)\}/g)].map((m) => m[1]).join('\n');
  assert.match(regeln, /var\(--schatten-leiste\)/);
});

test('Kein einseitiger Randstreifen an Kästen (base.css und Themes)', () => {
  for (const css of [baseCss(), ...THEMES.map(themeCss)]) {
    assert.ok(!/border-left/.test(css), 'border-left gefunden');
  }
});

// ---------- Review-Fixes ----------

test('demo.css: Statuswechsel-Blitz lässt Form und Farbe der Status-Pille in Ruhe', () => {
  const demo = lese('css/demo.css');
  const regel = demo.match(/\.website \.status-neu \{([^}]*)\}/);
  assert.ok(regel, 'Regel ".website .status-neu" fehlt');
  assert.ok(!/border-radius/.test(regel[1]), 'border-radius macht die Pille eckig');
  const blitz = demo.match(/@keyframes status-blitz \{([\s\S]*?)\n\}/);
  assert.ok(blitz, 'Keyframes status-blitz fehlen');
  assert.ok(!/background[^;]*transparent/.test(blitz[1]), 'Blitz darf nicht auf transparent enden (Pille würde springen)');
});

test('Kopf: Demo-Warnung (Typische Website) hat einen festen Platz im Raster, auch unter 23rem und ab 64rem', () => {
  const css = baseCss();
  assert.match(css, /\.kopf-marke > \.demo-warnung \{[^}]*grid-row: 2/);
  assert.match(css, /@container \(max-width: 23rem\) \{[^@]*\.demo-warnung \{[^}]*grid-row: 3/);
  assert.match(css, /@container \(min-width: 64rem\) \{[^@]*\.demo-warnung \{[^}]*grid-column: 1/);
});
