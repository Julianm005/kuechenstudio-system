// Die „Nächste“-Zeile der Leiste kündigt eine kommende Änderung an: Zukunftsform statt „ist abgelaufen“.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { naechsteAenderung, parseDatum } from '../js/zeit.js';

const laden = (id) => JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'));
const IDS = ['kuechenwerk-elbtal', 'landhaus-moritzburg', 'atelier-kochraum'];

test('Elbtal: Ablauf der Winter-Aktion steht in Zukunftsform', () => {
  const n = naechsteAenderung([laden('kuechenwerk-elbtal')], parseDatum('2026-12-01'), parseDatum('2027-03-01'));
  assert.equal(n.text, '„Winter-Aktion: Arbeitsplatten-Upgrade gratis“ läuft ab und wird automatisch ausgeblendet.');
});

test('keine Ankündigung klingt nach Vergangenheit', () => {
  for (const id of IDS) {
    let tag = parseDatum('2026-01-01');
    const ende = parseDatum('2027-12-31');
    while (tag < ende) {
      const n = naechsteAenderung([laden(id)], tag, ende);
      if (!n) break;
      assert.doesNotMatch(n.text, /ist abgelaufen|wurde automatisch|wurde ausgeblendet/, `${id} ${n.datum.toISOString()}: ${n.text}`);
      tag = n.datum;
    }
  }
});
