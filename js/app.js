// Einstiegspunkt: lädt die Studio-Daten, hält den Zustand (URL-Hash + Ansicht + simuliertes Datum),
// baut die Demo-Leiste und die Seitenpanels.
// Neues Studio anlegen: JSON-Datei in data/ ablegen und die ID in js/studios.js eintragen.

import { esc, renderSeite, seitenAttribute } from './render.js';
import {
  isoDatum, parseDatum, tagPlusN, tageZwischen, aenderungen, zeitraumAllerStudios, naechsteAenderung, kurzDatum,
} from './zeit.js';
import { spurenHtml, tageImBereich } from './zeitstrahl.js';
import { zeigeMeldungen } from './meldungen.js';
import { sucheVorschauHtml } from './suche.js';
import { passeUeberschriftenAn, beobachteBreite } from './passend.js';
import { verbindeWebsite } from './website.js';
import { entferneFotos } from './bild.js';
import { erzeugeJsonLd, setzeJsonLd } from './jsonld.js';
import { STUDIO_IDS, THEMES } from './studios.js';
import { validiere } from './schema.js';
import { pruefe, STATUS_ZEICHEN } from './check.js';
import {
  editorHtml, leseEingabe, opsFuerTag, opsFuerListe, slugFuer,
} from './editor.js';
import {
  bereichFuer, fuegeOpHinzu, pruefeEntwurf, gleich, beschreibeAlle, abschnitteVon, kannUmkehren, baueRuecknahme, mischeUrheber,
} from './aenderung.js';
import { basisKennung, ladeStand, speichereStand, loescheStand } from './verlauf.js';
import { baueChatPanel } from './concierge/panel.js?v=2'; // ?v: erzwingt neu laden (alte Fassung baute den Hinweistext doppelt)
import { neuesGespraech, verarbeite as spricht } from './concierge/gespraech.js';
import { szenarien, TEXTE } from './concierge/texte.js';
import { findeOllama, interpretiereKI } from './concierge/ki.js';

const ANSICHTEN = { desktop: 'Desktop', handy: 'Handy', alle: 'Alle Studios' };

const studios = new Map(); // freigegebener Stand („live“): ändert sich nur durch Freigeben, die Dateien in data/ bleiben unberührt
const originale = new Map(); // unveränderte Kopien zum Zurücksetzen
const entwuerfe = new Map(); // Studio → {ops, undoVon, urheber}: gesammelte Änderungen, noch nicht freigegeben
const PANELS = ['check', 'daten', 'editor', 'chat', 'aenderungen', 'neu'];
const buehne = document.getElementById('buehne');
const website = document.getElementById('website');
const einzelRahmen = document.getElementById('geraet-einzeln');
const vorherSpalte = document.getElementById('spalte-vorher');
const vorherSeite = document.getElementById('website-vorher');
const nachherEtikett = document.getElementById('etikett-nachher');
const alleStudios = document.getElementById('alle-studios');
const leiste = document.getElementById('demo-leiste');
const panels = document.getElementById('demo-panels');

let schema; // Versprechen des Schemas, einmal geladen, gilt für alle Studios
let schemaObjekt = null; // dasselbe Schema, sobald geladen (für die Prüfung des Entwurfs)

/** Lädt ein Studio und prüft die Form gegen data/studio.schema.json. Bei Fehlern kommt eine verständliche Meldung statt halber Seiten. */
async function ladeStudio(id) {
  const antwort = await fetch(`data/${id}.json`);
  if (!antwort.ok) throw new Error(`Studio „${id}“ konnte nicht geladen werden.`);
  const daten = await antwort.json();
  schema ??= ladeSchema(); // Versprechen merken, damit parallele Aufrufe nicht dreimal laden
  const fehler = validiere(daten, await schema);
  if (fehler.length) {
    const meldung = new Error(`Die Daten von „${id}“ sind fehlerhaft:\n${fehler.slice(0, 3).join('\n')}`);
    meldung.datenfehler = true;
    throw meldung;
  }
  return daten;
}

async function ladeSchema() {
  const antwort = await fetch('data/studio.schema.json');
  if (!antwort.ok) throw new Error('Das Schema der Studiodaten konnte nicht geladen werden.');
  return antwort.json();
}

/** Echtes Datum (lokale Mitternacht). Zusammen mit minutenJetzt() die einzige Stelle, an der die Uhr gelesen wird. */
function echtesHeute() {
  const jetzt = new Date();
  return new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
}

/** Echte Uhrzeit als Minuten seit Mitternacht. */
function minutenJetzt() {
  const jetzt = new Date();
  return jetzt.getHours() * 60 + jetzt.getMinutes();
}

// Simuliertes Datum: bestimmt Aktionen, Öffnungsstatus und Schließtage. Die Uhrzeit bleibt echt.
let simuliertesDatum = echtesHeute();
let ansicht = 'desktop';
let typisch = false; // Ansicht „Typische Website“: dieselben Daten ohne Selbstpflege
let gerendertesDatum = simuliertesDatum; // Datum der zuletzt gezeigten Seite (für die Meldungen)
let strahlTimer = null; // läuft der Zeitraffer?
let offenesPanel = null; // 'check' | 'daten' | 'editor' | 'aenderungen' | 'neu' | null
let editorStudioId = null; // für welches Studio ist das Editor-Formular gebaut?
const letztePunkte = new Map(); // Studio → Punkte des letzten Qualitäts-Checks (für die Meldung „9/11 → 10/11“)
const letzteMeldung = new Map(); // Bereich → Zeitpunkt, damit Meldungen nicht bei jedem Tastendruck erscheinen
const DATEN_TABS = ['studio', 'jsonld', 'suche'];
let datenTab = 'studio'; // 'studio' | 'jsonld' | 'suche'
const datenTexte = { studio: '', jsonld: '' };
let vorschauModus = 'nachher'; // 'vorher' (live) | 'nachher' (Entwurf) | 'beide'

// ---------- Entwurf ----------

const ohneEntwurf = (live) => ({
  ops: [], daten: live, angewendet: [], funde: [], checks: null, checksVorher: null, gesperrt: true, leer: true,
});
const entwurfCache = new Map(); // Studio → {ops, live, tag, stand}: gleicher Entwurf, Stand und Tag brauchen keine neue Prüfung

/**
 * Geprüfter Entwurf eines Studios gegen den freigegebenen Stand und das simulierte Datum.
 * leer = keine Operationen oder netto keine Änderung; dann ist daten der freigegebene Stand selbst.
 */
function entwurfStand(live) {
  const entwurf = entwuerfe.get(live.id);
  if (!entwurf || !entwurf.ops.length) return ohneEntwurf(live);
  const tag = simuliertesDatum.getTime();
  const gemerkt = entwurfCache.get(live.id);
  if (gemerkt && gemerkt.ops === entwurf.ops && gemerkt.live === live && gemerkt.tag === tag) return gemerkt.stand;
  const ergebnis = pruefeEntwurf(live, entwurf.ops, simuliertesDatum, schemaObjekt);
  const stand = { ...ergebnis, ops: entwurf.ops, leer: gleich(ergebnis.daten, live) };
  entwurfCache.set(live.id, { ops: entwurf.ops, live, tag, stand });
  return stand;
}

/** Was die Website zeigt: der Entwurf, außer bei „Vorher“ oder ohne Änderung. */
function angezeigt(live) {
  const stand = entwurfStand(live);
  return vorschauModus === 'vorher' || stand.leer ? live : stand.daten;
}

/** Legt Operationen in den Entwurf des Studios. Eine Eingabe im Editor löst eine offene Rücknahme-Verknüpfung. */
function legeInEntwurf(live, ops, urheber = 'Editor') {
  let neu = entwuerfe.get(live.id)?.ops ?? [];
  for (const op of ops) neu = fuegeOpHinzu(live, neu, op);
  entwuerfe.set(live.id, { ops: neu, undoVon: null, urheber: mischeUrheber(entwuerfe.get(live.id)?.urheber ?? null, urheber) });
}

/** Ersetzt den ganzen Entwurf (der Chat liefert die fertige Operationenliste); leer löscht ihn. */
function ersetzeEntwurf(live, ops, urheber) {
  if (!ops.length) {
    entwuerfe.delete(live.id);
    return;
  }
  entwuerfe.set(live.id, { ops, undoVon: null, urheber: mischeUrheber(entwuerfe.get(live.id)?.urheber ?? null, urheber) });
}

/**
 * Hash „#/<studio>/<design>“ oder „#/<studio>/<design>/ort/<slug>“ → Zustand.
 * Unbekannte Werte (auch ein unbekannter Ort) fallen auf Standardwerte zurück.
 * studio = angezeigter Stand (Entwurf oder live je nach Vorschau), live = freigegebener Stand.
 */
