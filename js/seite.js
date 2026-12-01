// seite.js – läuft auf den fertig gebauten Seiten (build.mjs). Das HTML ist schon vollständig und lesbar.
// Hier werden nur die zeitabhängigen Teile („Inseln“) mit dem echten Berliner Datum und der echten Uhrzeit
// neu gerendert und das Verhalten der Website angeschaltet. Geht etwas schief (offline, 404), bleibt die
// Seite im Stand des Builds: kein Fehlerdialog, nichts geht kaputt.
// Zusammen mit app.js und build.mjs eine der drei Stellen, die die Uhr lesen.

import { berlinJetzt } from './zeit.js';
import { renderInsel, pfadRouten } from './render.js';
import { verbindeWebsite } from './website.js';
import { passeUeberschriftenAn, beobachteBreite } from './passend.js';

const seite = document.querySelector('main.website[data-studio]');
let studio; // erst nach dem Laden gesetzt; solange bleiben Farbwähler und Wunschtag ohne Wirkung
let optionen;

function rendereInsel(huelle) {
  if (!optionen) return; // Daten nicht geladen: die Seite bleibt im Stand des Builds
  huelle.innerHTML = renderInsel(huelle.dataset.insel, studio, optionen);
}

async function start() {
  const antwort = await fetch(seite.dataset.daten);
  if (!antwort.ok) return;
  const daten = await antwort.json();
  const { heute, minuten } = berlinJetzt(new Date());
  const ort = daten.nachbarorte.find((o) => o.slug === seite.dataset.ort) ?? null;
  // Erst setzen, wenn alles da ist: ein halber Zustand würde beim Neurendern werfen
  optionen = { theme: daten.theme, heute, minuten, ort, routen: pfadRouten(Number(seite.dataset.tiefe)) };
  studio = daten;
  for (const huelle of seite.querySelectorAll('[data-insel]')) rendereInsel(huelle);
  passeUeberschriftenAn(seite);
}

if (seite) {
  verbindeWebsite(seite, {
    studioFuer: () => studio,
    // „Neue Anfrage“ nach der Danke-Ansicht: nur die Termin-Insel frisch rendern
    nachTerminNeu: () => rendereInsel(seite.querySelector('[data-insel="termin"]')),
  });
  beobachteBreite(seite);
  passeUeberschriftenAn(seite);
  start().catch(() => {}); // bewusst still: die Seite bleibt im Stand des Builds
}
