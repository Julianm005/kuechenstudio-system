// Tests: optionale lokale KI (Ollama). Es gibt nie eine echte Netzanfrage; fetch wird ersetzt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bereinige, findeOllama, interpretiereKI, kiGewuenscht, systemPrompt } from '../js/concierge/ki.js';
import { parseDatum } from '../js/zeit.js';

const lies = (pfad) => JSON.parse(fs.readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const schema = lies('../data/studio.schema.json');
const daten = lies('../data/kuechenwerk-elbtal.json');
const heute = parseDatum('2026-12-01');

const mitFetch = async (fake, fn) => {
  const alt = globalThis.fetch;
  globalThis.fetch = fake;
  try { return await fn(); } finally { globalThis.fetch = alt; }
};
const modellAntwort = (inhalt) => async () => ({ ok: true, json: async () => ({ message: { content: JSON.stringify(inhalt) } }) });

test('bereinige lässt gültige Operationen durch und entfernt unbekannte Felder', () => {
  const ops = bereinige([{ op: 'set', pfad: 'oeffnungszeiten.sa', wert: ['10:00', '13:00'], erfunden: 1 }], schema);
  assert.deepEqual(ops, [{ op: 'set', pfad: 'oeffnungszeiten.sa', wert: ['10:00', '13:00'] }]);
  assert.ok(bereinige([{ op: 'add', liste: 'marken', eintrag: 'Gaggenau' }, { op: 'remove', liste: 'faq', position: 0 }], schema));
});

test('bereinige verwirft alles Unerlaubte', () => {
  assert.equal(bereinige([{ op: 'update', liste: 'aktionen', id: 'a1', felder: {} }], schema), null);
  assert.equal(bereinige([{ op: 'set', pfad: 'theme', wert: 'atelier' }], schema), null);
  assert.equal(bereinige([{ op: 'set', pfad: 'hero.titel', wert: 'x' }], schema), null);
  assert.equal(bereinige(Array.from({ length: 9 }, () => ({ op: 'set', pfad: 'slogan', wert: 'x' })), schema), null);
  assert.equal(bereinige('quatsch', schema), null);
  assert.equal(bereinige([], schema), null);
});

test('systemPrompt nennt Datum und Einträge mit Position', () => {
  const p = systemPrompt(daten, heute);
  assert.match(p, /2026-12-01/);
  const i = daten.aktionen.findIndex((a) => a.titel.includes('Winter'));
  assert.ok(p.includes(`aktionen[${i}]`));
  assert.ok(p.includes(daten.aktionen[i].titel));
});

test('kiGewuenscht ist ohne Browser-Adresse falsch, findeOllama fragt dann nichts an', async () => {
  assert.equal(kiGewuenscht(), false);
  let angefragt = false;
  const modelle = await mitFetch(async () => { angefragt = true; return { ok: true, json: async () => ({ models: [] }) }; }, findeOllama);
  assert.deepEqual(modelle, []);
  assert.equal(angefragt, false);
});

test('interpretiereKI: Rückfrage, gültige Operationen, Unsinn, Fehler', async () => {
  const frage = await mitFetch(modellAntwort({ rueckfrage: 'Welcher Tag?' }), () => interpretiereKI('x', daten, heute, 'm', [], schema));
  assert.deepEqual(frage, { antwort: 'Welcher Tag?' });

  const op = { op: 'set', pfad: 'oeffnungszeiten.sa', wert: ['10:00', '13:00'] };
  const ok = await mitFetch(modellAntwort({ ops: [op], antwort: 'Erfundenes Datum 1999' }), () => interpretiereKI('x', daten, heute, 'm', [], schema));
  assert.deepEqual(ok.ops, [op]);
  assert.match(ok.antwort, /^Ich habe Folgendes vorbereitet: .*Samstag/);
  assert.doesNotMatch(ok.antwort, /1999/);

  const unsinn = await mitFetch(modellAntwort({ ops: [{ op: 'set', pfad: 'theme', wert: 'x' }] }), () => interpretiereKI('x', daten, heute, 'm', [], schema));
  assert.equal(unsinn, null);
  const kaputt = await mitFetch(async () => ({ ok: true, json: async () => ({ message: { content: 'kein json' } }) }), () => interpretiereKI('x', daten, heute, 'm', [], schema));
  assert.equal(kaputt, null);
  const wirft = await mitFetch(async () => { throw new Error('offline'); }, () => interpretiereKI('x', daten, heute, 'm', [], schema));
  assert.equal(wirft, null);
});