function leseHash() {
  const [studioId, theme, marker, slug] = location.hash.replace(/^#\/?/, '').split('/');
  const live = studios.get(studioId) ?? studios.get(STUDIO_IDS[0]);
  const studio = angezeigt(live);
  const ort = marker === 'ort' ? studio.nachbarorte.find((o) => o.slug === slug) ?? null : null;
  return { studio, live, theme: theme in THEMES ? theme : studio.theme, ort };
}

function hashFuer(studioId, theme, ortSlug) {
  return `#/${studioId}/${theme}${ortSlug ? `/ort/${ortSlug}` : ''}`;
}

function deDatum(datum) {
  return `${String(datum.getDate()).padStart(2, '0')}.${String(datum.getMonth() + 1).padStart(2, '0')}.${datum.getFullYear()}`;
}

// ---------- Demo-Leiste ----------

// Der Browser-Speicher kann gesperrt sein (z. B. privates Fenster): dann erscheint der Hinweis eben jedes Mal.
const HINWEIS_SCHLUESSEL = 'kuechenstudio-hinweis-gesehen';

function hinweisGesehen() {
  try {
    return localStorage.getItem(HINWEIS_SCHLUESSEL) === '1';
  } catch {
    return false;
  }
}

function merkeHinweisGesehen() {
  try {
    localStorage.setItem(HINWEIS_SCHLUESSEL, '1');
  } catch {
    // ohne Speicher: egal
  }
}

function studioOptionen() {
  return [...studios.values()].map((st) => `<option value="${esc(st.id)}">${esc(st.name)}</option>`).join('');
}

function baueLeiste() {
  const optionen = (eintraege) => eintraege
    .map(([wert, text]) => `<option value="${esc(wert)}">${esc(text)}</option>`).join('');
  leiste.innerHTML = `
    <div class="leiste-innen">
      <span class="leiste-marke">Demo</span>
      <button type="button" class="leiste-knopf leiste-menue" id="leiste-menue" aria-expanded="false" aria-controls="leiste-auswahl leiste-werkzeuge">Steuerung</button>
    <div class="leiste-gruppe leiste-gruppe-auswahl leiste-versteckbar" id="leiste-auswahl" role="group" aria-label="Auswahl">
      <span class="leiste-gruppe-titel" aria-hidden="true">Auswahl</span>
      <label class="leiste-feld">Studio
        <select id="wahl-studio">${studioOptionen()}</select>
      </label>
      <label class="leiste-feld">Design
        <select id="wahl-theme">${optionen(Object.entries(THEMES))}</select>
      </label>
      <fieldset class="ansicht-wahl">
        <legend>Ansicht</legend>
        <span class="ansicht-knoepfe">
          ${Object.entries(ANSICHTEN).map(([schluessel, text]) =>
            `<button type="button" data-ansicht="${schluessel}" aria-pressed="false">${text}</button>`).join('')}
        </span>
      </fieldset>
      <button type="button" class="leiste-knopf" id="wahl-typisch" aria-pressed="false">Vergleich: typische Website</button>
      <a class="leiste-knopf" id="fertige-seite" href="#" hidden>Als fertige Seite öffnen</a>
    </div>
    <div class="leiste-gruppe leiste-gruppe-zeit" role="group" aria-label="Zeit">
      <span class="leiste-gruppe-titel" aria-hidden="true">Zeit</span>
      <label class="leiste-feld" for="wahl-datum">Datum</label>
      <input type="date" id="wahl-datum" title="Datum simulieren" min="2000-01-01" max="2099-12-31" required>
      <button type="button" class="leiste-knopf" id="wahl-heute">Heute</button>
      <button type="button" class="leiste-knopf leiste-knopf-haupt" id="strahl-play" aria-pressed="false">▶ Zeitraffer</button>
      <div class="leiste-strahl">
        <div class="strahl">
          <span class="strahl-spuren" id="strahl-spuren" aria-hidden="true"></span>
          <input type="range" id="strahl-regler" min="0" max="0" step="1" value="0" aria-label="Datum auf dem Zeitstrahl">
        </div>
        <output class="strahl-datum" id="strahl-datum" for="strahl-regler"></output>
      </div>
      <span class="strahl-legende" id="strahl-legende" aria-hidden="true"><span class="legende-aktion">Aktion</span><span class="legende-zu">Schließzeit</span></span>
      <output class="strahl-naechste" id="strahl-naechste" aria-live="off"></output>
    </div>
    <div class="leiste-gruppe leiste-gruppe-werkzeuge leiste-versteckbar" id="leiste-werkzeuge" role="group" aria-label="Werkzeuge">
      <span class="leiste-gruppe-titel" aria-hidden="true">Werkzeuge</span>
      <button type="button" class="leiste-knopf" id="wahl-check" aria-expanded="false" aria-controls="panel-check">
        Qualitäts-Check <span class="badge" id="check-badge"></span>
      </button>
      <button type="button" class="leiste-knopf" id="wahl-daten" aria-expanded="false" aria-controls="panel-daten">
        Daten (JSON)
      </button>
      <button type="button" class="leiste-knopf" id="wahl-editor" aria-expanded="false" aria-controls="panel-editor">
        Live-Editor
      </button>
      <button type="button" class="leiste-knopf" id="wahl-chat" aria-expanded="false" aria-controls="panel-chat">
        Chat
      </button>
      <button type="button" class="leiste-knopf" id="wahl-aenderungen" aria-expanded="false" aria-controls="panel-aenderungen">
        Änderungen <span class="badge" id="aenderungen-zaehler">0</span>
      </button>
      <button type="button" class="leiste-knopf" id="wahl-neu" aria-expanded="false" aria-controls="panel-neu">
        + Studio
      </button>
      <a class="leiste-knopf" href="https://github.com/Julianm005/kuechenstudio-system#readme" target="_blank" rel="noopener" aria-label="Code und README auf GitHub, öffnet in neuem Tab">Code &amp; README</a>
    </div>
    </div>
    <div class="leiste-hinweis" id="leiste-hinweis" role="note" hidden>
      <p>Jede Website entsteht aus <strong>einer JSON-Datei und einem Design-Layer</strong>.<span class="nur-gross"> Spul das Datum vor und sieh zu, wie sich die Seite selbst pflegt.</span></p>
      <div class="hinweis-wahl" role="group" aria-label="Schnellwahl">
        <button type="button" class="leiste-knopf" id="hinweis-aenderung">Nächste Änderung</button>
        <button type="button" class="leiste-knopf" id="hinweis-daten">Daten ansehen</button>
        <button type="button" class="leiste-knopf" id="hinweis-neu">Neues Studio</button>
      </div>
      <button type="button" id="hinweis-zu">Schließen</button>
    </div>`;
  // Der Hinweis steht direkt unter der Leiste, aber nicht in ihr: Er scrollt mit der Seite weg, nur die Leiste
  // klebt oben. Sonst wäre die feste Fläche am Handy bis zu 60 % der Bildschirmhöhe hoch.
  const hinweis = leiste.querySelector('#leiste-hinweis');
  leiste.after(hinweis);
  hinweis.addEventListener('click', leistenKlick);
  // data-hinweis auf <html>: „gesehen“ blendet den Hinweis per CSS aus, „zeigen“ hebt die vorab reservierte Höhe auf
  document.documentElement.dataset.hinweis = hinweisGesehen() ? 'gesehen' : 'zeigen';
  if (!hinweisGesehen()) hinweis.hidden = false;

  panels.innerHTML = `
    <aside class="panel" id="panel-check" aria-labelledby="panel-check-titel" hidden>
      <div class="panel-kopf">
        <h2 id="panel-check-titel">Qualitäts-Check</h2>
        <button type="button" class="panel-zu" data-panel-zu="check" aria-label="Qualitäts-Check schließen">×</button>
      </div>
      <p class="panel-unter" id="panel-check-unter"></p>
      <ul class="check-liste" id="check-liste"></ul>
    </aside>
    <aside class="panel panel-breit" id="panel-daten" aria-labelledby="panel-daten-titel" hidden>
      <div class="panel-kopf">
        <h2 id="panel-daten-titel">Daten ansehen</h2>
        <button type="button" class="panel-zu" data-panel-zu="daten" aria-label="Daten schließen">×</button>
      </div>
      <p class="panel-unter"><strong>Diese eine Datei ist die ganze Website.</strong> Alles, was du siehst, wird daraus erzeugt.</p>
      <div class="tabs" role="tablist" aria-label="Datenformat">
        <button type="button" role="tab" id="tab-studio" data-tab="studio" aria-selected="true" aria-controls="daten-inhalt">Studio-JSON</button>
        <button type="button" role="tab" id="tab-jsonld" data-tab="jsonld" aria-selected="false" aria-controls="daten-inhalt" tabindex="-1">JSON-LD (schema.org)</button>
        <button type="button" role="tab" id="tab-suche" data-tab="suche" aria-selected="false" aria-controls="daten-suche" tabindex="-1">So sieht die Suche das Studio</button>
      </div>
      <div class="daten-zeile">
        <span id="daten-datei"></span>
        <button type="button" class="panel-kopieren" id="daten-kopieren">Kopieren</button>
      </div>
      <pre class="daten-code" id="daten-inhalt" role="tabpanel" tabindex="0"></pre>
      <div class="suche" id="daten-suche" role="tabpanel" aria-labelledby="tab-suche" tabindex="0" hidden></div>
    </aside>
    <aside class="panel panel-breit" id="panel-editor" aria-labelledby="panel-editor-titel" hidden>
      <div class="panel-kopf">
        <h2 id="panel-editor-titel">Live-Editor</h2>
        <button type="button" class="panel-zu" data-panel-zu="editor" aria-label="Editor schließen">×</button>
      </div>
      <p class="panel-unter">Ändere ein Feld und sieh sofort, was auf der Website, im Qualitäts-Check und in den
        schema.org-Daten passiert. Deine Änderungen sind ein Entwurf: Live geht erst, was du im Panel „Änderungen“ freigibst.</p>
      <div id="editor-inhalt"></div>
    </aside>
    <aside class="panel panel-breit" id="panel-chat" aria-labelledby="panel-chat-titel" hidden>
      <div class="panel-kopf">
        <div>
          <h2 id="panel-chat-titel">Chat mit dem Concierge</h2>
          <p class="panel-unter">Der Chat ändert nichts direkt. Vorschläge landen als Entwurf im Panel „Änderungen“; dort prüfst du sie und gibst sie frei. Der Chat gilt für das gewählte Studio.</p>
        </div>
        <button type="button" class="panel-zu" data-panel-zu="chat" aria-label="Chat schließen">×</button>
      </div>
      <div id="chat-inhalt"></div>
    </aside>
    <aside class="panel panel-breit" id="panel-aenderungen" aria-labelledby="panel-aenderungen-titel" hidden>
      <div class="panel-kopf">
        <h2 id="panel-aenderungen-titel">Änderungen</h2>
        <button type="button" class="panel-zu" data-panel-zu="aenderungen" aria-label="Änderungen schließen">×</button>
      </div>
      <div class="tabs" role="tablist" aria-label="Änderungen">
        <button type="button" role="tab" id="atab-entwurf" data-atab="entwurf" aria-selected="true" aria-controls="aenderungen-entwurf">Entwurf</button>
        <button type="button" role="tab" id="atab-verlauf" data-atab="verlauf" aria-selected="false" aria-controls="aenderungen-verlauf" tabindex="-1">Verlauf</button>
      </div>
      <div id="aenderungen-entwurf" role="tabpanel" aria-labelledby="atab-entwurf" tabindex="0"></div>
      <div id="aenderungen-verlauf" role="tabpanel" aria-labelledby="atab-verlauf" tabindex="0" hidden></div>
    </aside>
    <aside class="panel" id="panel-neu" aria-labelledby="panel-neu-titel" hidden>
      <div class="panel-kopf">
        <h2 id="panel-neu-titel">Neues Studio</h2>
        <button type="button" class="panel-zu" data-panel-zu="neu" aria-label="Schließen">×</button>
      </div>
      <p class="panel-unter">Ein neuer Kunde ist nur eine neue JSON-Datei. Hier entsteht sie aus einer Vorlage in
        Sekunden. Der Qualitäts-Check zeigt danach, was noch fehlt, und der Live-Editor baut es aus.</p>
      <form id="neu-formular" class="neu-formular">
        <label class="editor-feld"><span>Name des Studios</span><input type="text" name="name" required pattern=".*\\S.*" title="Bitte einen Namen eingeben" placeholder="z. B. Küchen am Markt" autocomplete="off"></label>
        <label class="editor-feld"><span>Ort</span><input type="text" name="ort" required pattern=".*\\S.*" title="Bitte einen Ort eingeben" placeholder="z. B. Pirna" autocomplete="off"></label>
        <label class="editor-feld"><span>Design</span>
          <select name="theme">${Object.entries(THEMES).map(([wert, text]) => `<option value="${wert}">${text}</option>`).join('')}</select></label>
        <label class="editor-feld editor-farbe"><span>Akzentfarbe</span><input type="color" name="akzent" value="#4f7a63"></label>
        <button type="submit" class="editor-knopf">Studio erzeugen</button>
      </form>
    </aside>`;
}

// Mindestbreite der Website neben einem angedockten Panel. Bleibt weniger, überlagert das Panel wie zuvor.
const MIN_WEBSITE_BREITE = 720;

/** Dockt das offene Panel als Seitenspalte neben die Website, wenn genug Platz bleibt (sonst überlagert es). */
function dockePanel() {
  const panel = offenesPanel ? document.getElementById(`panel-${offenesPanel}`) : null;
  const breite = panel ? Math.round(panel.getBoundingClientRect().width + (parseFloat(getComputedStyle(panel).marginLeft) || 0) + (parseFloat(getComputedStyle(panel).marginRight) || 0)) : 0; // inkl. Abstand zum Rand
  const andocken = panel && document.documentElement.clientWidth - breite >= MIN_WEBSITE_BREITE; // ohne Scrollleiste
  if (andocken) {
    buehne.dataset.panel = panel.classList.contains('panel-breit') ? 'breit' : 'schmal';
    document.documentElement.style.setProperty('--panel-platz', `${breite}px`);
  } else {
    delete buehne.dataset.panel;
    document.documentElement.style.removeProperty('--panel-platz');
  }
  if (ansicht === 'alle') setzeAlleZoom();
}

/** Klappt Auswahl und Werkzeuge am Handy auf oder zu. */
function setzeMenue(offen) {
  leiste.querySelector('#leiste-menue').setAttribute('aria-expanded', String(offen));
  for (const gruppe of leiste.querySelectorAll('.leiste-versteckbar')) gruppe.classList.toggle('offen', offen);
  misseLeistenhoehe();
}

function schaltePanel(name, offen) {
  const neu = offen ?? offenesPanel !== name;
  if (neu) setzeMenue(false);
  for (const n of PANELS) {
    const istOffen = neu && n === name;
    document.getElementById(`panel-${n}`).hidden = !istOffen;
    leiste.querySelector(`#wahl-${n}`).setAttribute('aria-expanded', String(istOffen));
  }
  offenesPanel = neu ? name : null;
  if (neu && name === 'aenderungen') zeichneAenderungen(leseHash().live);
  if (neu && name === 'chat') zeigeChat(leseHash().live);
  dockePanel();
  if (neu) panels.querySelector(`[data-panel-zu="${name}"]`).focus();
  else {
    // Im eingeklappten Handy-Menü ist der Knopf unsichtbar, dann geht der Fokus zu „Steuerung“
    const knopf = leiste.querySelector(`#wahl-${name}`);
    (knopf.offsetParent ? knopf : leiste.querySelector('#leiste-menue')).focus();
  }
}

function waehleDatenTab(tab) {
  datenTab = tab;
  for (const knopf of panels.querySelectorAll('[role="tab"]')) {
    const aktiv = knopf.dataset.tab === tab;
    knopf.setAttribute('aria-selected', String(aktiv));
    knopf.tabIndex = aktiv ? 0 : -1;
  }
  const { studio } = leseHash();
  const istSuche = tab === 'suche';
  const code = document.getElementById('daten-inhalt');
  const suche = document.getElementById('daten-suche');
  code.hidden = istSuche;
  suche.hidden = !istSuche;
  panels.querySelector('.daten-zeile').hidden = istSuche;
  if (istSuche) {
    suche.innerHTML = sucheVorschauHtml(studio, simuliertesDatum, minutenJetzt());
    return;
  }
  code.setAttribute('aria-labelledby', `tab-${tab}`);
  code.textContent = datenTexte[tab];
  document.getElementById('daten-datei').textContent = tab === 'studio'
    ? `data/${studio.id}.json`
    : 'automatisch erzeugt, steht im <head>';
}

async function kopiere(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Ersatzweg, falls die Zwischenablage-API gesperrt ist (z. B. in eingebetteten Fenstern)
    const feld = document.createElement('textarea');
    feld.value = text;
    feld.style.position = 'fixed';
    feld.style.opacity = '0';
    document.body.append(feld);
    feld.select();
    const ok = document.execCommand('copy');
    feld.remove();
    return ok;
  }
}

