import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validiere } from '../js/schema.js';

const lies = (pfad) => JSON.parse(readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const schema = lies('../data/studio.schema.json');
const IDS = ['kuechenwerk-elbtal', 'landhaus-moritzburg', 'atelier-kochraum'];
const elbtal = () => lies('../data/kuechenwerk-elbtal.json');

test('alle drei Studios sind gültig', () => {
  for (const id of IDS) {
    assert.deepEqual(validiere(lies(`../data/${id}.json`), schema), [], id);
  }
});

test('Sterne über 5 werden gemeldet', () => {
  const d = elbtal();
  d.stimmen[0].sterne = 7;
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('stimmen[0].sterne') && z.includes('höchstens 5')), fehler.join('\n'));
});

test('fehlendes Pflichtfeld wird gemeldet', () => {
  const d = elbtal();
  delete d.kuechen[0].alt;
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('kuechen[0].alt') && z.includes('Pflichtfeld')), fehler.join('\n'));
});

test('unbekanntes Feld wird gemeldet', () => {
  const d = elbtal();
  d.kontakt.fax = '1';
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('kontakt.fax') && z.includes('unbekannt')), fehler.join('\n'));
});

test('falsches Datumsformat wird gemeldet', () => {
  const d = elbtal();
  d.aktionen[0].gueltigBis = '15.11.2026';
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('aktionen[0].gueltigBis')), fehler.join('\n'));
});

test('geschlossener Tag darf null sein', () => {
  const d = elbtal();
  d.oeffnungszeiten.so = null;
  assert.deepEqual(validiere(d, schema), []);
});

test('Wurzel mit falschem Typ wird als (Wurzel) gemeldet', () => {
  const fehler = validiere([], schema);
  assert.ok(fehler[0].startsWith('(Wurzel):'), fehler.join('\n'));
});

test('unbekanntes Schema-Schlüsselwort wirft', () => {
  assert.throws(() => validiere({}, { format: 'email' }));
});

test('leere Küchenliste wird gemeldet (der Hero braucht eine Küche)', () => {
  const d = elbtal();
  d.kuechen = [];
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('kuechen') && z.includes('mindestens 1')), fehler.join('\n'));
});

test('unmögliches Datum wird gemeldet, nicht still umgerollt', () => {
  const d = elbtal();
  d.aktionen[0].gueltigBis = '2026-13-45';
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('aktionen[0].gueltigBis')), fehler.join('\n'));
});

test('geerbte Objekt-Schlüssel gelten als unbekannte Felder', () => {
  const d = JSON.parse(JSON.stringify(elbtal()).replace('{"id"', '{"constructor":"x","id"'));
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('constructor') && z.includes('unbekannt')), fehler.join('\n'));
});

// Phase 7: Fotos (hero.bild, kuechen[].bild)
const mitFotos = () => {
  const d = elbtal();
  d.hero.bild = { datei: 'img/elbtal/hero', credit: 'Fotografin, Unsplash', alt: 'Helle Küche mit Esstisch' };
  d.kuechen[0].bild = { datei: 'img/elbtal/salbei', credit: 'Fotograf, Unsplash' };
  return d;
};

test('Foto im Hero und in einer Küche ist gültig', () => {
  assert.deepEqual(validiere(mitFotos(), schema), []);
});

test('bild ohne credit wird abgelehnt', () => {
  const d = mitFotos();
  delete d.kuechen[0].bild.credit;
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('kuechen[0].bild.credit') && z.includes('Pflichtfeld')), fehler.join('\n'));
});

test('credit nur aus Leerzeichen wird abgelehnt', () => {
  const d = mitFotos();
  d.kuechen[0].bild.credit = '   ';
  assert.ok(validiere(d, schema).some((z) => z.includes('kuechen[0].bild.credit')));
});

test('hero.bild ohne alt wird abgelehnt', () => {
  const d = mitFotos();
  delete d.hero.bild.alt;
  const fehler = validiere(d, schema);
  assert.ok(fehler.some((z) => z.includes('hero.bild.alt') && z.includes('Pflichtfeld')), fehler.join('\n'));
});

test('datei mit .., Endung oder Protokoll wird abgelehnt', () => {
  for (const datei of ['img/../geheim', 'img/elbtal/hero.webp', 'https://example.test/hero', '/img/elbtal/hero', 'bilder/elbtal/hero']) {
    const d = mitFotos();
    d.kuechen[0].bild.datei = datei;
    assert.ok(validiere(d, schema).some((z) => z.includes('kuechen[0].bild.datei')), datei);
  }
});

test('unbekanntes Feld in bild wird abgelehnt', () => {
  const d = mitFotos();
  d.kuechen[0].bild.url = 'x';
  assert.ok(validiere(d, schema).some((z) => z.includes('kuechen[0].bild')));
});

test('bundesland SN ist gültig, BY nicht, fehlendes Feld bleibt gültig', () => {
  const d = elbtal();
  d.bundesland = 'SN';
  assert.deepEqual(validiere(d, schema), []);
  d.bundesland = 'BY';
  assert.ok(validiere(d, schema).some((z) => z.includes('bundesland')));
  delete d.bundesland;
  assert.deepEqual(validiere(d, schema), []);
});

test('alle mitgelieferten Studios haben bundesland SN', () => {
  for (const id of IDS) assert.equal(lies(`../data/${id}.json`).bundesland, 'SN', id);
});
