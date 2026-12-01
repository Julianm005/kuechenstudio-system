// text.js – Kleine reine Textfunktionen, die mehrere Module brauchen.

/** HTML-Sonderzeichen entschärfen (alle Texte aus dem JSON laufen hier durch). */
export function esc(text) {
  return String(text).replace(/[&<>"']/g, (z) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]
  ));
}