/** Qualitäts-Check für das aktuelle Studio und Datum: Badge in der Leiste und Inhalt des Panels. */
function aktualisiereCheck(studio) {
  const { ergebnisse, punkte, gesamt, schlechtester } = pruefe(studio, simuliertesDatum);
  const badge = leiste.querySelector('#check-badge');
  letztePunkte.set(studio.id, punkte);
  badge.textContent = `${punkte}/${gesamt}`;
  badge.className = `badge badge-${schlechtester}`;
  // Die mitgelieferten Studios dürfen Warnungen zeigen (Landhaus bewusst 9/11). Das Etikett gilt nur, solange
  // das Studio noch dem Original entspricht, sonst wäre es nach eigenen Änderungen falsch.
  const gewollt = punkte < gesamt && STUDIO_IDS.includes(studio.id)
    && JSON.stringify(studio) === JSON.stringify(originale.get(studio.id));
  document.getElementById('panel-check-unter').textContent =
    `${studio.name} · ${punkte} von ${gesamt} bestanden · Stand ${deDatum(simuliertesDatum)}`
    + (gewollt ? ' · Absichtlich unfertig: Hier lässt sich „Im Editor beheben“ ausprobieren.' : '');
  document.getElementById('check-liste').innerHTML = ergebnisse.map((e) => `
    <li class="check check-${e.status}">
      <span class="check-zeichen" role="img" aria-label="${STATUS_ZEICHEN[e.status].name}">${STATUS_ZEICHEN[e.status].zeichen}</span>
      <div>
        <strong>${esc(e.titel)}</strong><p>${esc(e.text)}</p>
        ${e.ziel && (e.status === 'warnung' || e.status === 'fehler')
          ? `<button type="button" class="check-beheben" data-ziel="${esc(e.ziel)}">Im Editor beheben</button>` : ''}
      </div>
    </li>`).join('');
}

function aktualisiereDaten(studio) {
  datenTexte.studio = JSON.stringify(studio, null, 2);
  datenTexte.jsonld = JSON.stringify(erzeugeJsonLd(studio, { heute: simuliertesDatum }), null, 2);
  waehleDatenTab(datenTab);
}

// ---------- Live-Editor ----------

/** Das Formular zeigt immer den Entwurf (Nachher-Stand), auch wenn die Vorschau gerade „Vorher“ zeigt. */
function baueEditorInhalt(live) {
  editorStudioId = live.id;
  document.getElementById('editor-inhalt').innerHTML = editorHtml(entwurfStand(live).daten);
}

/** Lässt die betroffenen Abschnitte der Website kurz aufblitzen. */
function blitze(abschnitte, studio) {
  for (const suffix of abschnitte) {
    const el = document.getElementById(`${studio.id}-${suffix}`);
    if (!el) continue;
    el.classList.remove('bereich-blitz');
    void el.offsetWidth; // Animation neu starten
    el.classList.add('bereich-blitz');
    setTimeout(() => el.classList.remove('bereich-blitz'), 1400);
  }
}

/** Nach einer Änderung im Editor: Seite neu zeigen, Bereiche markieren, Meldung ausgeben. */
function nachAenderung(pfad, live) {
  const vorher = letztePunkte.get(live.id) ?? pruefe(angezeigt(live), simuliertesDatum).punkte;
  zeige('datum');
  const bereich = bereichFuer(pfad);
  blitze(bereich.abschnitte, live);
  const meldungen = [];
  const jetzt = Date.now();
  if (jetzt - (letzteMeldung.get(bereich.name) ?? 0) > 3000) {
    meldungen.push({ icon: '✏️', text: `${bereich.name} im Entwurf geändert: Vorschau, Qualitäts-Check und schema.org-Daten zeigen ihn sofort. Live erst nach Freigabe unter „Änderungen“.` });
  }
  letzteMeldung.set(bereich.name, jetzt);
  const ergebnis = pruefe(angezeigt(live), simuliertesDatum);
  if (ergebnis.punkte !== vorher) {
    meldungen.push({ icon: ergebnis.punkte > vorher ? '📈' : '📉', text: `Qualitäts-Check: ${vorher}/${ergebnis.gesamt} → ${ergebnis.punkte}/${ergebnis.gesamt}` });
  }
  zeigeMeldungen(meldungen);
}

/** Eine Eingabe oder Änderung im Editor zeigt den Entwurf: bei „Vorher“ zurück zu „Nachher“. */
function zeigeEntwurf() {
  if (vorschauModus === 'vorher') vorschauModus = 'nachher';
}

function editorFeldGeaendert(el) {
  const { live } = leseHash();
  const pfad = el.dataset.pfad;
  const ergebnis = leseEingabe(entwurfStand(live).daten, pfad, el.value);
  const fehlerSchluessel = pfad.replace(/^(oeffnungszeiten\.\w+)\.0$/, '$1.1');
  const fehlerFeld = panels.querySelector(`[data-fehler="${fehlerSchluessel}"]`);
  if (fehlerFeld) fehlerFeld.textContent = ergebnis.meldung;
  el.setAttribute('aria-invalid', String(!ergebnis.ok));
  if (!ergebnis.ok) return;
  zeigeEntwurf();
  legeInEntwurf(live, ergebnis.ops);
  nachAenderung(pfad, live);
}

function editorKlick(knopf) {
  const { live } = leseHash();
  const aktion = knopf.dataset.aktion;
  const { ops, fokus } = opsFuerListe(entwurfStand(live).daten, aktion, simuliertesDatum);
  zeigeEntwurf();
  legeInEntwurf(live, ops);
  baueEditorInhalt(live);
  const ziel = panels.querySelector(`[data-pfad="${fokus}"], [data-aktion="${fokus}"]`);
  ziel?.focus();
  nachAenderung(aktion.startsWith('aktion') ? 'aktionen' : aktion.startsWith('pause') ? 'schliesstage' : 'nachbarorte', live);
}

// ---------- Panel „Änderungen“: Entwurf, Prüfung, Vorschau, Freigabe ----------

