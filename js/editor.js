// editor.js – Live-Editor: Formular für die wichtigsten Felder eines Studios.
// Das Modul kennt nur die Daten (Formular erzeugen, Eingaben in Operationen umwandeln). Es ändert nichts selbst.
// Entwurf, Ereignisse, Panel und Neu-Rendern der Seite liegen in app.js.

import { esc } from './render.js';
import { isoDatum, tagPlusN } from './zeit.js';
import { TAGNAMEN, wendeOpsAn, zusammenhang } from './aenderung.js';

const TAGE = Object.entries(TAGNAMEN);
const STILE = { grifflos: 'Grifflos', landhaus: 'Landhaus', insel: 'Insel' };

/** Aus „Großenhain“ wird „grossenhain“; Doppelte bekommen eine Nummer. */
export function slugFuer(name, vorhandene) {
  const basis = name.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ort';
  let slug = basis;
  let n = 2;
  while (vorhandene.includes(slug)) {
    slug = `${basis}-${n}`;
    n += 1;
  }
  return slug;
}

// ---------- Eingaben in Operationen umwandeln ----------
// Nichts hier verändert das Studio: Der Editor liefert nur Operationen, die app.js in den Entwurf legt.

/**
 * Wandelt eine Eingabe in Operationen um, wenn der Wert gültig ist.
 * @returns {{ok: boolean, meldung: string, ops: object[]}}
 */
export function leseEingabe(studio, pfad, rohwert) {
  const teile = pfad.split('.');
  const nein = (meldung) => ({ ok: false, meldung, ops: [] });
  let wert = rohwert;

  if (teile[0] === 'nachbarorte' && teile[2] === 'km') {
    wert = Number(rohwert);
    if (rohwert === '' || !Number.isFinite(wert) || wert < 0) return nein('Bitte eine Entfernung in Kilometern angeben.');
  }
  if (['gueltigAb', 'gueltigBis', 'von', 'bis'].includes(teile[2]) && !/^\d{4}-\d{2}-\d{2}$/.test(rohwert)) {
    return nein('Bitte ein vollständiges Datum wählen.');
  }
  if (teile[0] === 'oeffnungszeiten' && !/^\d{2}:\d{2}$/.test(rohwert)) return nein('Bitte eine Uhrzeit wählen.');

  const ops = [{ op: 'set', pfad, wert }];
  if (teile[0] === 'nachbarorte' && teile[2] === 'name') {
    const andere = studio.nachbarorte.filter((_, i) => i !== Number(teile[1])).map((o) => o.slug);
    ops.push({ op: 'set', pfad: `nachbarorte.${teile[1]}.slug`, wert: slugFuer(wert, andere) });
  }

  let kopie;
  try {
    kopie = wendeOpsAn(studio, ops).daten;
  } catch {
    return nein('Dieses Feld kann nicht geändert werden.');
  }
  const gruppe = teile.slice(0, 2).join('.');
  const fund = zusammenhang(kopie).find((z) => z.pfad === gruppe);
  if (fund) return nein(fund.text);
  return { ok: true, meldung: '', ops };
}

/** Wochentag als geöffnet (10–18 Uhr) oder geschlossen markieren. */
export function opsFuerTag(studio, tag, offen) {
  return [{ op: 'set', pfad: `oeffnungszeiten.${tag}`, wert: offen ? ['10:00', '18:00'] : null }];
}

/**
 * Hinzufügen und Entfernen von Listeneinträgen als Operationen.
 * @returns {{ops: object[], fokus: string}}  fokus: Feld, das danach den Fokus bekommen soll
 */
