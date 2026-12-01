import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pruefe } from '../js/check.js';
import { parseDatum } from '../js/zeit.js';

const IDS = ['kuechenwerk-elbtal', 'landhaus-moritzburg', 'atelier-kochraum'];
const lade = (id) => JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'));
const heute = parseDatum('2026-12-01');
const check = (studio, id) => pruefe(studio, heute).ergebnisse.find((e) => e.id === id);

// ---------- Platzhalter ----------

test('Platzhalter: jedes Muster löst eine Warnung aus', () => {
  const faelle = [
    ['TODO nachtragen', 'slogan'],
    ['lorem ipsum dolor', 'slogan'],
    ['[Adresse wird ergänzt]', 'slogan'],
    ['Musterstraße 1', 'kontakt.strasse'],
    ['Musterstrasse 1', 'kontakt.strasse'],
    ['00000', 'kontakt.plz'],
  ];
  for (const [text, pfad] of faelle) {
    const s = lade('kuechenwerk-elbtal');
    if (pfad === 'slogan') s.slogan = text;
    else s.kontakt[pfad.split('.')[1]] = text;
    const e = check(s, 'platzhalter');
    assert.equal(e.status, 'warnung', text);
    assert.equal(e.ziel, pfad, text);
  }
});

test('Platzhalter: die drei mitgelieferten Studios sind sauber (Atelier „Musterplatz 8“ trifft nicht)', () => {
  for (const id of IDS) assert.equal(check(lade(id), 'platzhalter').status, 'ok', id);
});

test('Platzhalter: kein Treffer bei längeren Zahlen und Teilwörtern', () => {
  const s = lade('kuechenwerk-elbtal');
  s.slogan = 'Seit 100000 Küchen, Mustergültig und Todolisten';
  assert.equal(check(s, 'platzhalter').status, 'ok');
});

test('Platzhalter: mehrere Felder nennen den ersten Pfad und „weitere“', () => {
  const s = lade('kuechenwerk-elbtal');
  s.kontakt.strasse = 'Musterstraße 1';
  s.kontakt.plz = '00000';
  const e = check(s, 'platzhalter');
  assert.equal(e.ziel, 'kontakt.strasse');
  assert.ok(e.text.includes('1 weitere'), e.text);
});

test('Platzhalter: die „+ Studio“-Vorlage (Musterstraße 1, 00000) warnt mit Pfad', () => {
  const s = lade('kuechenwerk-elbtal');
  s.kontakt = { strasse: 'Musterstraße 1', plz: '00000', ort: 'Testort', telefon: '0123 4567000', email: 'info@x.example' };
  const e = check(s, 'platzhalter');
  assert.equal(e.status, 'warnung');
  assert.equal(e.ziel, 'kontakt.strasse');
});

// ---------- Kontrast der Akzentfarbe ----------

import { kontrastVerhaeltnis } from '../js/render.js';
import { THEME_FARBEN } from '../js/check.js';

test('Kontrast: die drei mitgelieferten Studios sind in Ordnung und nennen das Verhältnis', () => {
  for (const id of IDS) {
    const e = check(lade(id), 'kontrast');
    assert.equal(e.status, 'ok', id);
    assert.match(e.text, /\d,\d:1/, e.text);
  }
});

test('Kontrast: hellgrauer Akzent auf hellem Theme warnt mit Verhältnis', () => {
  const s = lade('kuechenwerk-elbtal');
  s.akzent = '#dddddd';
  const e = check(s, 'kontrast');
  assert.equal(e.status, 'warnung');
  assert.match(e.text, /nur \d,\d:1/, e.text);
  assert.ok(e.text.includes('4,5:1'), e.text);
});

test('Kontrast: ohne oder mit ungültigem akzent und bei unbekanntem Theme ok, ohne Fehler', () => {
  for (const aendere of [(s) => delete s.akzent, (s) => { s.akzent = 'rot'; }, (s) => { s.theme = 'neu'; }]) {
    const s = lade('kuechenwerk-elbtal');
    aendere(s);
    assert.equal(check(s, 'kontrast').status, 'ok');
  }
});

test('THEME_FARBEN stimmt mit --bg und --surface der Theme-Dateien überein', () => {
  for (const name of Object.keys(THEME_FARBEN)) {
    const css = readFileSync(new URL(`../css/themes/${name}.css`, import.meta.url), 'utf8');
    for (const token of ['bg', 'surface']) {
      const m = css.match(new RegExp(`--${token}:\\s*(#[0-9a-fA-F]{6})`));
      assert.equal(THEME_FARBEN[name][token].toLowerCase(), m[1].toLowerCase(), `${name} --${token}`);
    }
  }
  assert.deepEqual(Object.keys(THEME_FARBEN).sort(), ['atelier', 'landhaus', 'modern']);
  assert.ok(kontrastVerhaeltnis('#000000', THEME_FARBEN.modern.bg) > 4.5);
});

test('Platzhalter: Hex-Farbwerte wie #a00000 sind keine Platzhalter', () => {
  const s = lade('kuechenwerk-elbtal');
  s.kuechen[0].front = '#a00000';
  assert.equal(check(s, 'platzhalter').status, 'ok');
});
