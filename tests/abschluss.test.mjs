import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beschreibeAlle, fuegeOpHinzu, pruefeEntwurf } from '../js/aenderung.js';
import { renderSeite } from '../js/render.js';
import { parseDatum, schliessHinweis } from '../js/zeit.js';

const lese = (pfad) => JSON.parse(readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const elbtal = () => lese('../data/kuechenwerk-elbtal.json');
const schema = lese('../data/studio.schema.json');
const heute = parseDatum('2026-12-07');
const basis = { theme: 'modern', heute, minuten: null };

test('Typische Website: Banner nennt so viele Probleme, wie markiert sind', () => {
  for (const orte of [elbtal().nachbarorte, []]) {
    const html = renderSeite({ ...elbtal(), nachbarorte: orte }, { ...basis, typisch: true });
    const markiert = html.split('class="demo-warnung"').length - 1;
    assert.match(html, new RegExp(`Hier sind es <strong>${markiert}</strong>`));
  }
});

test('Ohne Nachbarorte gibt es keinen leeren Abschnitt', () => {
  assert.ok(!renderSeite({ ...elbtal(), nachbarorte: [] }, basis).includes('class="orte"'));
});

test('„Beratung vereinbaren“ führt zum Terminformular, nicht zum Anruf', () => {
  const html = renderSeite(elbtal(), basis);
  const links = [...html.matchAll(/<a ([^>]*)>Beratung vereinbaren<\/a>/g)].map((m) => m[1]);
  assert.equal(links.length, 2);
  for (const attribute of links) assert.ok(attribute.includes('kuechenwerk-elbtal-termin'), attribute);
});

test('Eintägige Schließzeit heißt „am“, nicht „vom … bis …“', () => {
  const s = { ...elbtal(), bundesland: undefined, schliesstage: [{ von: '2026-12-15', bis: '2026-12-15', grund: 'Inventur' }] };
  assert.equal(schliessHinweis(s, heute), 'Bitte beachten: Inventur am 15.12.');
});

test('Änderungen nennen Zeiträume und deutsche Feldnamen', () => {
  const zeilen = beschreibeAlle([
    { op: 'add', liste: 'schliesstage', eintrag: { von: '2027-01-20', bis: '2027-01-20', grund: 'Inventur' } },
    { op: 'set', pfad: 'kontakt.strasse', wert: 'Elbweg 3' },
    { op: 'set', pfad: 'slogan', wert: 'Neu' },
  ], elbtal());
  assert.equal(zeilen[0], 'Neu: Schließzeitraum „Inventur“ (am 20.01.2027)');
  assert.match(zeilen[1], /^Straße:/);
  assert.match(zeilen[2], /^Slogan:/);
});

test('Leerer Aktionstitel lässt sich nicht freigeben', () => {
  const ergebnis = pruefeEntwurf(elbtal(), [{ op: 'set', pfad: 'aktionen.0.titel', wert: '  ' }], heute, schema);
  assert.ok(JSON.stringify(ergebnis).includes('Jede Aktion braucht einen Titel.'));
});

test('Hinzugefügtes wieder entfernen hinterlässt keine Änderung', () => {
  const studio = elbtal();
  const stelle = studio.aktionen.length;
  let ops = fuegeOpHinzu(studio, [], { op: 'add', liste: 'aktionen', eintrag: { ...studio.aktionen[0], titel: 'Neu' } });
  ops = fuegeOpHinzu(studio, ops, { op: 'set', pfad: `aktionen.${stelle}.titel`, wert: 'Anders' });
  ops = fuegeOpHinzu(studio, ops, { op: 'set', pfad: 'slogan', wert: 'Bleibt' });
  ops = fuegeOpHinzu(studio, ops, { op: 'remove', liste: 'aktionen', position: stelle });
  assert.deepEqual(ops, [{ op: 'set', pfad: 'slogan', wert: 'Bleibt' }]);
  const alt = fuegeOpHinzu(studio, [], { op: 'remove', liste: 'aktionen', position: 0 });
  assert.equal(alt.length, 1);
});
