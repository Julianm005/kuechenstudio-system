import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderSeite, renderInsel, hashRouten, pfadRouten } from '../js/render.js';
import { oeffnungsStatus, parseDatum } from '../js/zeit.js';

const elbtal = () => JSON.parse(readFileSync(new URL('../data/kuechenwerk-elbtal.json', import.meta.url), 'utf8'));
const heute = parseDatum('2026-12-01');
const basis = { theme: 'modern', heute, minuten: null };

test('pfadRouten(0): Nachbarorte als Pfade, keine Hash-Links', () => {
  const s = elbtal();
  const html = renderSeite(s, { ...basis, routen: pfadRouten(0) });
  for (const o of s.nachbarorte) assert.ok(html.includes(`href="kuechenstudio-${o.slug}/"`), o.slug);
  assert.ok(!html.includes('href="#/'));
});

test('pfadRouten(1): Ortsseite verlinkt Geschwister und zurück', () => {
  const s = elbtal();
  const html = renderSeite(s, { ...basis, ort: s.nachbarorte[0], routen: pfadRouten(1) });
  assert.ok(html.includes(`href="../kuechenstudio-${s.nachbarorte[1].slug}/"`));
  assert.ok(html.includes('href="../"'));
});

test('hashRouten: Demo bleibt unverändert', () => {
  const html = renderSeite(elbtal(), basis);
  assert.ok(html.includes('href="#/kuechenwerk-elbtal/modern/ort/'));
  assert.ok(html.includes('data-scroll="kuechenwerk-elbtal-termin"'));
  assert.ok(!html.includes('Zur Demo'));
});

test('Aktionen-Insel ist auch ohne Aktionen im HTML', () => {
  const s = elbtal();
  s.aktionen = [];
  const html = renderSeite(s, basis);
  assert.ok(html.includes('data-insel="aktionen"'));
  assert.ok(!html.includes('Aktuelle Aktionen'));
});

test('alle vier Inseln sind vorhanden', () => {
  const html = renderSeite(elbtal(), basis);
  for (const name of ['kopf', 'aktionen', 'besuch', 'termin']) assert.ok(html.includes(`data-insel="${name}"`), name);
});

test('renderInsel(kopf) zeigt den zeitneutralen Status', () => {
  const s = elbtal();
  const html = renderInsel('kopf', s, basis);
  assert.ok(html.includes(oeffnungsStatus(s, heute, null).text));
});

test('renderInsel liefert denselben Inhalt wie in der Seite', () => {
  const s = elbtal();
  for (const name of ['kopf', 'aktionen', 'besuch', 'termin']) {
    const html = renderSeite(s, basis);
    assert.ok(html.includes(`<div class="insel" data-insel="${name}">${renderInsel(name, s, basis)}</div>`), name);
  }
});

test('pfadRouten(0): Link zur Demo', () => {
  const html = renderSeite(elbtal(), { ...basis, routen: pfadRouten(0) });
  assert.ok(html.includes('Zur Demo'));
  assert.ok(html.includes('href="../index.html"'));
});

test('Sonderzeichen im Namen werden maskiert', () => {
  const s = elbtal();
  s.name = 'A<b>&"x';
  const html = renderSeite(s, basis);
  assert.ok(!html.includes('A<b>'));
  assert.ok(html.includes('A&lt;b&gt;&amp;'));
});


// ---------- Hinweisleiste oben (Phase 6) ----------

const leiste = (html) => html.match(/<aside class="hinweisleiste"[\s\S]*?<\/aside>/)?.[0] ?? null;
const kopfInsel = (studio, datum, extra = {}) =>
  renderInsel('kopf', studio, { ...basis, heute: parseDatum(datum), ...extra });

test('Hinweisleiste: während der Betriebsferien mit Text, Link und Schließen-Knopf', () => {
  const s = elbtal();
  const html = leiste(kopfInsel(s, '2026-12-28'));
  assert.ok(html, 'Leiste fehlt');
  assert.ok(html.includes('Aktuell geschlossen (Betriebsferien)'));
  assert.ok(html.includes('data-scroll="kuechenwerk-elbtal-besuch"'), 'Link zu den Öffnungszeiten');
  assert.ok(html.includes('Öffnungszeiten ansehen'));
  assert.match(html, /<button type="button" class="hinweisleiste-zu" aria-label="Hinweis schließen">/);
});

test('Hinweisleiste: Vorlauf von 30 Tagen vor den Betriebsferien', () => {
  const html = leiste(kopfInsel(elbtal(), '2026-12-01'));
  assert.ok(html && html.includes('Bitte beachten: Betriebsferien'));
});