export function opsFuerListe(studio, aktion, datum) {
  const [art, indexText] = aktion.split(':');
  const position = Number(indexText);
  switch (art) {
    case 'aktion-neu':
      return {
        ops: [{
          op: 'add',
          liste: 'aktionen',
          position: studio.aktionen.length,
          eintrag: {
            titel: 'Neue Aktion',
            text: 'Hier steht der Text der Aktion.',
            gueltigAb: isoDatum(datum),
            gueltigBis: isoDatum(tagPlusN(datum, 14)),
          },
        }],
        fokus: `aktionen.${studio.aktionen.length}.titel`,
      };
    case 'aktion-weg':
      return { ops: [{ op: 'remove', liste: 'aktionen', position }], fokus: 'aktion-neu' };
    case 'pause-neu':
      return {
        ops: [{
          op: 'add',
          liste: 'schliesstage',
          position: studio.schliesstage.length,
          eintrag: { von: isoDatum(tagPlusN(datum, 10)), bis: isoDatum(tagPlusN(datum, 17)), grund: 'Betriebsferien' },
        }],
        fokus: `schliesstage.${studio.schliesstage.length}.grund`,
      };
    case 'pause-weg':
      return { ops: [{ op: 'remove', liste: 'schliesstage', position }], fokus: 'pause-neu' };
    case 'ort-neu': {
      const name = 'Neuer Ort';
      return {
        ops: [{
          op: 'add',
          liste: 'nachbarorte',
          position: studio.nachbarorte.length,
          eintrag: { name, slug: slugFuer(name, studio.nachbarorte.map((o) => o.slug)), km: 10 },
        }],
        fokus: `nachbarorte.${studio.nachbarorte.length}.name`,
      };
    }
    case 'ort-weg':
      return { ops: [{ op: 'remove', liste: 'nachbarorte', position }], fokus: 'ort-neu' };
    default:
      return { ops: [], fokus: '' };
  }
}

// ---------- Formular ----------

function feld(pfad, bezeichnung, wert, optionen = {}) {
  const { typ = 'text', klasse = '', extra = '' } = optionen;
  return `
    <label class="editor-feld ${klasse}">
      <span>${esc(bezeichnung)}</span>
      <input type="${typ}" data-pfad="${pfad}" value="${esc(wert ?? '')}" ${extra}>
      <span class="editor-fehler" data-fehler="${pfad}" role="alert"></span>
    </label>`;
}

function knopf(aktion, text, klasse = '') {
  return `<button type="button" class="editor-knopf ${klasse}" data-aktion="${aktion}">${esc(text)}</button>`;
}

