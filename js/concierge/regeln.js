// regeln.js – Regelbasierter Interpreter für Öffnungszeiten und Schließzeiten.
// Erzeugt nie HTML, nur Operationen (set/add/remove per Pfad und Listenindex) relativ zum übergebenen Stand.
// Ergebnis von interpretiere(): null (nicht verstanden) | { antwort, chips?, offen? } (Rückfrage/Fehler) | { ops, antwort }.
import { TAGNAMEN } from '../aenderung.js';
import { deKurz, tageZwischen } from '../zeit.js';
import { interpretiereInhalte } from './inhalte.js';
import { interpretiereKueche } from './kueche.js';
import { korrigiere } from './sprache.js';
import { findeDaten, findeWochentage, findeZeiten, kurzZeit } from './datum.js';

const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const NACH = ' Schauen Sie kurz in die Vorschau. Passt das so?';

// ---------- Hauptfunktion ----------

export function interpretiere(eingabe, daten, heute) {
  eingabe = korrigiere(eingabe); // Umlaute und kleine Tippfehler bei Stichwörtern ausgleichen
  const text = (eingabe ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!text) return null;

  const kueche = interpretiereKueche(eingabe, text, daten);
  if (kueche) return kueche;

  // Aktionen, Team, Telefon, FAQ (eindeutige Stichwörter, deshalb zuerst)
  const inhalt = interpretiereInhalte(eingabe, text, daten, heute, findeDaten);
  if (inhalt) return inhalt;

  const geschlossen = /geschlossen|\bzu\b|ruhetag|nicht (?:mehr )?(?:da|offen)|schließen|schliessen|betriebsferien|ferien|urlaub|inventur|umbau|winterpause|sommerpause|brückentag|feiertag|\bpause\b/.test(text);
  const ferien = /betriebsferien|ferien|urlaub|inventur|umbau|brückentag|winterpause|sommerpause|feiertag|\bpause\b/.test(text);
  const { daten: dat, rest, fehler } = findeDaten(text, heute);
  if (fehler) return { antwort: fehler };
  // „Am Samstag … ab sofort/künftig …“ meint jeden Samstag, nicht nur den nächsten
  const dauerhaft = /\b(?:ab sofort|ab jetzt|ab heute|künftig|zukünftig|in zukunft|immer)\b/.test(text);
  const kalender = dat.filter((d) => d.art === 'kalender' || d.art === 'monat' || (d.art === 'tag' && !dauerhaft));
  const zeiten = findeZeiten(rest);
  const tage = findeWochentage(rest);
  if (dauerhaft && !tage.length) tage.push(...new Set(dat.filter((d) => d.art === 'tag').map((d) => d.kuerzel)));
  const hatZeit = !!(zeiten.von || zeiten.bis || zeiten.ungueltig);

  // Schließzeitraum: Datum(e) plus Schließ-Stichwort, ohne Uhrzeiten. Ein bloßer Zeitraum reicht auch,
  // aber nicht, wenn von einer Aktion die Rede ist: Die soll nie still zur Schließzeit werden.
  const zeitraum = kalender.length >= 2 && !/aktion/.test(text);
  if (kalender.length && (geschlossen || zeitraum) && !hatZeit) return schliesszeitraum(kalender, text, ferien, daten, heute);

  // Öffnungszeiten: wiederkehrender Wochentag plus Uhrzeit oder "geschlossen"
  if (tage.length && (hatZeit || geschlossen)) return oeffnungszeiten(tage, zeiten, geschlossen, dat, daten, heute);
  if (/öffnungszeit/.test(text)) {
    return { antwort: 'Für welchen Wochentag möchten Sie die Öffnungszeit ändern, und bis wann oder ab wann soll geöffnet sein? Zum Beispiel: „Samstags nur noch bis 14 Uhr“.' };
  }
  return null;
}

function schliesszeitraum(kalender, text, ferien, daten, heute) {
  const von = kalender[0];
  const bis = kalender[1] ?? von;
  if (!kalender[1] && /\bab\b/.test(text.slice(Math.max(0, von.idx - 4), von.idx))) {
    return { antwort: `Bis wann soll ab dem ${deKurz(von.iso, von.datum.getFullYear())} geschlossen bleiben? Zum Beispiel: „Vom ${von.datum.getDate()}.${von.datum.getMonth() + 1}. bis 2.1. Betriebsferien“.` };
  }
  if (bis.iso < von.iso) return { antwort: 'Das Ende liegt vor dem Beginn. Bitte nennen Sie den Zeitraum noch einmal, zum Beispiel „Vom 24.12. bis 1.1.“.' };
  // Ohne Jahr gilt das nächste Vorkommen: „5.1. bis 2.1.“ ergäbe ein Jahr Schließzeit, das war nicht gemeint.
  if (tageZwischen(von.datum, bis.datum) > 100) {
    return { antwort: 'Das Ende liegt vor dem Beginn oder der Zeitraum ist ungewöhnlich lang. Bitte nennen Sie ihn noch einmal, zum Beispiel „Vom 24.12. bis 1.1.“.' };
  }

  const pos = daten.schliesstage.findIndex((s) => s.von === von.iso && s.bis === bis.iso);
  if (pos >= 0) return schliesszeitVorhanden(daten.schliesstage[pos], pos, von.datum.getFullYear(), heute);

  const wegen = /wegen ([a-zäöüß ]+?)(?:[.!?,]|$)/.exec(text);
  const grund = wegen ? gross(wegen[1].trim())
    : /betriebsferien/.test(text) ? 'Betriebsferien'
    : /winterpause/.test(text) ? 'Winterpause'
    : /sommerpause/.test(text) ? 'Sommerpause'
    : /urlaub/.test(text) ? 'Urlaub'
    : /inventur/.test(text) ? 'Inventur'
    : /umbau/.test(text) ? 'Umbau'
    : /brückentag/.test(text) ? 'Brückentag'
    : /feiertag/.test(text) ? 'Feiertag'
    : /ferien/.test(text) ? 'Betriebsferien'
    : /\bpause\b/.test(text) ? 'Pause'
    : 'Geschlossen';

  const jahr = von.datum.getFullYear();
  const zeitraum = von.iso === bis.iso
    ? `am ${deKurz(von.iso, jahr)}${jahr === bis.datum.getFullYear() ? '' : ''}`
    : `vom ${deKurz(von.iso, jahr)} bis ${deKurz(bis.iso, jahr)}`;
  return {
    ops: [{ op: 'add', liste: 'schliesstage', eintrag: { von: von.iso, bis: bis.iso, grund } }],
    antwort: `Ich habe die Schließzeit eingetragen: ${zeitraum} (${grund}). Schauen Sie kurz in die Vorschau. Passt das so?`,
  };
}

