import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { baue } from '../build.mjs';

const BASIS = 'https://julianm005.github.io/kuechenstudio-system/';
const studio = (id) => JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url), 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'kuechenstudio-'));
const IDS = ['kuechenwerk-elbtal', 'landhaus-moritzburg', 'atelier-kochraum'];

test('Build schreibt Start- und Ortsseiten und die Sitemap', async () => {
  const ziel = tmp();
  const r = await baue({ ziel, datum: '2026-12-01' });
  assert.deepEqual(r.fehler, []);
  for (const id of IDS) {
    const s = studio(id);
    assert.ok(existsSync(join(ziel, id, 'index.html')), id);
    const orte = readdirSync(join(ziel, id)).filter((n) => n.startsWith('kuechenstudio-'));
    assert.equal(orte.length, s.nachbarorte.length, id);
  }
  const map = readFileSync(join(ziel, 'sitemap.xml'), 'utf8');
  assert.ok(map.includes(`${BASIS}kuechenwerk-elbtal/`));
  assert.ok(map.includes('<lastmod>2026-12-01</lastmod>'));
  assert.ok(existsSync(join(ziel, 'css/base.css')) && existsSync(join(ziel, 'js/app.js')));
});

test('Startseite: noindex, JSON-LD, h1, Inseln, keine Hash-Links', async () => {
  const ziel = tmp();
  await baue({ ziel, datum: '2026-12-01' });
  const s = studio('kuechenwerk-elbtal');
  const html = readFileSync(join(ziel, 'kuechenwerk-elbtal/index.html'), 'utf8');
  assert.ok(html.includes('<meta name="robots" content="noindex">'));
  assert.ok(html.includes('application/ld+json'));
  assert.ok(html.includes(`<h1 id="kuechenwerk-elbtal-hero-titel">${s.hero.titel}</h1>`) || html.includes(s.hero.titel));
  assert.ok(html.includes('data-insel="kopf"'));
  assert.ok(!html.includes('href="#/'));
  assert.ok(html.includes(`<link rel="canonical" href="${BASIS}kuechenwerk-elbtal/">`));
  assert.ok(html.includes('href="../css/base.css"') && html.includes('data-daten="../data/kuechenwerk-elbtal.json"'));
});

test('Ortsseite liegt eine Ebene tiefer und verweist relativ', async () => {
  const ziel = tmp();
  await baue({ ziel, datum: '2026-12-01' });
  const s = studio('kuechenwerk-elbtal');
  const html = readFileSync(join(ziel, 'kuechenwerk-elbtal', `kuechenstudio-${s.nachbarorte[0].slug}`, 'index.html'), 'utf8');
  assert.ok(html.includes('href="../../css/base.css"'));
  assert.ok(html.includes('data-tiefe="1"'));
  assert.ok(html.includes('href="../"'));
  assert.ok(html.includes(`<title>Küchenstudio für ${s.nachbarorte[0].name} | ${s.name}</title>`));
});

test('Aktionen erscheinen nur im Gültigkeitszeitraum', async () => {
  const [herbst, winter] = studio('kuechenwerk-elbtal').aktionen.map((a) => a.titel);
  const lesen = async (datum) => {
    const ziel = tmp();
    await baue({ ziel, datum });
    return readFileSync(join(ziel, 'kuechenwerk-elbtal/index.html'), 'utf8');
  };
  const letzterTag = await lesen('2026-11-15'); // Herbst-Aktion endet an diesem Tag
  assert.ok(letzterTag.includes(herbst));
  const danach = await lesen('2026-11-16');
  assert.ok(!danach.includes(herbst));
  assert.ok(danach.includes(winter));
  assert.ok(!(await lesen('2026-12-21')).includes(winter));
});

test('Schemafehler stoppt den Build, nichts wird geschrieben', async () => {
  const ziel = join(tmp(), 'aus');
  const kaputt = studio('kuechenwerk-elbtal');
  kaputt.stimmen[0].sterne = 7;
  const r = await baue({ ziel, datum: '2026-12-01', studios: [kaputt] });
  assert.ok(r.fehler.some((f) => f.includes('sterne')), r.fehler.join('\n'));
  assert.equal(existsSync(ziel), false);
});

test('Check-Fehler (leerer Alt-Text) stoppt den Build', async () => {
  const ziel = join(tmp(), 'aus');
  const kaputt = studio('kuechenwerk-elbtal');
  kaputt.kuechen[0].alt = '';
  const r = await baue({ ziel, datum: '2026-12-01', studios: [kaputt] });
  assert.ok(r.fehler.length > 0 && r.fehler.every((f) => f.includes('Check')), r.fehler.join('\n'));
  assert.equal(existsSync(ziel), false);
});

test('Studio ohne Nachbarorte stoppt den Build mit dem Check-Titel', async () => {
  const ziel = join(tmp(), 'aus');
  const kaputt = studio('kuechenwerk-elbtal');
  kaputt.nachbarorte = [];
  const r = await baue({ ziel, datum: '2026-12-01', studios: [kaputt] });
  assert.ok(r.fehler.some((f) => f.includes('Nachbarorte')), r.fehler.join('\n'));
  assert.equal(existsSync(ziel), false);
});