const verlauf = new Map(); // Studio → freigegebene Änderungen (neu zuletzt)
let aenderungenTab = 'entwurf'; // 'entwurf' | 'verlauf'
let letztesPanelHtml = { entwurf: '', verlauf: '' };

const MODI = [['vorher', 'Vorher'], ['nachher', 'Nachher'], ['beide', 'Beide']];

/** Operationen als Vorher/Nachher-Werte; alles läuft durch esc, auch Texte aus den Daten. */
function opsDiffHtml(ops) {
  const json = (wert) => esc(JSON.stringify(wert));
  const alt = (wert) => `<span class="diff-alt">− ${json(wert)}</span>`;
  const neu = (wert) => `<span class="diff-neu">+ ${json(wert)}</span>`;
  return `<ul class="diff">${ops.map((op) => {
    switch (op.op) {
      case 'set':
        return `<li><span class="diff-pfad">${esc(op.pfad)}</span>${op.altFehlt ? '' : alt(op.alt)}${neu(op.wert)}</li>`;
      case 'unset':
        return `<li><span class="diff-pfad">${esc(op.pfad)}</span>${alt(op.alt)}</li>`;
      case 'add':
        return `<li><span class="diff-pfad">${esc(op.liste)}, Position ${op.position}</span>${neu(op.eintrag)}</li>`;
      default:
        return `<li><span class="diff-pfad">${esc(op.liste)}, Position ${op.position}</span>${alt(op.alt)}</li>`;
    }
  }).join('')}</ul>`;
}

function zeilenFuer(ops, live) {
  try {
    return beschreibeAlle(ops, live);
  } catch {
    return ops.map((op) => `${op.op} ${op.pfad ?? op.liste}`);
  }
}

function entwurfHtml(live) {
  const stand = entwurfStand(live);
  const hinweise = `
    <p class="aenderung-hinweis">„Alle Studios“ zeigt nur den freigegebenen Stand.${STUDIO_IDS.includes(live.id) ? '' : ' Neue Studios werden nicht gespeichert.'}</p>`;
  if (!stand.ops.length) {
    return `<p class="panel-unter">Kein Entwurf. Ändere im Live-Editor etwas; hier siehst du dann, was sich ändert, und gibst es frei.</p>${hinweise}`;
  }
  const zeilen = zeilenFuer(stand.ops, live);
  const sperrgrund = stand.funde.find((f) => f.stufe === 'fehler');
  const checkZeile = stand.checks && stand.checksVorher
    ? `<p class="aenderung-check">Qualitäts-Check ${stand.checksVorher.punkte}/${stand.checksVorher.gesamt} → ${stand.checks.punkte}/${stand.checks.gesamt}</p>`
    : '';
  const undo = entwuerfe.get(live.id)?.undoVon;
  const undoEintrag = undo ? (verlauf.get(live.id) ?? []).find((x) => x.id === undo) : null;
  return `
    ${undoEintrag ? `<p class="aenderung-check">Rücknahme der Änderung vom ${esc(zeitAnzeige(undoEintrag.zeit))}</p>` : ''}
    <p class="aenderung-check">Eingegeben über: ${esc(entwuerfe.get(live.id)?.urheber ?? 'Editor')}</p>
    <ul class="aenderung-liste">${zeilen.map((z) => `<li>${esc(z)}</li>`).join('')}</ul>
    <fieldset class="modus-wahl">
      <legend>Vorschau</legend>
      ${MODI.map(([wert, text]) => `<button type="button" data-modus="${wert}" aria-pressed="${vorschauModus === wert}">${text}</button>`).join('')}
    </fieldset>
    ${checkZeile}
    ${stand.funde.length ? `<ul class="aenderung-pruefung">${stand.funde.map((f) => `
      <li><span role="img" aria-label="${STATUS_ZEICHEN[f.stufe].name}">${STATUS_ZEICHEN[f.stufe].zeichen}</span><span>${esc(f.text)}</span></li>`).join('')}
    </ul>` : ''}
    <details class="aenderung-technisch"><summary>Technisch</summary>${opsDiffHtml(stand.angewendet.length ? stand.angewendet : stand.ops)}</details>
    <div class="aenderung-knoepfe">
      <button type="button" class="editor-knopf editor-knopf-haupt" id="freigeben" ${stand.gesperrt ? 'disabled aria-describedby="freigeben-grund"' : ''}>Freigeben</button>
      <button type="button" class="editor-knopf" id="verwerfen">Verwerfen</button>
    </div>
    ${stand.gesperrt && sperrgrund ? `<p class="aenderung-grund" id="freigeben-grund">${esc(sperrgrund.text)}</p>` : ''}
    ${hinweise}`;
}

let speicher = null; // localStorage, falls erreichbar (sonst null: die Demo läuft trotzdem)
let speicherFehler = false; // der letzte Speicherversuch ist gescheitert: im Verlauf dauerhaft sichtbar
let zuruecksetzenFuer = null; // Studio, bei dem „Zurücksetzen“ auf die Bestätigung wartet
let zuruecksetzenTimer = null;

const SPEICHER_MELDUNG = 'Nicht gespeichert: Der Browser-Speicher ist voll oder gesperrt. Die Änderung gilt nur, bis du die Seite neu lädst.';

function holeSpeicher() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Schreibt Stand und Verlauf eines mitgelieferten Studios in den Browser. Neue Studios werden nicht gespeichert. */
function speichere(id) {
  if (!STUDIO_IDS.includes(id)) return;
  const ergebnis = speichereStand(speicher, id, basisKennung(originale.get(id)), studios.get(id), verlauf.get(id) ?? []);
  speicherFehler = !ergebnis.ok;
  if (!ergebnis.ok) zeigeMeldungen([{ icon: '⚠️', text: SPEICHER_MELDUNG }]);
}

const istEintrag = (e) => e && typeof e === 'object' && typeof e.id === 'string' && typeof e.zeit === 'string'
  && Array.isArray(e.zeilen) && Array.isArray(e.ops) && e.ops.every((op) => op && typeof op.op === 'string');

/** Gespeicherten Stand der mitgelieferten Studios laden; alles Unpassende (veraltet, kaputt, ungültig) wird verworfen. */
function ladeGespeichertes() {
  speicher = holeSpeicher();
  for (const id of STUDIO_IDS) {
    const stand = ladeStand(speicher, id, basisKennung(originale.get(id)));
    if (!stand) continue;
    const gueltig = stand.live.id === id && validiere(stand.live, schemaObjekt).length === 0 && stand.verlauf.every(istEintrag);
    if (gueltig) {
      studios.set(id, stand.live);
      verlauf.set(id, stand.verlauf);
    } else {
      loescheStand(speicher, id);
    }
  }
}

/** Zeitpunkt eines Verlaufseintrags („2026-12-07 11:27“, so gespeichert) deutsch anzeigen: „07.12.2026, 11:27“. */
function zeitAnzeige(zeit) {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(zeit);
  return m ? `${deDatum(parseDatum(m[1]))}, ${m[2]}` : zeit;
}

function eintragHtml(e, live) {
  let knopf;
  if (e.rueckgenommen) {
    knopf = '<button type="button" class="editor-knopf" disabled>Zurückgenommen</button>';
  } else {
    const kann = kannUmkehren(live, e.ops);
    knopf = kann.ok
      ? `<button type="button" class="editor-knopf" data-ruecknahme="${esc(e.id)}">Rücknehmen</button>`
      : `<button type="button" class="editor-knopf" disabled aria-describedby="grund-${esc(e.id)}">Rücknehmen</button>
         <p class="aenderung-grund" id="grund-${esc(e.id)}">${esc(kann.grund)}</p>`;
  }
  const check = e.checksVorher && e.checksNachher
    ? `<p class="aenderung-check">Qualitäts-Check ${e.checksVorher.punkte}/${e.checksVorher.gesamt} → ${e.checksNachher.punkte}/${e.checksNachher.gesamt}</p>` : '';
  return `
    <li class="verlauf-eintrag">
      <p class="verlauf-kopf"><strong>${esc(zeitAnzeige(e.zeit))}</strong> · ${esc(e.urheber)}${e.undoVon ? ' · <strong>Rücknahme</strong>' : ''}</p>
      <ul class="aenderung-liste">${e.zeilen.map((z) => `<li>${e.undoVon ? 'Rücknahme: ' : ''}${esc(z)}</li>`).join('')}</ul>
      ${check}
      <details class="aenderung-technisch"><summary>Technisch</summary>${opsDiffHtml(e.ops)}</details>
      ${knopf}
    </li>`;
}

function verlaufHtml(live) {
  const liste = verlauf.get(live.id) ?? [];
  const warnung = speicherFehler ? `<p class="aenderung-grund">${esc(SPEICHER_MELDUNG)}</p>` : '';
  const wartet = zuruecksetzenFuer === live.id;
  return `
    ${warnung}
    ${liste.length
    ? `<ol class="verlauf-liste">${[...liste].reverse().map((e) => eintragHtml(e, live)).join('')}</ol>`
    : '<p class="panel-unter">Noch keine freigegebenen Änderungen.</p>'}
    <h3 class="verlauf-titel">Freigegebene Fassung</h3>
    <div class="aenderung-knoepfe">
      <button type="button" class="editor-knopf" id="export-download">Freigegebene Fassung herunterladen</button>
      <button type="button" class="editor-knopf" id="export-kopieren">Kopieren</button>
      <button type="button" class="editor-knopf editor-knopf-gefahr" id="zuruecksetzen">${wartet ? 'Wirklich zurücksetzen?' : 'Auf Ausgangsstand zurücksetzen'}</button>
    </div>
    <p class="aenderung-hinweis">In der Demo wirkt die Freigabe im Browser. Im echten Betrieb wäre das ein Commit in <code>data/</code>, den die Pipeline prüft und baut.</p>`;
}

/** Nimmt eine freigegebene Änderung als neuen Entwurf zurück (nur ohne offenen Entwurf und ohne Konflikt). */
function ruecknehmen(eintragId) {
  const { live } = leseHash();
  const e = (verlauf.get(live.id) ?? []).find((x) => x.id === eintragId);
  if (!e) return;
  if (entwuerfe.get(live.id)?.ops.length) {
    zeigeMeldungen([{ icon: 'ℹ️', text: 'Gib den offenen Entwurf zuerst frei oder verwirf ihn.' }]);
    return;
  }
  const r = baueRuecknahme(live, e.ops);
  if (r.fehler) {
    zeigeMeldungen([{ icon: 'ℹ️', text: r.fehler }]);
    return;
  }
  entwuerfe.set(live.id, { ops: r.ops, undoVon: e.id });
  vorschauModus = 'nachher';
  aenderungenTab = 'entwurf';
  letztesPanelHtml = { entwurf: '', verlauf: '' };
  baueEditorInhalt(live);
  zeige('datum');
  panels.querySelector('#atab-entwurf')?.focus();
}