test('Hinweisleiste: ohne Schließzeit in Sicht keine Leiste', () => {
  assert.equal(leiste(kopfInsel(elbtal(), '2027-03-01')), null);
});

test('Hinweisleiste: im Modus „Typische Website“ keine Leiste', () => {
  assert.equal(leiste(kopfInsel(elbtal(), '2026-12-28', { typisch: true })), null);
});

test('Hinweisleiste: Schlüssel enthält Studio und Text, Sonderzeichen werden maskiert', () => {
  const s = elbtal();
  s.schliesstage[0].grund = '<b>Ferien</b> & mehr';
  const html = leiste(kopfInsel(s, '2026-12-28'));
  assert.ok(!html.includes('<b>'), 'Grund wurde nicht maskiert');
  assert.match(html, /data-hinweis="kuechenwerk-elbtal\|[^"]*&lt;b&gt;/);
});

test('Hinweisleiste: steht in der Insel kopf, vor dem Kopf, und sonst nirgends', () => {
  const s = elbtal();
  const seite = renderSeite(s, { ...basis, heute: parseDatum('2026-12-28') });
  assert.equal((seite.match(/class="hinweisleiste"/g) ?? []).length, 1);
  const insel = seite.match(/<div class="insel" data-insel="kopf">([\s\S]*?)<header class="kopf">/);
  assert.ok(insel && insel[1].includes('hinweisleiste'));
});

// Phase 7: Fotos in Hero und Galerie
const ohneFotos = () => {
  const s = elbtal();
  delete s.hero.bild;
  for (const k of s.kuechen) delete k.bild;
  return s;
};
const mitFotos = () => {
  const s = ohneFotos();
  s.hero.bild = { datei: 'img/elbtal/hero', credit: 'Fotografin, Unsplash', alt: 'Helle Küche mit Esstisch' };
  s.kuechen[0].bild = { datei: 'img/elbtal/salbei', credit: 'Fotograf, Unsplash' };
  return s;
};
const heroTeil = (html) => html.slice(html.indexOf('<section class="hero'), html.indexOf('</section>', html.indexOf('<section class="hero')));
const galerieTeil = (html) => html.slice(html.indexOf('raster-kuechen'), html.indexOf('</section>', html.indexOf('raster-kuechen')));

test('Hero mit Foto: img statt svg, kein Farbwähler, eager', () => {
  const hero = heroTeil(renderSeite(mitFotos(), basis));
  assert.ok(hero.includes('<img ') && hero.includes('fetchpriority="high"'), hero);
  assert.ok(hero.includes('alt="Helle Küche mit Esstisch"'), hero);
  assert.ok(!hero.includes('<svg') && !hero.includes('class="konfig"'), hero);
});

test('Hero ohne Foto: svg und Farbwähler wie bisher', () => {
  const hero = heroTeil(renderSeite(ohneFotos(), basis));
  assert.ok(hero.includes('<svg') && hero.includes('class="konfig"') && !hero.includes('<img '), hero);
});

test('Galerie gemischt: Küche mit bild zeigt img, Küche ohne bild zeigt svg', () => {
  const s = mitFotos();
  const teile = galerieTeil(renderSeite(s, basis)).split('<article').slice(1);
  assert.equal(teile.length, s.kuechen.length);
  assert.ok(teile[0].includes('<img ') && teile[0].includes('loading="lazy"') && !teile[0].includes('<svg'), teile[0]);
  assert.ok(teile[0].includes(`alt="${s.kuechen[0].alt}"`), teile[0]);
  assert.ok(teile[1].includes('<svg') && !teile[1].includes('<img '), teile[1]);
});

test('Bildpfade: Demo img/, Startseite ../img/, Ortsseite ../../img/', () => {
  const s = mitFotos();
  assert.ok(renderSeite(s, basis).includes('src="img/elbtal/hero-1280.webp"'));
  assert.ok(renderSeite(s, { ...basis, routen: pfadRouten(0) }).includes('src="../img/elbtal/hero-1280.webp"'));
  assert.ok(renderSeite(s, { ...basis, ort: s.nachbarorte[0], routen: pfadRouten(1) }).includes('src="../../img/elbtal/salbei-1280.webp"'));
});

test('Skip-Link: führt zum Hero, Ziel hat dieselbe ID und ist fokussierbar', () => {
  const html = renderSeite(elbtal(), basis);
  const ziel = html.match(/class="skip-link"[^>]*data-scroll="([^"]+)"/)?.[1];
  assert.ok(ziel, 'Skip-Link fehlt');
  assert.match(html, new RegExp(`<section class="hero[^"]*" id="${ziel}" tabindex="-1"`));
});
