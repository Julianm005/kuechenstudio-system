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