function zuruecksetzen() {
  const { live } = leseHash();
  if (zuruecksetzenFuer !== live.id) {
    zuruecksetzenFuer = live.id;
    clearTimeout(zuruecksetzenTimer);
    zuruecksetzenTimer = setTimeout(() => {
      zuruecksetzenFuer = null;
      zeichneAenderungen(leseHash().live);
    }, 4000);
    zeichneAenderungen(live);
    panels.querySelector('#zuruecksetzen')?.focus();
    return;
  }
  clearTimeout(zuruecksetzenTimer);
  zuruecksetzenFuer = null;
  studios.set(live.id, structuredClone(originale.get(live.id)));
  verlauf.delete(live.id);
  entwuerfe.delete(live.id);
  chats.delete(live.id);
  loescheStand(speicher, live.id);
  speicherFehler = false;
  letztesPanelHtml = { entwurf: '', verlauf: '' };
  baueEditorInhalt(studios.get(live.id));
  zeige('datum');
  zeigeMeldungen([{ icon: '↩️', text: `${live.name}: Ausgangsstand wiederhergestellt, Verlauf geleert.` }]);
  panels.querySelector('#zuruecksetzen')?.focus();
}

/** Zähler in der Leiste; das Panel nur, solange es offen ist. Der Inhalt wird nur bei Änderung neu gesetzt (Fokus und „Technisch“ bleiben). */
function zeichneAenderungen(live) {
  const stand = entwurfStand(live);
  leiste.querySelector('#aenderungen-zaehler').textContent = String(stand.leer ? 0 : stand.ops.length);
  if (offenesPanel !== 'aenderungen') return;
  for (const knopf of panels.querySelectorAll('[data-atab]')) {
    const aktiv = knopf.dataset.atab === aenderungenTab;
    knopf.setAttribute('aria-selected', String(aktiv));
    knopf.tabIndex = aktiv ? 0 : -1;
    document.getElementById(`aenderungen-${knopf.dataset.atab}`).hidden = !aktiv;
  }
  const neu = { entwurf: entwurfHtml(live), verlauf: verlaufHtml(live) };
  for (const art of ['entwurf', 'verlauf']) {
    if (neu[art] === letztesPanelHtml[art]) continue;
    document.getElementById(`aenderungen-${art}`).innerHTML = neu[art];
    letztesPanelHtml[art] = neu[art];
  }
}

const zweistellig = (n) => String(n).padStart(2, '0');

function freigeben() {
  const { live } = leseHash();
  const entwurf = entwuerfe.get(live.id);
  const stand = entwurfStand(live);
  if (!entwurf || stand.leer || stand.gesperrt) return;
  const minuten = minutenJetzt();
  const zeilen = zeilenFuer(entwurf.ops, live);
  const liste = verlauf.get(live.id) ?? [];
  const neuerEintrag = {
    id: `v${liste.length + 1}`,
    zeit: `${isoDatum(simuliertesDatum)} ${zweistellig(Math.floor(minuten / 60))}:${zweistellig(minuten % 60)}`,
    urheber: entwurf.urheber ?? 'Editor',
    zeilen,
    ops: stand.angewendet,
    checksVorher: stand.checksVorher,
    checksNachher: stand.checks,
    undoVon: entwurf.undoVon,
    rueckgenommen: false,
  };
  // Eine freigegebene Rücknahme markiert das Original als zurückgenommen; war das Original selbst eine
  // Rücknahme, gilt dessen Ziel damit wieder.
  const original = liste.find((x) => x.id === entwurf.undoVon);
  verlauf.set(live.id, [...liste.map((x) => {
    if (x.id === entwurf.undoVon) return { ...x, rueckgenommen: true };
    if (original?.undoVon && x.id === original.undoVon) return { ...x, rueckgenommen: false };
    return x;
  }), neuerEintrag]);
  studios.set(live.id, stand.daten);
  entwuerfe.delete(live.id);
  speichere(live.id);
  letztesPanelHtml = { entwurf: '', verlauf: '' };
  baueEditorInhalt(studios.get(live.id));
  zeige('datum');
  zeigeMeldungen([{ icon: '✅', text: `Änderung freigegeben: ${zeilen.join('; ')}` }]);
  panels.querySelector('#atab-entwurf')?.focus();
}

function verwerfen() {
  const { live } = leseHash();
  entwuerfe.delete(live.id);
  letztesPanelHtml = { entwurf: '', verlauf: '' };
  baueEditorInhalt(live);
  zeige('datum');
  panels.querySelector('#atab-entwurf')?.focus();
}

/** Markiert die von den Operationen berührten Abschnitte der Website (abschnittsweise, nicht pro Eintrag). */
function markiereAenderungen(wurzel, studioId, ops) {
  for (const suffix of abschnitteVon(ops)) {
    const el = wurzel.querySelector(`#${CSS.escape(`${studioId}-${suffix}`)}`);
    if (!el) continue;
    el.classList.add('aenderung-markiert');
    el.setAttribute('data-aenderung', 'Geändert');
  }
}

function springeZumFeld(ziel) {
  schaltePanel('editor', true);
  const el = panels.querySelector(`[data-pfad="${CSS.escape(ziel)}"], [data-aktion="${CSS.escape(ziel)}"]`);
  if (!el) return;
  el.scrollIntoView({ block: 'center' });
  el.focus();
  const markiert = el.closest('.editor-feld') ?? el;
  markiert.classList.add('feld-blitz');
  setTimeout(() => markiert.classList.remove('feld-blitz'), 1800);
}

function herunterladen(text, dateiname) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = dateiname;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Link auf die fertig gebaute Seite. Nur sichtbar, wenn die Demo aus dem Build kommt (meta „fertige-seiten“,
 * vom Build gesetzt) und das Studio eine echte Datei hat; im Entwurf aus dem Repo und für neu angelegte Studios gibt es sie nicht.
 */
function zeigeFertigeSeite(studio, ort) {
  const link = leiste.querySelector('#fertige-seite');
  const vorhanden = document.querySelector('meta[name="fertige-seiten"]') && STUDIO_IDS.includes(studio.id) && ansicht !== 'alle';
  link.hidden = !vorhanden;
  if (vorhanden) link.href = `${studio.id}/${ort ? `kuechenstudio-${ort.slug}/` : ''}`;
}

function zeigeInLeiste({ studio, live, theme, ort: zustandOrt }) {
  if (editorStudioId !== studio.id) baueEditorInhalt(live);
  aktualisiereCheck(studio);
  aktualisiereDaten(studio);
  zeichneAenderungen(live);
  if (offenesPanel === 'chat') zeigeChat(live);
  const wahlStudio = leiste.querySelector('#wahl-studio');
  const wahlTheme = leiste.querySelector('#wahl-theme');
  wahlStudio.value = studio.id;
  wahlTheme.value = theme;
  // „Alle Studios“ zeigt jedes Studio in seinem Standard-Design: die Auswahl gilt dort nicht
  wahlStudio.disabled = ansicht === 'alle';
  wahlTheme.disabled = ansicht === 'alle';
  const feld = leiste.querySelector('#wahl-datum');
  feld.value = isoDatum(simuliertesDatum);
  feld.classList.toggle('simuliert', isoDatum(simuliertesDatum) !== isoDatum(echtesHeute()));
  for (const knopf of leiste.querySelectorAll('[data-ansicht]')) {
    knopf.setAttribute('aria-pressed', String(knopf.dataset.ansicht === ansicht));
  }
  leiste.querySelector('#wahl-typisch').setAttribute('aria-pressed', String(typisch));
  zeigeFertigeSeite(studio, zustandOrt);
  aktualisiereStrahl(studio);
  misseLeistenhoehe();
}

// ---------- Zeitstrahl ----------

function strahlBereich() {
  return zeitraumAllerStudios([...studios.values()], echtesHeute());
}

function aktualisiereStrahl(studio) {
  const bereich = strahlBereich();
  const sichtbar = ansicht === 'alle' ? [...studios.values()] : [studio];
  const html = spurenHtml(sichtbar, bereich, echtesHeute());
  const spuren = leiste.querySelector('#strahl-spuren');
  if (spuren.dataset.html !== html) {
    spuren.innerHTML = html;
    spuren.dataset.html = html;
    // --spuren liest .strahl (padding-bottom), das Elternelement von #strahl-spuren, nicht die Spur selbst
    spuren.parentElement.style.setProperty('--spuren', String(spuren.querySelectorAll('.strahl-spur').length));
  }
  const regler = leiste.querySelector('#strahl-regler');
  const letzter = tageImBereich(bereich) - 1;
  regler.max = String(letzter);
  regler.value = String(Math.min(letzter, Math.max(0, tageZwischen(bereich.start, simuliertesDatum))));
  regler.setAttribute('aria-valuetext', deDatum(simuliertesDatum));
  leiste.querySelector('#strahl-datum').textContent = deDatum(simuliertesDatum);
  const naechste = naechsteAenderung(sichtbar, simuliertesDatum, bereich.ende);
  const naechsteText = naechste
    ? `Nächste: ${kurzDatum(naechste.datum)} · ${ansicht === 'alle' ? `${naechste.studio.name}: ` : ''}${naechste.text}`
    : 'Keine weiteren Änderungen';
  // Weicht das Datum vom echten Heute ab, sagt die Zeile, was sich dadurch auf der Seite geändert hat
  const abweichung = isoDatum(simuliertesDatum) !== isoDatum(echtesHeute());
  const seitHeute = abweichung
    ? sichtbar.reduce((summe, s) => summe + aenderungen(s, echtesHeute(), simuliertesDatum).length, 0)
    : 0;
  const zeile = abweichung
    ? `Simuliert ${deDatum(simuliertesDatum)}: ${seitHeute === 1 ? '1 Änderung' : `${seitHeute} Änderungen`} gegenüber heute · ${naechsteText}`
    : naechsteText.replace(/^Nächste: /, 'Nächste Änderung: ');
  const hinweisKnopf = document.getElementById('hinweis-aenderung');
  if (hinweisKnopf && !document.getElementById('leiste-hinweis').hidden) {
    hinweisKnopf.disabled = !naechsteAenderung(sichtbar, echtesHeute(), bereich.ende);
  }
  const ausgabe = leiste.querySelector('#strahl-naechste');
  if (ausgabe.textContent !== zeile) {
    ausgabe.textContent = zeile;
    ausgabe.title = zeile;
  }
}