test('Warnungen allein stoppen den Build nicht', async () => {
  const ziel = tmp();
  const r = await baue({ ziel, datum: '2026-12-01', studios: [studio('landhaus-moritzburg')] });
  assert.equal(r.warnungen.length, 2);
  assert.deepEqual(r.fehler, []);
  assert.ok(r.seiten.length > 0);
});

test('Sonderzeichen im Studionamen bleiben im HTML und im JSON-LD harmlos', async () => {
  const ziel = tmp();
  const s = studio('kuechenwerk-elbtal');
  s.name = 'A</script><b>&"x';
  s.seo.titel = `Küchenstudio in Meißen | ${s.name}`;
  const r = await baue({ ziel, datum: '2026-12-01', studios: [s] });
  assert.deepEqual(r.fehler, [], r.fehler.join('\n'));
  const html = readFileSync(join(ziel, 'kuechenwerk-elbtal/index.html'), 'utf8');
  assert.ok(!html.includes('A</script>'));
  assert.ok(!html.includes('<b>&"x'));
});

test('ungültiges Datum bricht ab, statt Invalid Date zu bauen', async () => {
  const ziel = join(tmp(), 'aus');
  const r = await baue({ ziel, datum: '01.12.2026' });
  assert.ok(r.fehler.some((f) => f.includes('Datum')), r.fehler.join('\n'));
  assert.equal(existsSync(ziel), false);
});

test('unmögliches Datum (30. Februar) bricht ab', async () => {
  const r = await baue({ ziel: join(tmp(), 'aus'), datum: '2026-02-30' });
  assert.ok(r.fehler.some((f) => f.includes('Datum')), r.fehler.join('\n'));
});

test('doppelter Ortsslug bricht ab, statt eine Ortsseite zu überschreiben', async () => {
  const ziel = join(tmp(), 'aus');
  const s = studio('kuechenwerk-elbtal');
  s.nachbarorte[1].slug = s.nachbarorte[0].slug;
  const r = await baue({ ziel, datum: '2026-12-01', studios: [s] });
  assert.ok(r.fehler.some((f) => f.includes('Slug') && f.includes(s.nachbarorte[0].slug)), r.fehler.join('\n'));
  assert.equal(existsSync(ziel), false);
});

test('doppelte Studio-ID bricht ab', async () => {
  const r = await baue({ ziel: join(tmp(), 'aus'), datum: '2026-12-01', studios: [studio('kuechenwerk-elbtal'), studio('kuechenwerk-elbtal')] });
  assert.ok(r.fehler.some((f) => f.includes('doppelt')), r.fehler.join('\n'));
});

test('Fotos: Startseite und Ortsseite verweisen auf vorhandene Dateien, Originale fehlen in _site', async () => {
  const ziel = tmp();
  await baue({ ziel, datum: '2026-12-01' });
  for (const id of IDS) {
    const s = studio(id);
    const start = readFileSync(join(ziel, id, 'index.html'), 'utf8');
    assert.ok(start.includes(`src="../${s.hero.bild.datei}-1280.webp"`), `${id}: Hero-Bild auf der Startseite`);
    assert.ok(start.includes(`srcset="../${s.hero.bild.datei}-640.webp 640w`), id);
    const ort = readdirSync(join(ziel, id)).find((n) => n.startsWith('kuechenstudio-'));
    const ortHtml = readFileSync(join(ziel, id, ort, 'index.html'), 'utf8');
    assert.ok(ortHtml.includes(`src="../../${s.kuechen[0].bild.datei}-1280.webp"`), `${id}: Küchenbild auf der Ortsseite`);
    for (const b of [s.hero.bild, ...s.kuechen.map((k) => k.bild)]) {
      for (const breite of [640, 1280, 2000]) assert.ok(existsSync(join(ziel, `${b.datei}-${breite}.webp`)), `${b.datei}-${breite}.webp fehlt in _site`);
    }
  }
  assert.ok(!existsSync(join(ziel, 'bilder-quellen')));
});

test('gebautes JSON-LD: parsebar, image absolut, Feiertag des Bautags-Jahres drin, keine Bewertungen', async () => {
  const ziel = tmp();
  await baue({ ziel, datum: '2027-04-30' });
  const s = studio('kuechenwerk-elbtal');
  const html = readFileSync(join(ziel, 'kuechenwerk-elbtal/index.html'), 'utf8');
  const roh = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  const ld = JSON.parse(roh);
  assert.deepEqual(ld.image, [`${BASIS}${s.hero.bild.datei}-1280.webp`]);
  assert.ok(ld.specialOpeningHoursSpecification.some((p) => p.validFrom === '2027-05-06' && p.validThrough === '2027-05-06'));
  assert.ok(!roh.includes('aggregateRating') && !roh.includes('review'));
});
