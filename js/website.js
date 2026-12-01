// website.js – Verhalten der Website selbst: Sprung zu Abschnitten, Farbwähler im Hero, Terminformular.
// Gemeinsam für die Demo (app.js) und die fertig gebauten Seiten (seite.js). Kein Zustand außer dem DOM:
// welches Studio gemeint ist, sagt der Aufrufer über studioFuer.

import { esc } from './render.js';
import { kuechenSVG } from './kitchen-art.js';
import { parseDatum } from './zeit.js';
import { terminAuswahl, langesDatum } from './termin.js';

/**
 * Hängt die Website-Listener einmal an die Wurzel (Ereignisse blubbern nach oben, spätere Neuzeichnungen
 * des Inhalts brauchen keine neuen Listener).
 * @param {HTMLElement} wurzel
 * @param {object} optionen
 * @param {(id: string) => object|undefined} optionen.studioFuer  liefert das Studio zur ID; ohne Studio tun Farbwähler
 *   und Wunschtag-Wechsel nichts
 * @param {(studio: object, index: number, feld: string, wert: string) => void} [optionen.nachFarbe]
 *   nach einer Farbänderung (die Demo gleicht damit den Editor ab)
 * @param {(formular: HTMLFormElement) => void} [optionen.nachTerminNeu]  „Neue Anfrage“ nach der Danke-Ansicht
 */
export function verbindeWebsite(wurzel, { studioFuer, nachFarbe, nachTerminNeu }) {
  // Sprung innerhalb der Seite: scrollt zum Abschnitt, ohne den Hash (= Zustand der Demo) zu ändern.
  wurzel.addEventListener('click', (ereignis) => {
    const link = ereignis.target.closest('[data-scroll]');
    if (link) {
      ereignis.preventDefault();
      const ziel = document.getElementById(link.dataset.scroll);
      if (!ziel) return;
      const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const behaelter = ziel.closest('.website');
      const scrollt = getComputedStyle(behaelter).overflowY === 'auto';
      if (scrollt) {
        // Handy-Rahmen: nur im Rahmen scrollen, nicht die ganze Seite
        const oben = ziel.getBoundingClientRect().top - behaelter.getBoundingClientRect().top + behaelter.scrollTop;
        behaelter.scrollTo({ top: oben, behavior: ruhig ? 'auto' : 'smooth' });
      } else {
        ziel.scrollIntoView({ behavior: ruhig ? 'auto' : 'smooth', block: 'start' });
      }
      ziel.focus({ preventScroll: true });
      return;
    }
    const neu = ereignis.target.closest('[data-termin-neu]');
    if (neu) nachTerminNeu?.(neu.closest('form'));
  });

  // Farbwähler im Hero: Nur die Bilder neu zeichnen, damit der Farbwähler nicht verschwindet
  wurzel.addEventListener('input', (ereignis) => {
    const eingabe = ereignis.target.closest('.konfig input[data-farbe]');
    if (!eingabe) return;
    const konfig = eingabe.closest('.konfig');
    const studio = studioFuer(konfig.dataset.studio);
    if (!studio) return;
    const index = studio.kuechen.findIndex((k) => k.id === konfig.dataset.kueche);
    const kueche = studio.kuechen[index];
    kueche[eingabe.dataset.farbe] = eingabe.value;
    const seite = eingabe.closest('.website');
    const heroBild = seite.querySelector('.hero-bild > svg');
    if (heroBild) heroBild.outerHTML = kuechenSVG(kueche);
    const galerieBild = seite.querySelector(`.kueche[data-kueche="${CSS.escape(kueche.id)}"] .kueche-bild`);
    if (galerieBild) galerieBild.innerHTML = kuechenSVG(kueche);
    nachFarbe?.(studio, index, eingabe.dataset.farbe, eingabe.value);
  });

  // Wunschtag geändert: passende Uhrzeiten und Hinweise (Ruhetag, Betriebsferien) neu berechnen
  wurzel.addEventListener('change', (ereignis) => {
    const datumFeld = ereignis.target.closest('.termin-datum');
    if (!datumFeld) return;
    const formular = datumFeld.closest('form');
    const studio = studioFuer(formular.dataset.studio);
    if (!studio) return;
    const zeitFeld = formular.querySelector('.termin-zeit');
    const hinweis = formular.querySelector('.termin-hinweis');
    if (!datumFeld.value) {
      zeitFeld.innerHTML = '';
      hinweis.textContent = 'Bitte einen Wunschtag wählen.';
      return;
    }
    const auswahl = terminAuswahl(studio, parseDatum(datumFeld.value), parseDatum(formular.dataset.heute));
    zeitFeld.innerHTML = auswahl.slots.map((z) => `<option>${esc(z)} Uhr</option>`).join('');
    hinweis.textContent = auswahl.hinweis;
  });

  // Abschicken: es wird nichts gesendet, die Bestätigung zeigt nur den Ablauf.
  // Braucht kein Studio; ohne diesen Handler würde der Browser die Seite neu laden.
  wurzel.addEventListener('submit', (ereignis) => {
    const formular = ereignis.target.closest('.termin-formular');
    if (!formular) return;
    ereignis.preventDefault();
    const daten = new FormData(formular);
    formular.innerHTML = `
    <div class="termin-danke" role="status" tabindex="-1">
      <h3>Vielen Dank, ${esc(daten.get('name'))}!</h3>
      <p>Ihre Anfrage für <strong>${esc(langesDatum(daten.get('tag')))}, ${esc(daten.get('zeit'))}</strong>
        wäre jetzt bei uns eingegangen. Sie würden eine Bestätigung per E-Mail erhalten.</p>
      <ul class="termin-zusammenfassung">
        <li>Beratung: ${esc(daten.get('beratung'))}</li>
        <li>Thema: ${esc(daten.get('projekt'))}</li>
        <li>Küche gewünscht: ${esc(daten.get('zeitraum'))}</li>
      </ul>
      <p class="klein-hinweis">Demo: Es wurde nichts gesendet oder gespeichert.</p>
      <button type="button" class="btn btn-zweit" data-termin-neu>Neue Anfrage</button>
    </div>`;
    formular.querySelector('.termin-danke').focus();
  });
}
