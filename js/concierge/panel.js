// panel.js – Oberfläche des Panels „Chat“. Enthält keine Logik zum Verstehen von Nachrichten (die liegt in
// gespraech.js) und liest nie die Uhr. Nutzertexte kommen nur per textContent in die Seite.

const el = (tag, klasse, text) => {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
};

/**
 * Baut den Inhalt des Panels in `wurzel`.
 * hooks: onSenden(text), onEntwurfAnsehen(), onKi(wert) – wert ist '' (Regeln) oder ein Modellname.
 * Zeile = { von: 'du' | 'concierge', text: string, entwurfAnzahl?: number }
 */
export function baueChatPanel(wurzel, hooks) {
  wurzel.replaceChildren();
  const hinweis = el('p', 'panel-unter', 'Der Chat ändert nichts direkt. Vorschläge landen als Entwurf im Panel „Änderungen“; dort prüfst du sie und gibst sie frei. Der Chat gilt für das gewählte Studio.');
  const kiBox = el('label', 'chat-ki');
  kiBox.hidden = true;
  const protokoll = el('ol', 'chat-protokoll');
  protokoll.setAttribute('role', 'log');
  protokoll.setAttribute('aria-live', 'polite');
  protokoll.setAttribute('aria-label', 'Gespräch mit dem Concierge');
  protokoll.tabIndex = 0;
  const chips = el('div', 'chat-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Schnellantworten');
  const form = el('form', 'chat-form');
  const label = el('label', 'chat-label', 'Nachricht an den Concierge');
  label.htmlFor = 'chat-text';
  const feld = el('input', 'chat-text');
  feld.type = 'text';
  feld.id = 'chat-text';
  feld.maxLength = 500;
  feld.autocomplete = 'off';
  feld.placeholder = 'z. B. Samstags nur noch bis 14 Uhr';
  const senden = el('button', 'editor-knopf', 'Senden');
  senden.type = 'submit';
  form.append(label, feld, senden);
  const beispieleTitel = el('p', 'chat-beispiele-titel', 'Beispiele ausprobieren');
  const beispiele = el('div', 'chat-beispiele');
  beispiele.setAttribute('role', 'group');
  beispiele.setAttribute('aria-label', 'Beispiele');
  wurzel.append(hinweis, kiBox, protokoll, chips, form, beispieleTitel, beispiele);

  const schick = (text) => {
    text = text.trim();
    if (!text) return;
    feld.value = '';
    hooks.onSenden(text);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); schick(feld.value); });

  const knopf = (text, auf) => {
    const b = el('button', 'chat-knopf', text);
    b.type = 'button';
    b.addEventListener('click', auf);
    return b;
  };

  function zeileBauen(z) {
    const li = el('li', `chat-zeile chat-${z.von}`);
    li.append(el('span', 'chat-wer', z.von === 'du' ? 'Du' : 'Concierge'), el('p', 'chat-text-zeile', z.text));
    if (z.entwurfAnzahl) {
      li.append(knopf(`Entwurf ansehen (${z.entwurfAnzahl} ${z.entwurfAnzahl === 1 ? 'Änderung' : 'Änderungen'})`, () => hooks.onEntwurfAnsehen()));
    }
    return li;
  }

  return {
    zeigeZeilen(zeilen) {
      protokoll.replaceChildren(...zeilen.map(zeileBauen));
      protokoll.scrollTop = protokoll.scrollHeight;
    },
    fuegeHinzu(z) {
      protokoll.append(zeileBauen(z));
      protokoll.scrollTop = protokoll.scrollHeight;
    },
    setzeChips(liste) {
      chips.replaceChildren(...liste.map((c) => knopf(c.kurz ?? c.text, () => schick(c.text))));
    },
    setzeBeispiele(liste) {
      beispiele.replaceChildren(...liste.map((s) => knopf(s.kurz, () => schick(s.text))));
    },
    /** Auswahl „Regeln“ oder ein lokales Modell; ohne Modelle bleibt sie unsichtbar. */
    setzeKi(modelle) {
      kiBox.hidden = !modelle.length;
      if (!modelle.length) return;
      const wahl = el('select', 'chat-ki-wahl');
      wahl.append(new Option('Regeln (Standard)', ''), ...modelle.map((m) => new Option(`Lokale KI: ${m}`, m)));
      wahl.addEventListener('change', () => hooks.onKi(wahl.value));
      kiBox.replaceChildren(el('span', null, 'Interpreter (nur lokal) '), wahl);
    },
    tippt(an) {
      protokoll.querySelector('.chat-tippt')?.remove();
      if (!an) return;
      const li = el('li', 'chat-zeile chat-concierge chat-tippt');
      li.append(el('span', 'chat-wer', 'Concierge'), el('p', 'chat-text-zeile', 'Concierge schreibt …'));
      protokoll.append(li);
    },
    fokus() { feld.focus(); },
  };
}
