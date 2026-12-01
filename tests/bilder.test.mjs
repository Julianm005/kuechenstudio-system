import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BREITEN, bildHtml } from '../js/bild.js';
import { pruefe } from '../js/check.js';
import { parseDatum } from '../js/zeit.js';

const bild = { datei: 'img/elbtal/hero', credit: 'Fotografin, Unsplash', alt: 'x' };

test('Hero: eager, fetchpriority, feste Maße und srcset in drei Breiten', () => {
  const html = bildHtml({ bild, alt: 'Helle Küche', rolle: 'hero', wurzel: '' });
  assert.deepEqual(BREITEN, [640, 1280, 2000]);
  assert.match(html, /^<img /);
  assert.ok(html.includes('src="img/elbtal/hero-1280.webp"'), html);
  assert.ok(html.includes('srcset="img/elbtal/hero-640.webp 640w, img/elbtal/hero-1280.webp 1280w, img/elbtal/hero-2000.webp 2000w"'), html);
  assert.ok(html.includes('width="1280" height="853"'), html);
  assert.ok(html.includes('loading="eager"') && html.includes('fetchpriority="high"'), html);
  assert.ok(html.includes('decoding="async"') && html.includes('sizes="'), html);
  assert.ok(html.includes('alt="Helle Küche"'), html);
});

test('Galerie: lazy, kein fetchpriority, 4:3', () => {
  const html = bildHtml({ bild, alt: 'Küche', rolle: 'galerie', wurzel: '' });
  assert.ok(html.includes('loading="lazy"') && !html.includes('fetchpriority'), html);
  assert.ok(html.includes('width="1280" height="960"'), html);
});

test('wurzel wird allen Pfaden vorangestellt', () => {
  const html = bildHtml({ bild, alt: 'a', rolle: 'galerie', wurzel: '../../' });
  assert.ok(html.includes('src="../../img/elbtal/hero-1280.webp"'), html);
  assert.ok(html.includes('../../img/elbtal/hero-640.webp 640w'), html);
  assert.ok(html.includes('../../img/elbtal/hero-2000.webp 2000w'), html);
});

test('Alt-Text mit Anführungszeichen und < wird maskiert', () => {
  const html = bildHtml({ bild, alt: 'a "b" <c>', rolle: 'hero', wurzel: '' });
  assert.ok(html.includes('alt="a &quot;b&quot; &lt;c&gt;"'), html);
});

test('unbekannte Rolle wirft einen Fehler', () => {
  assert.throws(() => bildHtml({ bild, alt: 'a', rolle: 'team', wurzel: '' }), /Rolle/);
});

// Qualitätsprüfung 5 (Alt-Texte) mit Fotos
const studio = () => JSON.parse(readFileSync(new URL('../data/kuechenwerk-elbtal.json', import.meta.url), 'utf8'));
const alt = (s) => pruefe(s, parseDatum('2026-12-01')).ergebnisse.find((e) => e.id === 'alt');
const mitHeroFoto = (altText) => {
  const s = studio();
  s.hero.bild = { datei: 'img/elbtal/hero', credit: 'x', alt: altText };
  return s;
};

test('Check 5: Foto-Hero ohne Alt-Text ist fehler mit Pfad hero.bild.alt', () => {
  const e = alt(mitHeroFoto(''));
  assert.equal(e.status, 'fehler');
  assert.equal(e.ziel, 'hero.bild.alt');
});

test('Check 5: Foto-Hero mit nur Leerzeichen als Alt-Text ist fehler', () => {
  assert.equal(alt(mitHeroFoto('   ')).status, 'fehler');
});

test('Check 5: alle Alt-Texte vorhanden ist ok und zählt die Fotos', () => {
  const s = mitHeroFoto('Helle Küche');
  const e = alt(s);
  assert.equal(e.status, 'ok');
  assert.ok(e.text.includes(String(s.kuechen.length + 1)), e.text);
});

test('Check 5: Studio ohne hero.bild bleibt wie bisher', () => {
  const e = alt(studio());
  assert.equal(e.status, 'ok');
  assert.ok(!/Hero/i.test(e.text), e.text);
});
