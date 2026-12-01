// Tests für den Verlaufsspeicher: Roundtrip, veralteter Stand, kaputte Daten, Speicherfehler.
import test from 'node:test';
import assert from 'node:assert/strict';
import { basisKennung, ladeStand, speichereStand, loescheStand } from '../js/verlauf.js';

const fakeSpeicher = () => {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};
const live = { id: 'x', seo: { titel: 'Ä' } };
const verlauf = [{ id: 'v1', text: 'Test' }];

test('Roundtrip: gespeicherter Stand wird geladen', () => {
  const s = fakeSpeicher();
  const basis = basisKennung({ a: 1 });
  assert.deepEqual(speichereStand(s, 'x', basis, live, verlauf), { ok: true });
  assert.deepEqual(ladeStand(s, 'x', basis), { live, verlauf });
  assert.ok(s.m.has('kuechenstudio-aenderungen-v1:x'));
});

test('andere Basis (neue Originaldaten) verwirft den Stand', () => {
  const s = fakeSpeicher();
  speichereStand(s, 'x', basisKennung({ a: 1 }), live, verlauf);
  assert.equal(ladeStand(s, 'x', basisKennung({ a: 2 })), null);
});

test('fehlend, kaputtes JSON und falsche Form ergeben null', () => {
  const s = fakeSpeicher();
  assert.equal(ladeStand(s, 'x', 'b'), null);
  s.setItem('kuechenstudio-aenderungen-v1:x', '{kaputt');
  assert.equal(ladeStand(s, 'x', 'b'), null);
  s.setItem('kuechenstudio-aenderungen-v1:x', JSON.stringify({ basis: 'b', live, verlauf: 'nein' }));
  assert.equal(ladeStand(s, 'x', 'b'), null);
  s.setItem('kuechenstudio-aenderungen-v1:x', JSON.stringify({ basis: 'b', live: null, verlauf: [] }));
  assert.equal(ladeStand(s, 'x', 'b'), null);
});

test('voller Speicher meldet voll, fehlender Speicher gesperrt', () => {
  const s = fakeSpeicher();
  s.setItem = () => { const e = new Error('voll'); e.name = 'QuotaExceededError'; throw e; };
  assert.deepEqual(speichereStand(s, 'x', 'b', live, verlauf), { ok: false, grund: 'voll' });
  assert.deepEqual(speichereStand(null, 'x', 'b', live, verlauf), { ok: false, grund: 'gesperrt' });
  s.setItem = () => { throw new Error('Zugriff verweigert'); };
  assert.deepEqual(speichereStand(s, 'x', 'b', live, verlauf), { ok: false, grund: 'gesperrt' });
});

test('Fehler beim Lesen ergibt null, Löschen wirft nie', () => {
  const s = fakeSpeicher();
  s.getItem = () => { throw new Error('gesperrt'); };
  assert.equal(ladeStand(s, 'x', 'b'), null);
  assert.equal(ladeStand(null, 'x', 'b'), null);
  s.removeItem = () => { throw new Error('gesperrt'); };
  assert.doesNotThrow(() => loescheStand(s, 'x'));
  assert.doesNotThrow(() => loescheStand(null, 'x'));
});

test('loescheStand entfernt den Stand', () => {
  const s = fakeSpeicher();
  speichereStand(s, 'x', 'b', live, verlauf);
  loescheStand(s, 'x');
  assert.equal(ladeStand(s, 'x', 'b'), null);
});

test('basisKennung: stabil für gleiche, anders für geänderte Daten', () => {
  assert.equal(basisKennung({ a: 1, b: [1, 2] }), basisKennung({ a: 1, b: [1, 2] }));
  assert.notEqual(basisKennung({ a: 1 }), basisKennung({ a: 2 }));
  assert.notEqual(basisKennung({ a: 'ä' }), basisKennung({ a: 'a' }));
});
