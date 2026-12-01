import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { BREITEN, bildHtml, entferneFotos } from '../js/bild.js';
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

// Ausgabe von werkzeuge/bilder.py: jedes Foto aus data/*.json liegt in drei Breiten auf der Platte
const WURZEL = new URL('../', import.meta.url);
const studios = () => readdirSync(new URL('data/', WURZEL))
  .filter((f) => f.endsWith('.json') && !f.includes('schema'))
  .map((f) => JSON.parse(readFileSync(new URL(`data/${f}`, WURZEL), 'utf8')));
const fotos = () => studios().flatMap((s) => [
  ...(s.hero.bild ? [{ studio: s.id, rolle: 'hero', datei: s.hero.bild.datei }] : []),
  ...s.kuechen.filter((k) => k.bild).map((k) => ({ studio: s.id, rolle: 'galerie', datei: k.bild.datei })),
]);

/** Breite und Höhe aus dem WebP-Kopf (lossy „VP8 “ oder „VP8X“). */
function webpMasse(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const art = buf.toString('ascii', 12, 16);
  if (art === 'VP8 ') return { b: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (art === 'VP8X') return { b: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  throw new Error(`WebP-Art ${art} nicht unterstützt`);
}

test('alle drei Studios nutzen Fotos in Hero und in jeder Küche', () => {
  for (const s of studios()) {
    assert.ok(s.hero.bild, `${s.id}: hero.bild fehlt`);
    for (const k of s.kuechen) assert.ok(k.bild, `${s.id}/${k.id}: bild fehlt`);
  }
});

test('jedes Foto liegt in allen drei Breiten auf der Platte, mit richtigem Maß und Seitenverhältnis', () => {
  for (const f of fotos()) {
    for (const breite of BREITEN) {
      const pfad = new URL(`${f.datei}-${breite}.webp`, WURZEL);
      assert.ok(existsSync(pfad), `fehlt: ${f.datei}-${breite}.webp (${f.studio})`);
      const { b, h } = webpMasse(readFileSync(pfad));
      assert.equal(b, breite, `${f.datei}-${breite}.webp: Breite ${b}`);
      const soll = f.rolle === 'hero' ? breite * 2 / 3 : breite * 3 / 4;
      assert.ok(Math.abs(h - soll) <= 1, `${f.datei}-${breite}.webp: Höhe ${h}, erwartet ${Math.round(soll)}`);
      assert.ok(statSync(pfad).size <= 600 * 1024, `${f.datei}-${breite}.webp ist größer als 600 KB`);
    }
  }
});

test('jede WebP-Datei im Ordner img/ gehört zu einem Foto (keine Waisen)', () => {
  const benutzt = new Set(fotos().flatMap((f) => BREITEN.map((b) => `${f.datei}-${b}.webp`)));
  const ordner = (dir) => readdirSync(new URL(dir, WURZEL), { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? ordner(`${dir}${e.name}/`) : e.name.endsWith('.webp') ? [`${dir}${e.name}`] : []));
  for (const datei of ordner('img/')) assert.ok(benutzt.has(datei), `Waise: ${datei}`);
});

// Review-Fixes Phase 7
test('Hero-sizes: einspaltiger Hero (landhaus) bekommt genug Breite, kein 50vw', () => {
  const html = bildHtml({ bild, alt: 'a', rolle: 'hero', wurzel: '' });
  assert.ok(html.includes('sizes="(min-width: 70rem) 70rem, 100vw"'), html);
  assert.ok(!html.includes('50vw'), html);
});

test('entferneFotos: Vorlage für „+ Studio“ hat weder Hero- noch Küchenfotos, bleibt sonst gleich', () => {
  const s = studio();
  s.hero.bild = { datei: 'img/elbtal/hero', credit: 'x', alt: 'y' };
  s.kuechen.forEach((k, i) => { k.bild = { datei: `img/elbtal/k${i}`, credit: 'x' }; });
  const titel = s.kuechen.map((k) => k.titel);
  const r = entferneFotos(s);
  assert.equal(r, s);
  assert.equal(r.hero.bild, undefined);
  assert.ok(r.kuechen.every((k) => !('bild' in k)));
  assert.deepEqual(r.kuechen.map((k) => k.titel), titel);
});