function stoppeZeitraffer() {
  if (!strahlTimer) return;
  clearInterval(strahlTimer);
  strahlTimer = null;
  const knopf = leiste.querySelector('#strahl-play');
  knopf.textContent = '▶ Zeitraffer';
  knopf.setAttribute('aria-pressed', 'false');
}

function starteZeitraffer() {
  const bereich = strahlBereich();
  const tage = tageImBereich(bereich);
  let i = tageZwischen(bereich.start, simuliertesDatum);
  if (i >= tage - 1 || i < 0) i = 0;
  const knopf = leiste.querySelector('#strahl-play');
  knopf.textContent = '⏸ Stopp';
  knopf.setAttribute('aria-pressed', 'true');
  strahlTimer = setInterval(() => {
    i += 1;
    if (i >= tage) {
      stoppeZeitraffer();
      return;
    }
    setzeDatum(tagPlusN(bereich.start, i));
  }, 70);
}

/** Blendet den Einstiegshinweis aus und merkt sich das (ohne Browser-Speicher erscheint er beim nächsten Laden wieder). */
function schliesseHinweis() {
  const hinweis = document.getElementById('leiste-hinweis');
  if (!hinweis || hinweis.hidden) return;
  // Lag der Fokus im Hinweis, fiele er mit dem Ausblenden auf <body> (WCAG 2.4.3): dann zum Zeitraffer-Knopf
  const fokusImHinweis = hinweis.contains(document.activeElement);
  hinweis.hidden = true;
  if (fokusImHinweis) document.getElementById('strahl-play')?.focus();
  document.documentElement.dataset.hinweis = 'gesehen';
  merkeHinweisGesehen();
  misseLeistenhoehe();
}

/** Setzt das simulierte Datum und zeigt die Seite ohne Ausblenden, nur mit Animation der Änderungen. */
function setzeDatum(datum) {
  simuliertesDatum = datum;
  // Nach der ersten Datumsänderung hat der Besucher den Hinweis umgesetzt: ausblenden
  schliesseHinweis();
  zeige('datum');
}

// ---------- Seite rendern ----------

function setzeAttribute(element, studio, theme) {
  const attribute = seitenAttribute(studio, theme);
  element.setAttribute('data-theme', attribute['data-theme']);
  element.setAttribute('style', attribute.style);
}

let letzteSeite = null; // „ansicht/studio/ort“ – bei einem Wechsel springt die Seite nach oben
let wechselNr = 0;

const wurzeln = () => (ansicht === 'alle' ? [...alleStudios.querySelectorAll('.website')] : [website]);

/** Merkt sich Aktionskarten und Status, damit nach dem Rendern nur die Unterschiede animiert werden. */
function schnappschuss() {
  return wurzeln().map((w) => ({
    aktionen: [...w.querySelectorAll('.aktion[data-aktion]')].map((el) => ({ id: el.dataset.aktion, html: el.outerHTML })),
    status: w.querySelector('.status')?.textContent,
    hinweis: Boolean(w.querySelector('.schliess-hinweis')),
  }));
}

/** Neue Karten gleiten ein, entfernte blenden als „Geister“ aus, geänderter Status blitzt kurz auf. */
function animiere(vorher) {
  wurzeln().forEach((w, i) => {
    const v = vorher[i];
    if (!v) return;
    const alt = new Set(v.aktionen.map((a) => a.id));
    const karten = [...w.querySelectorAll('.aktion[data-aktion]')];
    const jetzt = new Set(karten.map((el) => el.dataset.aktion));
    for (const el of karten) if (!alt.has(el.dataset.aktion)) el.classList.add('aktion-neu');
    const entfernt = v.aktionen.filter((a) => !jetzt.has(a.id));
    if (entfernt.length) {
      const geister = entfernt.map((a) => {
        const vorlage = document.createElement('template');
        vorlage.innerHTML = a.html;
        const geist = vorlage.content.firstElementChild;
        geist.removeAttribute('data-aktion');
        geist.setAttribute('aria-hidden', 'true');
        geist.classList.remove('aktion-neu');
        geist.classList.add('aktion-geht');
        geist.addEventListener('animationend', () => geist.remove());
        setTimeout(() => geist.remove(), 900); // Sicherheitsnetz, falls das Ereignis ausbleibt
        return geist;
      });
      const raster = w.querySelector('.raster-aktionen');
      if (raster) {
        raster.prepend(...geister);
      } else {
        // Der ganze Aktionen-Block verschwindet: für die Animation kurz als Geister-Abschnitt zeigen
        const abschnitt = document.createElement('section');
        abschnitt.className = 'sektion aktionen-geist';
        abschnitt.setAttribute('aria-hidden', 'true');
        abschnitt.innerHTML = '<div class="inhalt"><div class="raster raster-aktionen"></div></div>';
        abschnitt.querySelector('.raster').append(...geister);
        w.querySelector('.hero')?.after(abschnitt);
        setTimeout(() => abschnitt.remove(), 900);
      }
    }
    const status = w.querySelector('.status');
    if (status && v.status && status.textContent !== v.status) status.classList.add('status-neu');
    const hinweis = w.querySelector('.schliess-hinweis');
    if (hinweis && !v.hinweis) hinweis.classList.add('aktion-neu');
  });
}

function rendern({ studio, live, theme, ort: gewaehlterOrt }) {
  const ort = typisch ? null : gewaehlterOrt; // eine typische Website hat keine Ortsseiten
  const optionen = { heute: simuliertesDatum, minuten: minutenJetzt(), typisch };
  const stand = entwurfStand(live);
  const beide = ansicht !== 'alle' && vorschauModus === 'beide' && !stand.leer;
  buehne.className = `ansicht-${ansicht}${beide ? ' beide' : ''}`;
  vorherSpalte.hidden = !beide;
  nachherEtikett.hidden = !beide;
  einzelRahmen.hidden = ansicht === 'alle';
  alleStudios.hidden = ansicht !== 'alle';

  if (ansicht === 'alle') {
    alleStudios.innerHTML = [...studios.values()].map((s) => {
      const attribute = seitenAttribute(s, s.theme);
      return `
      <figure class="spalte">
        <div class="geraet">
          <div class="website" role="region" aria-label="${esc(s.name)}" data-theme="${s.theme}" style="${attribute.style}">
            ${renderSeite(s, { ...optionen, theme: s.theme })}
          </div>
        </div>
        <figcaption>${esc(s.name)} · ${THEMES[s.theme]}</figcaption>
      </figure>`;
    }).join('');
    setzeAlleZoom();
    website.innerHTML = ''; // sonst gäbe es dieselben IDs doppelt
    vorherSeite.innerHTML = '';
    document.title = 'Alle Studios | Küchenstudio-Website-System';
  } else {
    alleStudios.innerHTML = '';
    setzeAttribute(website, studio, theme);
    website.innerHTML = renderSeite(studio, { ...optionen, theme, ort });
    if (vorschauModus !== 'vorher' && !stand.leer) markiereAenderungen(website, studio.id, stand.ops);
    if (beide) {
      // Vorher = freigegebener Stand, nur zum Ansehen: ohne IDs, weil sie sonst doppelt im Dokument wären
      const vorherOrt = ort ? live.nachbarorte.find((o) => o.slug === ort.slug) ?? null : null;
      setzeAttribute(vorherSeite, live, theme);
      vorherSeite.innerHTML = renderSeite(live, { ...optionen, theme, ort: vorherOrt }).replace(/\sid="[^"]*"/g, '');
    } else {
      vorherSeite.innerHTML = '';
    }
    document.title = typisch ? 'Startseite' : ort ? `Küchenstudio für ${ort.name} | ${studio.name}` : studio.seo.titel;
    const beschreibung = ort
      ? `Küchenstudio für ${ort.name}: ${studio.name} in ${studio.kontakt.ort}, nur ${ort.km} km entfernt. ${studio.seo.beschreibung}`
      : studio.seo.beschreibung;
    document.querySelector('meta[name="description"]')?.setAttribute('content', beschreibung);
  }
  setzeJsonLd(erzeugeJsonLd(studio, { heute: simuliertesDatum }));
  for (const w of beide ? [...wurzeln(), vorherSeite] : wurzeln()) {
    passeUeberschriftenAn(w);
    beobachteBreite(w);
  }

  const seite = `${ansicht}/${studio.id}/${ort?.slug ?? ''}`;
  if (letzteSeite && letzteSeite !== seite) {
    window.scrollTo(0, 0);
    website.scrollTop = 0;
  }
  letzteSeite = seite;
  gerendertesDatum = simuliertesDatum;
}

/**
 * @param {'seite'|'datum'} art  „seite“: Studio, Design oder Ansicht wechseln (weich ein- und ausblenden).
 *   „datum“: nur das Datum ändert sich, die Seite bleibt stehen und zeigt, was sich ändert.
 */
async function zeige(art = 'seite') {
  const nr = ++wechselNr;
  const zustand = leseHash();
  const { studio, theme, ort } = zustand;

  // URL vereinheitlichen, damit geteilte Links immer vollständig sind
  const hash = hashFuer(studio.id, theme, ort?.slug);
  if (location.hash !== hash) history.replaceState(null, '', hash);
  zeigeInLeiste(zustand);

  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (art === 'datum' && letzteSeite !== null) {
    const vorher = schnappschuss();
    const sichtbar = ansicht === 'alle' ? [...studios.values()] : [studio];
    const meldungen = sichtbar.flatMap((s) => aenderungen(s, gerendertesDatum, simuliertesDatum)
      .map((m) => (ansicht === 'alle' ? { ...m, text: `${s.name}: ${m.text}` } : m)));
    rendern(zustand);
    if (!ruhig) animiere(vorher);
    zeigeMeldungen(meldungen);
    return;
  }

  if (letzteSeite === null || ruhig) {
    rendern(zustand);
    return;
  }

  // weicher Übergang: kurz ausblenden, neu rendern, wieder einblenden
  buehne.classList.add('blendet');
  await new Promise((fertig) => setTimeout(fertig, 150));
  if (nr !== wechselNr) return; // ein neuerer Wechsel hat übernommen
  rendern(zustand);
  requestAnimationFrame(() => buehne.classList.remove('blendet'));
}

// ---------- Ereignisse ----------

