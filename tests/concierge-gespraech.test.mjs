// Tests: Gespräch des Concierge-Chats (Rückfragen, Korrektur, Prüfung, Entwurf).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { neuesGespraech, verarbeite } from '../js/concierge/gespraech.js';
import { szenarien } from '../js/concierge/texte.js';
import { wendeOpsAn } from '../js/aenderung.js';
import { parseDatum } from '../js/zeit.js';

const lies = (pfad) => JSON.parse(fs.readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const schema = lies('../data/studio.schema.json');
const live = lies('../data/kuechenwerk-elbtal.json');
const heute = parseDatum('2026-12-01');
const kontext = (ops = [], extra = {}) => ({ live, ops, undoVon: null, heute, schema, ...extra });
const editorOp = { op: 'set', pfad: 'kontakt.telefon', wert: '03521 111 22' };

test('Wunsch landet als Entwurf', () => {
  const r = verarbeite(neuesGespraech(), 'Montags nur noch bis 17 Uhr', kontext());
  assert.equal(r.entwurf.length, 1);
  assert.equal(r.entwurf[0].op, 'set');
  assert.match(r.antwort, /Passt das so\?$/);
});

test('Zwei Wünsche, Indexverschiebung: der zweite trifft die richtige Aktion', () => {
  const eins = verarbeite(neuesGespraech(), 'Lösch die Aktion Abverkauf', kontext());
  const zwei = verarbeite(eins.g, 'Lösch die Aktion Winter', kontext(eins.entwurf));
  const stand = wendeOpsAn(live, zwei.entwurf).daten;
  const geloescht = /Abverkauf|Winter/;
  assert.deepEqual(stand.aktionen.map((a) => a.titel), live.aktionen.map((a) => a.titel).filter((t) => !geloescht.test(t)));
});

test('Rückfrage verfällt, wenn sich der Entwurf geändert hat', () => {
  const frage = verarbeite(neuesGespraech(), 'Neue Aktion: Küchenberatung gratis', kontext());
  assert.equal(frage.entwurf, null);
  const spaeter = verarbeite(frage.g, '4 Wochen', kontext([editorOp]));
  assert.equal(spaeter.entwurf, null);
  assert.match(spaeter.antwort, /inzwischen geändert/);
  const ok = verarbeite(frage.g, '4 Wochen', kontext());
  assert.equal(ok.entwurf.at(-1).eintrag.gueltigBis, '2026-12-29');
});

test('Korrektur ersetzt den letzten Wunsch, Editor-Änderung bleibt', () => {
  const eins = verarbeite(neuesGespraech(), 'Samstags nur bis 13 Uhr', kontext([editorOp]));
  assert.deepEqual(eins.entwurf.map((o) => o.pfad), ['kontakt.telefon', 'oeffnungszeiten.sa']);
  const zwei = verarbeite(eins.g, 'mach 13:30', kontext(eins.entwurf));
  assert.deepEqual(zwei.entwurf, [editorOp, { op: 'set', pfad: 'oeffnungszeiten.sa', wert: ['10:00', '13:30'] }]);
});

test('Korrektur gilt nur direkt nach dem Wunsch', () => {
  const eins = verarbeite(neuesGespraech(), 'Samstags nur bis 13 Uhr', kontext());
  const zwei = verarbeite(eins.g, 'mach 13:30', kontext([...eins.entwurf, editorOp]));
  assert.equal(zwei.entwurf, null);
  assert.match(zwei.antwort, /nicht verstanden/);
});

test('doch nicht nimmt den letzten Wunsch heraus', () => {
  const eins = verarbeite(neuesGespraech(), 'Samstags nur bis 13 Uhr', kontext([editorOp]));
  const zwei = verarbeite(eins.g, 'doch nicht', kontext(eins.entwurf));
  assert.deepEqual(zwei.entwurf, [editorOp]);
});

test('Ohne neue Wirkung bleibt der Entwurf unverändert', () => {
  const r = verarbeite(neuesGespraech(), 'Montags nur noch bis 18 Uhr', kontext());
  assert.equal(r.entwurf, null);
  assert.match(r.antwort, /steht schon/);
});

test('Außerhalb des Umfangs, leer, zu lang', () => {
  for (const text of ['Mach die Seite rot', 'Neue Kundenstimme: toll', 'Ändere den Seitentitel', 'Lösch die Küche Salbei']) {
    const r = verarbeite(neuesGespraech(), text, kontext());
    assert.equal(r.entwurf, null, text);
    assert.match(r.antwort, /ändere ich nicht selbst/, text);
  }
  const leer = verarbeite(neuesGespraech(), '   ', kontext());
  assert.equal(leer.entwurf, null);
  const kauderwelsch = verarbeite(neuesGespraech(), 'blub '.repeat(120), kontext());
  assert.equal(kauderwelsch.entwurf, null);
  assert.match(kauderwelsch.antwort, /höchstens 500/);
  const unbekannt = verarbeite(neuesGespraech(), 'Wie wird das Wetter?', kontext());
  assert.equal(unbekannt.entwurf, null);
  assert.match(unbekannt.antwort, /nicht verstanden/);
  assert.ok(unbekannt.chips.length > 0);
});

test('Prüfung sperrt: Fehler wird genannt, Entwurf bleibt', () => {
  const vorgabe = { ops: [{ op: 'set', pfad: 'kontakt.telefon', wert: 5 }], antwort: 'x' };
  const r = verarbeite(neuesGespraech(), 'egal', kontext([editorOp]), vorgabe);
  assert.equal(r.entwurf, null);
  assert.match(r.antwort, /^Das kann ich so nicht übernehmen/);
});

test('Pfade außerhalb der Liste und offene Rücknahme', () => {
  const theme = verarbeite(neuesGespraech(), 'egal', kontext(), { ops: [{ op: 'set', pfad: 'theme', wert: 'atelier' }], antwort: 'x' });
  assert.equal(theme.entwurf, null);
  assert.match(theme.antwort, /ändere ich nicht selbst/);
  const rueck = verarbeite(neuesGespraech(), 'Montags nur noch bis 17 Uhr', kontext([], { undoVon: 'v1' }));
  assert.equal(rueck.entwurf, null);
  assert.match(rueck.antwort, /Rücknahme/);
});

test('Beispiele laufen für alle Studios in einen Entwurf oder eine Rückfrage', () => {
  for (const id of ['kuechenwerk-elbtal', 'landhaus-moritzburg', 'atelier-kochraum']) {
    const studio = lies(`../data/${id}.json`);
    const liste = szenarien(studio);
    assert.ok(liste.length >= 5);
    for (const s of liste) {
      const r = verarbeite(neuesGespraech(), s.text, { live: studio, ops: [], undoVon: null, heute, schema });
      assert.ok(r.entwurf !== null || r.chips.length > 0, `${id}: ${s.text} → ${r.antwort}`);
      assert.doesNotMatch(r.antwort, /nicht verstanden/, `${id}: ${s.text}`);
    }
  }
});
