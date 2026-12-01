import test from 'node:test';
import assert from 'node:assert/strict';
import { ostersonntag, feiertageImJahr, feiertagAm } from '../js/feiertage.js';

test('Ostersonntag 2024 bis 2027', () => {
  assert.equal(ostersonntag(2024), '2024-03-31');
  assert.equal(ostersonntag(2025), '2025-04-20');
  assert.equal(ostersonntag(2026), '2026-04-05');
  assert.equal(ostersonntag(2027), '2027-03-28');
});

test('Sachsen 2026: genau 11 Feiertage in Datumsreihenfolge', () => {
  const liste = feiertageImJahr(2026, 'SN');
  assert.deepEqual(liste.map((f) => f.datum), [
    '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-14', '2026-05-25',
    '2026-10-03', '2026-10-31', '2026-11-18', '2026-12-25', '2026-12-26',
  ]);
  assert.deepEqual(liste.map((f) => f.name), [
    'Neujahr', 'Karfreitag', 'Ostermontag', 'Tag der Arbeit', 'Christi Himmelfahrt', 'Pfingstmontag',
    'Tag der Deutschen Einheit', 'Reformationstag', 'Buß- und Bettag', '1. Weihnachtstag', '2. Weihnachtstag',
  ]);
});

test('Sachsen 2027: bewegliche Feiertage', () => {
  const nach = Object.fromEntries(feiertageImJahr(2027, 'SN').map((f) => [f.name, f.datum]));
  assert.equal(nach.Karfreitag, '2027-03-26');
  assert.equal(nach.Ostermontag, '2027-03-29');
  assert.equal(nach['Christi Himmelfahrt'], '2027-05-06');
  assert.equal(nach.Pfingstmontag, '2027-05-17');
  assert.equal(nach['Buß- und Bettag'], '2027-11-17');
});

test('Buß- und Bettag 2025 ist der 19.11.', () => {
  assert.equal(feiertagAm('2025-11-19', 'SN'), 'Buß- und Bettag');
});

test('unbekanntes oder fehlendes Bundesland: keine Feiertage', () => {
  assert.deepEqual(feiertageImJahr(2026, 'XX'), []);
  assert.deepEqual(feiertageImJahr(2026, undefined), []);
  assert.equal(feiertagAm('2026-10-31', undefined), null);
});

test('feiertagAm nennt den Namen, sonst null', () => {
  assert.equal(feiertagAm('2026-10-31', 'SN'), 'Reformationstag');
  assert.equal(feiertagAm('2026-12-06', 'SN'), null);
});
