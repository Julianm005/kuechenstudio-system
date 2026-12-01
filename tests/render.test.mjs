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