leiste.addEventListener('change', (ereignis) => {
  if (ereignis.target.id === 'wahl-datum') {
    // Feld geleert oder Jahr erst halb getippt („0002“, „0202“): altes Datum behalten, Eingabe nicht überschreiben
    const jahr = Number(ereignis.target.value.slice(0, 4));
    if (!(jahr >= 2000 && jahr <= 2099)) return;
    stoppeZeitraffer();
    setzeDatum(parseDatum(ereignis.target.value));
    return;
  }
  // Studio und Design wechseln unabhängig voneinander; der Hash ist der einzige Zustand der Auswahl.
  // Die Ortsseite bleibt erhalten, falls es den Ort auch beim neuen Studio gibt
  // (sonst fällt leseHash auf die Startseite zurück).
  location.hash = hashFuer(
    leiste.querySelector('#wahl-studio').value,
    leiste.querySelector('#wahl-theme').value,
    leseHash().ort?.slug,
  );
});

// Regler: während des Ziehens laufend aktualisieren
leiste.addEventListener('input', (ereignis) => {
  if (ereignis.target.id !== 'strahl-regler') return;
  stoppeZeitraffer();
  setzeDatum(tagPlusN(strahlBereich().start, Number(ereignis.target.value)));
});

function leistenKlick(ereignis) {
  if (ereignis.target.closest('#hinweis-zu')) {
    schliesseHinweis();
    return;
  }
  if (ereignis.target.closest('#hinweis-aenderung')) {
    const { studio } = leseHash();
    const sichtbar = ansicht === 'alle' ? [...studios.values()] : [studio];
    const naechste = naechsteAenderung(sichtbar, echtesHeute(), strahlBereich().ende);
    if (!naechste) return;
    stoppeZeitraffer();
    setzeDatum(naechste.datum);
    return;
  }
  const hinweisPanel = ereignis.target.closest('#hinweis-daten, #hinweis-neu')?.id.replace('hinweis-', '');
  if (hinweisPanel) {
    schliesseHinweis();
    schaltePanel(hinweisPanel, true);
    return;
  }
  const menue = ereignis.target.closest('#leiste-menue');
  if (menue) {
    setzeMenue(menue.getAttribute('aria-expanded') !== 'true');
    return;
  }
  if (ereignis.target.closest('[data-ansicht], #wahl-typisch')) setzeMenue(false); // sonst verdeckt das Menü das Ergebnis
  const ansichtKnopf = ereignis.target.closest('[data-ansicht]');
  if (ansichtKnopf) {
    ansicht = ansichtKnopf.dataset.ansicht;
    zeige();
  } else if (ereignis.target.closest('#wahl-heute')) {
    stoppeZeitraffer();
    setzeDatum(echtesHeute());
  } else if (ereignis.target.closest('#strahl-play')) {
    if (strahlTimer) stoppeZeitraffer();
    else starteZeitraffer();
  } else if (ereignis.target.closest('#wahl-check')) {
    schaltePanel('check');
  } else if (ereignis.target.closest('#wahl-daten')) {
    schaltePanel('daten');
  } else if (ereignis.target.closest('#wahl-editor')) {
    schaltePanel('editor');
  } else if (ereignis.target.closest('#wahl-chat')) {
    schaltePanel('chat');
  } else if (ereignis.target.closest('#wahl-aenderungen')) {
    schaltePanel('aenderungen');
  } else if (ereignis.target.closest('#wahl-neu')) {
    schaltePanel('neu');
  } else if (ereignis.target.closest('#wahl-typisch')) {
    typisch = !typisch;
    zeige();
  }
}

leiste.addEventListener('click', leistenKlick);

// Editor: Eingaben, Haken und Knöpfe
panels.addEventListener('input', (ereignis) => {
  const el = ereignis.target;
  if (el.closest('#editor-inhalt') && el.dataset.pfad) editorFeldGeaendert(el);
});

panels.addEventListener('change', (ereignis) => {
  const el = ereignis.target;
  if (!el.closest('#editor-inhalt') || !el.dataset.tag) return;
  const { live } = leseHash();
  zeigeEntwurf();
  legeInEntwurf(live, opsFuerTag(entwurfStand(live).daten, el.dataset.tag, el.checked));
  baueEditorInhalt(live);
  panels.querySelector(`[data-tag="${el.dataset.tag}"]`)?.focus();
  nachAenderung('oeffnungszeiten', live);
});

panels.addEventListener('click', async (ereignis) => {
  const zu = ereignis.target.closest('[data-panel-zu]');
  if (zu) {
    schaltePanel(zu.dataset.panelZu, false);
    return;
  }
  const beheben = ereignis.target.closest('.check-beheben');
  if (beheben) {
    springeZumFeld(beheben.dataset.ziel);
    return;
  }
  const editorKnopf = ereignis.target.closest('#editor-inhalt [data-aktion]');
  if (editorKnopf) {
    editorKlick(editorKnopf);
    return;
  }
  const aTab = ereignis.target.closest('[data-atab]');
  if (aTab) {
    aenderungenTab = aTab.dataset.atab;
    zeichneAenderungen(leseHash().live);
    return;
  }
  const modus = ereignis.target.closest('[data-modus]');
  if (modus) {
    vorschauModus = modus.dataset.modus;
    zeige('datum');
    panels.querySelector(`[data-modus="${vorschauModus}"]`)?.focus();
    return;
  }
  const ruecknahme = ereignis.target.closest('[data-ruecknahme]');
  if (ruecknahme) {
    ruecknehmen(ruecknahme.dataset.ruecknahme);
    return;
  }
  if (ereignis.target.closest('#zuruecksetzen')) {
    zuruecksetzen();
    return;
  }
  const exportKnopf = ereignis.target.closest('#export-download, #export-kopieren');
  if (exportKnopf) {
    const text = JSON.stringify(leseHash().live, null, 2);
    if (exportKnopf.id === 'export-download') {
      herunterladen(text, `${leseHash().live.id}.json`);
    } else {
      const ok = await kopiere(text);
      exportKnopf.textContent = ok ? 'Kopiert ✓' : 'Nicht möglich';
      setTimeout(() => { exportKnopf.textContent = 'Kopieren'; }, 1800);
    }
    return;
  }
  if (ereignis.target.closest('#freigeben')) {
    freigeben();
    return;
  }
  if (ereignis.target.closest('#verwerfen')) {
    verwerfen();
    return;
  }
  const tab = ereignis.target.closest('[data-tab]');
  if (tab) {
    waehleDatenTab(tab.dataset.tab);
    return;
  }
  const kopieren = ereignis.target.closest('#daten-kopieren');
  if (kopieren) {
    const ok = await kopiere(datenTexte[datenTab]);
    kopieren.textContent = ok ? 'Kopiert ✓' : 'Nicht möglich';
    setTimeout(() => { kopieren.textContent = 'Kopieren'; }, 1800);
  }
});

// Tabs per Pfeiltasten wechseln (Standardverhalten für Tab-Leisten)
panels.addEventListener('keydown', (ereignis) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(ereignis.key) || !ereignis.target.matches('[role="tab"]')) return;
  if (ereignis.target.matches('[data-atab]')) {
    aenderungenTab = aenderungenTab === 'entwurf' ? 'verlauf' : 'entwurf';
    zeichneAenderungen(leseHash().live);
    panels.querySelector(`#atab-${aenderungenTab}`).focus();
    return;
  }
  const schritt = ereignis.key === 'ArrowRight' ? 1 : -1;
  const neu = DATEN_TABS[(DATEN_TABS.indexOf(datenTab) + schritt + DATEN_TABS.length) % DATEN_TABS.length];
  waehleDatenTab(neu);
  panels.querySelector(`#tab-${neu}`).focus();
});

document.addEventListener('keydown', (ereignis) => {
  if (ereignis.key === 'Escape' && offenesPanel) schaltePanel(offenesPanel, false);
});

// „Alle Studios“ ist eine reine Vorschau: Links auf andere Seiten sind dort ohne Wirkung
buehne.addEventListener('click', (ereignis) => {
  if (ansicht === 'alle' && ereignis.target.closest('a[href^="#/"]')) ereignis.preventDefault();
});

// ---------- Neues Studio ----------

function erzeugeStudio({ name, ort, theme, akzent }) {
  // Ohne Fotos: Das neue Studio hat keine eigenen Bilder, also zeigt es SVG mit Farbwähler.
  const vorlage = entferneFotos(structuredClone(originale.get('kuechenwerk-elbtal') ?? [...originale.values()][0]));
  const id = slugFuer(name, [...studios.keys()]);
  Object.assign(vorlage, { id, name, theme, akzent });
  vorlage.kontakt = {
    strasse: 'Musterstraße 1', plz: '00000', ort, telefon: '0123 4567000', email: `info@${id}.example`,
  };
  vorlage.seo = {
    titel: `Küchenstudio in ${ort} | ${name}`,
    beschreibung: `Ihr Küchenstudio in ${ort}: Persönliche Planung, eigene Montage und Service nach dem Einbau. Jetzt Beratungstermin vereinbaren.`,
  };
  vorlage.hero.titel = `Ihre neue Küche. Geplant in ${ort}, gebaut für Ihren Alltag.`;
  // Bewusst leer: Der Qualitäts-Check zeigt, was ein neues Studio noch braucht.
  // Aktionen und Schließtage sind Termine eines anderen Studios und gehören nicht in ein neues.
  vorlage.aktionen = [];
  vorlage.schliesstage = [];
  vorlage.nachbarorte = [];
  vorlage.stimmen = [];
  vorlage.team = [{ name: 'Name der Inhaberin oder des Inhabers', rolle: 'Inhaberin oder Inhaber', seit: 2020 }];
  studios.set(id, vorlage);
  originale.set(id, structuredClone(vorlage));
  return vorlage;
}

panels.addEventListener('submit', (ereignis) => {
  if (ereignis.target.id !== 'neu-formular') return;
  ereignis.preventDefault();
  const daten = new FormData(ereignis.target);
  const neu = erzeugeStudio({
    name: String(daten.get('name')).trim(),
    ort: String(daten.get('ort')).trim(),
    theme: String(daten.get('theme')),
    akzent: String(daten.get('akzent')),
  });
  leiste.querySelector('#wahl-studio').innerHTML = studioOptionen();
  ereignis.target.reset();
  location.hash = hashFuer(neu.id, neu.theme);
  schaltePanel('check', true);
  zeigeMeldungen([{ icon: '🆕', text: `${neu.name} ist angelegt: eine neue JSON-Datei, fertig. Der Qualitäts-Check zeigt, was noch fehlt.` }]);
});

// ---------- Konfigurator im Hero und Ansicht „Typische Website“ ----------