/** Komplettes Formular für ein Studio. */
export function editorHtml(studio) {
  const zeiten = TAGE.map(([tag, name]) => {
    const z = studio.oeffnungszeiten[tag];
    return `
    <div class="editor-zeile editor-zeit">
      <label class="editor-offen"><input type="checkbox" data-tag="${tag}" ${z ? 'checked' : ''}> ${name}</label>
      <input type="time" data-pfad="oeffnungszeiten.${tag}.0" aria-label="${name} von" value="${z ? z[0] : ''}" ${z ? '' : 'disabled'}>
      <span aria-hidden="true">–</span>
      <input type="time" data-pfad="oeffnungszeiten.${tag}.1" aria-label="${name} bis" value="${z ? z[1] : ''}" ${z ? '' : 'disabled'}>
      <span class="editor-fehler" data-fehler="oeffnungszeiten.${tag}.1" role="alert"></span>
    </div>`;
  }).join('');

  const aktionen = studio.aktionen.map((a, i) => `
    <div class="editor-gruppe">
      ${feld(`aktionen.${i}.titel`, 'Titel', a.titel)}
      ${feld(`aktionen.${i}.text`, 'Text', a.text)}
      <div class="editor-zeile">
        ${feld(`aktionen.${i}.gueltigAb`, 'Gültig ab', a.gueltigAb, { typ: 'date' })}
        ${feld(`aktionen.${i}.gueltigBis`, 'Gültig bis', a.gueltigBis, { typ: 'date' })}
        ${knopf(`aktion-weg:${i}`, 'Entfernen', 'editor-knopf-gefahr')}
      </div>
    </div>`).join('');

  const pausen = studio.schliesstage.map((p, i) => `
    <div class="editor-gruppe">
      <div class="editor-zeile">
        ${feld(`schliesstage.${i}.von`, 'Von', p.von, { typ: 'date' })}
        ${feld(`schliesstage.${i}.bis`, 'Bis', p.bis, { typ: 'date' })}
        ${feld(`schliesstage.${i}.grund`, 'Grund', p.grund)}
        ${knopf(`pause-weg:${i}`, 'Entfernen', 'editor-knopf-gefahr')}
      </div>
    </div>`).join('');

  const kuechen = studio.kuechen.map((k, i) => `
    <div class="editor-gruppe">
      <strong>${esc(k.titel)}</strong>
      ${k.bild ? '<p class="panel-unter">Diese Küche zeigt ein Foto. Stil und Farben gibt es nur bei Küchen ohne Foto.</p>' : `
      <div class="editor-zeile">
        <label class="editor-feld"><span>Stil</span>
          <select data-pfad="kuechen.${i}.stil">
            ${Object.entries(STILE).map(([wert, text]) => `<option value="${wert}" ${k.stil === wert ? 'selected' : ''}>${text}</option>`).join('')}
          </select>
        </label>
        ${feld(`kuechen.${i}.front`, 'Front', k.front, { typ: 'color', klasse: 'editor-farbe' })}
        ${feld(`kuechen.${i}.arbeitsplatte`, 'Arbeitsplatte', k.arbeitsplatte, { typ: 'color', klasse: 'editor-farbe' })}
        ${feld(`kuechen.${i}.wand`, 'Wand', k.wand, { typ: 'color', klasse: 'editor-farbe' })}
      </div>`}
      ${feld(`kuechen.${i}.alt`, 'Alt-Text (Bildbeschreibung)', k.alt)}
    </div>`).join('');

  const orte = studio.nachbarorte.map((o, i) => `
    <div class="editor-gruppe">
      <div class="editor-zeile">
        ${feld(`nachbarorte.${i}.name`, 'Ort', o.name)}
        ${feld(`nachbarorte.${i}.km`, 'Entfernung (km)', o.km, { typ: 'number', extra: 'min="0" step="1"', klasse: 'editor-schmal' })}
        ${knopf(`ort-weg:${i}`, 'Entfernen', 'editor-knopf-gefahr')}
      </div>
      ${feld(`nachbarorte.${i}.text`, 'Text für die Ortsseite (optional)', o.text ?? '')}
    </div>`).join('');

  return `
    <fieldset class="editor-block">
      <legend>Allgemein</legend>
      ${feld('seo.titel', 'Seitentitel', studio.seo.titel)}
      ${feld('hero.titel', 'Überschrift der Startseite', studio.hero.titel)}
      <div class="editor-zeile">
        ${feld('kontakt.telefon', 'Telefon', studio.kontakt.telefon)}
        ${feld('kontakt.email', 'E-Mail', studio.kontakt.email)}
      </div>
    </fieldset>
    <fieldset class="editor-block">
      <legend>Öffnungszeiten</legend>
      ${zeiten}
    </fieldset>
    <fieldset class="editor-block">
      <legend>Aktionen</legend>
      ${aktionen}
      ${knopf('aktion-neu', '+ Aktion hinzufügen')}
    </fieldset>
    <fieldset class="editor-block">
      <legend>Schließzeiträume</legend>
      ${pausen}
      ${knopf('pause-neu', '+ Schließzeitraum hinzufügen')}
    </fieldset>
    <fieldset class="editor-block">
      <legend>Küchen</legend>
      ${kuechen}
    </fieldset>
    <fieldset class="editor-block">
      <legend>Nachbarorte</legend>
      ${orte}
      ${knopf('ort-neu', '+ Ort hinzufügen')}
    </fieldset>`;
}