function schliesszeitVorhanden(s, pos, jahr, heute) {
  const wort = `${deKurz(s.von, jahr)} bis ${deKurz(s.bis, jahr)} (${s.grund})`;
  const neuerZeitraum = (antwort) => {
    const { daten: dat, fehler } = findeDaten(korrigiere(antwort).toLowerCase(), heute);
    if (fehler) return { antwort: fehler };
    const k = dat.filter((d) => d.art === 'kalender' || d.art === 'monat');
    if (!k.length) return null;
    const von = k[0];
    const bis = k[1] ?? k[0];
    if (bis.iso < von.iso) return { antwort: 'Das Ende liegt vor dem Beginn. Bitte nennen Sie den Zeitraum noch einmal, zum Beispiel „Vom 27.12. bis 5.1.“.' };
    return {
      ops: [['von', von.iso], ['bis', bis.iso]].filter(([feld, wert]) => s[feld] !== wert)
        .map(([feld, wert]) => ({ op: 'set', pfad: `schliesstage.${pos}.${feld}`, wert })),
      antwort: `Ich habe die Schließzeit „${s.grund}“ auf ${deKurz(von.iso, von.datum.getFullYear())} bis ${deKurz(bis.iso, von.datum.getFullYear())} geändert.${NACH}`,
    };
  };
  return {
    antwort: `Diese Schließzeit steht schon auf Ihrer Website: ${wort}. Möchten Sie sie entfernen oder einen anderen Zeitraum eintragen?`,
    chips: [{ text: 'Entfernen' }, { text: 'Anderer Zeitraum' }],
    offen: (antwort) => {
      const x = antwort.toLowerCase();
      if (/entfern|lösch|streich/.test(x)) {
        return { ops: [{ op: 'remove', liste: 'schliesstage', position: pos }], antwort: `Ich habe die Schließzeit ${wort} entfernt.${NACH}` };
      }
      const direkt = neuerZeitraum(antwort);
      if (direkt) return direkt;
      if (/änder|ander|verschieb|statt/.test(x)) {
        return { antwort: 'Welcher Zeitraum soll gelten? Zum Beispiel: „Vom 27.12. bis 5.1.“', offen: neuerZeitraum };
      }
      return null;
    },
  };
}

function oeffnungszeiten(tage, zeiten, geschlossen, dat, daten, heute) {
  if (zeiten.ungueltig) {
    return { antwort: 'Diese Uhrzeit gibt es leider nicht. Bitte nennen Sie die Zeit zwischen 0 und 23 Uhr, zum Beispiel „bis 14 Uhr“ oder „von 9 bis 18 Uhr“.' };
  }
  const ops = [];
  const beschr = [];
  for (const t of tage) {
    const name = `${TAGNAMEN[t]}s`;
    const alt = daten.oeffnungszeiten[t];
    if (!zeiten.von && !zeiten.bis) {
      ops.push({ op: 'set', pfad: `oeffnungszeiten.${t}`, wert: null });
      beschr.push(`${name} jetzt geschlossen`);
      continue;
    }
    const von = zeiten.von ?? alt?.[0];
    const bis = zeiten.bis ?? alt?.[1];
    if (!von || !bis) {
      return {
        antwort: `${TAGNAMEN[t]}s sind Sie bisher geschlossen. Von wann bis wann soll geöffnet sein? Zum Beispiel: „${name} von 10 bis 14 Uhr“.`,
        offen: (antwort) => interpretiere(`${name} ${antwort}`, daten, heute),
      };
    }
    ops.push({ op: 'set', pfad: `oeffnungszeiten.${t}`, wert: [von, bis] });
    const was = `${kurzZeit(von)}–${kurzZeit(bis)} Uhr`;
    const gruppe = beschr.find((b) => b.was === was);
    if (gruppe) gruppe.namen.push(name);
    else beschr.push({ was, namen: [name] });
  }
  // Gleiche Zeiten zusammenfassen: "Montags, Dienstags und Mittwochs jetzt 9–18 Uhr"
  for (let i = 0; i < beschr.length; i++) {
    const b = beschr[i];
    if (typeof b === 'string') continue;
    const n = b.namen;
    beschr[i] = `${n.length > 1 ? `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}` : n[0]} jetzt ${b.was}`;
  }
  const datumHinweis = dat.some((d) => d.art === 'monat' || d.art === 'kalender')
    ? ' Hinweis: Die Änderung gilt ab der Freigabe, eine Terminsteuerung gibt es dafür nicht.' : '';
  return {
    ops,
    antwort: `Ich habe die Öffnungszeiten angepasst: ${beschr.join('; ')}. Schauen Sie kurz in die Vorschau. Passt das so?${datumHinweis}`,
  };
}