// Verhalten der Website (Sprünge, Farbwähler, Termin): js/website.js, gemeinsam mit den fertigen Seiten.
// Hier nur, was die Demo zusätzlich braucht: Editor abgleichen, Ansicht neu zeichnen.
verbindeWebsite(buehne, {
  // Der Farbwähler verändert das übergebene Studio; deshalb bekommt er eine Wegwerf-Kopie des angezeigten Stands.
  // Die Farbe landet über nachFarbe als Operation im Entwurf.
  studioFuer: (id) => (studios.has(id) ? structuredClone(angezeigt(studios.get(id))) : undefined),
  nachFarbe: (studio, index, feld, wert) => {
    const live = studios.get(studio.id);
    zeigeEntwurf();
    legeInEntwurf(live, [{ op: 'set', pfad: `kuechen.${index}.${feld}`, wert }]);
    const editorFeld = panels.querySelector(`[data-pfad="kuechen.${index}.${feld}"]`);
    if (editorFeld) editorFeld.value = wert;
    aktualisiereDaten(angezeigt(live));
    aktualisiereCheck(angezeigt(live));
    zeichneAenderungen(live); // Zähler und Panel: sonst gäbe „Freigeben“ eine ungezeigte Farbe mit frei
  },
  nachTerminNeu: () => zeige('datum'),
});

buehne.addEventListener('click', (ereignis) => {
  if (!ereignis.target.closest('[data-typisch-aus]')) return;
  typisch = false;
  zeige();
});

/** Faktor, mit dem alle Handy-Rahmen nebeneinander auf die Fensterbreite passen. Bei schmalen Fenstern
 *  (Faktor unter 0,65) bleibt es bei voller Größe, die Rahmen stehen dann untereinander. */
function setzeAlleZoom() {
  const anzahl = studios.size;
  // Platz für die Rahmen = Fensterbreite ohne Scrollleiste, Seitenränder und die Abstände zwischen den
  // Rahmen (die nicht mitverkleinert werden); ein Rahmen ist 414 px breit (siehe demo.css)
  const panelPlatz = parseFloat(document.documentElement.style.getPropertyValue('--panel-platz')) || 0;
  const platz = document.documentElement.clientWidth - panelPlatz - 32 - (anzahl - 1) * 40;
  const faktor = Math.min(1, platz / (anzahl * 414));
  alleStudios.style.setProperty('--alle-zoom', faktor >= 0.65 ? faktor.toFixed(3) : '1');
}

/** Misst die Demo-Leiste und legt ihre Höhe als --leiste-hoehe ab (für Anker-Sprünge und Rahmenhöhen). */
function misseLeistenhoehe() {
  const hoehe = Math.round(leiste.getBoundingClientRect().height);
  // Bei großer Schrift oder niedrigem Fenster darf die Leiste nicht mehr als 40 % der Höhe festhalten
  // (erst unter 35 % klebt sie wieder, damit sie an der Grenze nicht hin und her springt)
  // Ausnahme: Bei geöffnetem Menü bleibt der Zustand, sonst springt die Leiste samt Menü aus dem Bild,
  // wenn jemand heruntergescrollt hat (demo.css begrenzt die offene Leiste auf die Fensterhöhe).
  const menueOffen = leiste.querySelector('#leiste-menue')?.getAttribute('aria-expanded') === 'true';
  const klebt = leiste.dataset.fest !== 'nein';
  if (menueOffen) { /* Zustand beibehalten */ }
  else if (klebt && hoehe > 0.4 * window.innerHeight) leiste.dataset.fest = 'nein';
  else if (!klebt && hoehe < 0.35 * window.innerHeight) delete leiste.dataset.fest;
  // Klebt sie nicht, gibt es nichts, was Anker-Sprünge oder Panels freihalten müssten
  document.documentElement.style.setProperty('--leiste-hoehe', leiste.dataset.fest === 'nein' ? '0px' : `${hoehe}px`);
}

// Der ResizeObserver fängt Änderungen durch Fenstergröße und Umbrüche ab. Zusätzlich wird bei jedem Rendern
// und an den Stellen gemessen, die die Höhe selbst ändern (Hinweis, Menü), das ist zuverlässiger.
function beobachteLeistenhoehe() {
  misseLeistenhoehe();
  window.addEventListener('resize', () => {
    misseLeistenhoehe();
    dockePanel(); // setzt bei „Alle Studios“ auch den Zoom neu
  });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(misseLeistenhoehe).observe(leiste);
  // Schmale Fenster: Beim Scrollen schrumpft die Leiste auf eine Zeile. Zwei Schwellen, damit das Schrumpfen
  // selbst (die Seite rückt nach oben) sie nicht sofort wieder aufklappt.
  window.addEventListener('scroll', () => {
    const kompakt = leiste.hasAttribute('data-kompakt');
    if (!kompakt && window.scrollY > 320) leiste.setAttribute('data-kompakt', '');
    else if (kompakt && window.scrollY < 40) leiste.removeAttribute('data-kompakt');
  }, { passive: true });
}

// ---------- Panel „Chat“: Concierge als zweiter Eingang in den Entwurf ----------

const chats = new Map(); // Studio → {zeilen, chips, g, kiVerlauf}; nur im Speicher, nicht im localStorage
let chatPanel = null;
let chatKi = null; // Name des lokalen Modells, wenn gewählt
let chatWarte = Promise.resolve(); // Nachrichten nacheinander abarbeiten (die KI braucht Zeit)

function chatVon(studioId) {
  if (!chats.has(studioId)) {
    chats.set(studioId, { zeilen: [{ von: 'concierge', text: TEXTE.begruessung }], chips: [], g: neuesGespraech(), kiVerlauf: [] });
  }
  return chats.get(studioId);
}

function zeigeChat(live) {
  if (!chatPanel) return;
  const c = chatVon(live.id);
  chatPanel.zeigeZeilen(c.zeilen);
  chatPanel.setzeChips(c.chips);
  chatPanel.setzeBeispiele(szenarien(live));
}

function chatKontext(id) {
  const live = studios.get(id);
  const entwurf = entwuerfe.get(id);
  return { live, ops: entwurf?.ops ?? [], undoVon: entwurf?.undoVon ?? null, heute: simuliertesDatum, schema: schemaObjekt };
}

async function chatArbeite(id, text) {
  const c = chatVon(id);
  c.zeilen.push({ von: 'du', text });
  let vorgabe = null;
  if (chatKi && text.length <= 500 && !chatKontext(id).undoVon) {
    zeigeChat(studios.get(id));
    chatPanel.tippt(true);
    const vorStand = entwurfStand(studios.get(id)).daten; // Stand, auf den sich die Positionen der KI beziehen
    vorgabe = await interpretiereKI(text, vorStand, simuliertesDatum, chatKi, c.kiVerlauf, schemaObjekt);
    chatPanel.tippt(false);
    if (chats.get(id) !== c) return; // Studio wurde während des Wartens zurückgesetzt: Antwort verwerfen
    if (vorgabe) vorgabe.basis = vorStand; // gespraech.js verwirft den Vorschlag, wenn sich der Stand seither geändert hat
    if (vorgabe) c.kiVerlauf.push({ role: 'user', content: text }, { role: 'assistant', content: vorgabe.antwort });
    else c.zeilen.push({ von: 'concierge', text: 'Die lokale KI hat keine brauchbare Antwort geliefert. Ich versuche es mit den Regeln.' });
  }
  const k = chatKontext(id); // erst nach dem Warten lesen: Entwurf, Datum und Studio können sich geändert haben
  const e = spricht(c.g, text, k, vorgabe);
  c.g = e.g;
  c.chips = e.chips;
  c.zeilen.push({ von: 'concierge', text: e.antwort, entwurfAnzahl: e.entwurf?.length });
  if (e.entwurf) {
    zeigeEntwurf();
    ersetzeEntwurf(k.live, e.entwurf, 'Concierge');
    letztesPanelHtml = { entwurf: '', verlauf: '' };
    baueEditorInhalt(k.live);
    const erste = e.entwurf[0] ?? {};
    if (erste.pfad || erste.liste) nachAenderung(erste.pfad ?? erste.liste, k.live); else zeige('datum');
  }
  if (leseHash().live.id === id) zeigeChat(studios.get(id));
}

function baueChat() {
  chatPanel = baueChatPanel(document.getElementById('chat-inhalt'), {
    onSenden: (text) => {
      const id = leseHash().live.id;
      chatWarte = chatWarte.then(() => chatArbeite(id, text)).catch((fehler) => console.error(fehler));
    },
    onEntwurfAnsehen: () => { schaltePanel('aenderungen', true); },
    onKi: (modell) => { chatKi = modell || null; },
  });
  findeOllama().then((modelle) => chatPanel.setzeKi(modelle));
}

async function start() {
  for (const studio of await Promise.all(STUDIO_IDS.map(ladeStudio))) {
    studios.set(studio.id, studio);
    originale.set(studio.id, structuredClone(studio));
  }
  schemaObjekt = await schema;
  ladeGespeichertes();
  baueLeiste();
  baueChat();
  beobachteLeistenhoehe();
  window.addEventListener('hashchange', () => zeige());
  await zeige();
}

/** Zeigt statt des rohen Fehlertexts eine verständliche Meldung. Nur textContent und DOM-Aufbau, kein innerHTML. */
function zeigeLadefehler(fehler) {
  console.error(fehler);
  const kasten = document.createElement('p');
  kasten.setAttribute('role', 'alert');
  // Eigener dunkler Grund, damit die helle Schrift auch auf einem schon gerenderten hellen Theme lesbar bleibt
  kasten.style.cssText = 'margin:2rem auto;max-width:40rem;padding:1rem;background:#202020;color:#f2f2f2;font:16px/1.5 system-ui,sans-serif';
  // Die Leiste wurde nie gefüllt: keinen leeren Block und keinen reservierten Hinweisplatz stehen lassen
  leiste.hidden = true;
  document.documentElement.dataset.hinweis = 'gesehen';
  if (location.protocol === 'file:') {
    const live = 'https://julianm005.github.io/kuechenstudio-system/';
    const code = document.createElement('code');
    code.textContent = 'python -m http.server 8000';
    const url = document.createElement('code');
    url.textContent = 'http://localhost:8000';
    const link = document.createElement('a');
    link.href = live;
    link.textContent = live;
    link.style.color = '#8ab4f8';
    kasten.append('Diese Demo braucht einen kleinen Server. Im Projektordner ', code,
      ' starten und ', url, ' öffnen. Oder die Live-Version: ', link);
  } else if (fehler?.datenfehler) {
    kasten.style.whiteSpace = 'pre-line';
    kasten.textContent = fehler.message;
  } else {
    kasten.textContent = 'Die Studiodaten konnten nicht geladen werden. Bitte Seite neu laden.';
  }
  website.replaceChildren(kasten);
}

start().catch(zeigeLadefehler);
