import test from 'node:test';
import assert from 'node:assert/strict';
import { BREITEN, bildHtml } from '../js/bild.js';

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
