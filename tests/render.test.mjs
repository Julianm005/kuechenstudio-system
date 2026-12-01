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
