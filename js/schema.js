// Prüft Daten gegen ein JSON-Schema (Draft 2020-12, nur die unten genannten Schlüsselwörter).
// Reine Funktion ohne DOM: läuft im Browser (Demo) und in Node (Build, Tests).
// Das Schema prüft die Form (Felder, Typen, Muster), nicht die Qualität des Inhalts; das macht check.js.

const BEKANNT = new Set([
  '$schema', 'title', 'description',
  'type', 'required', 'properties', 'additionalProperties', 'items',
  'enum', 'pattern', 'minimum', 'maximum', 'minItems', 'maxItems',
]);

const typVon = (wert) => {
  if (wert === null) return 'null';
  if (Array.isArray(wert)) return 'array';
  return typeof wert;
};

const passtZuTyp = (wert, typ) => {
  const echt = typVon(wert);
  if (typ === 'integer') return Number.isInteger(wert);
  if (typ === 'number') return echt === 'number' && Number.isFinite(wert);
  return echt === typ;
};

const TYPNAMEN = {
  string: 'Text', number: 'Zahl', integer: 'ganze Zahl', boolean: 'Wahrheitswert',
  object: 'Objekt', array: 'Liste', null: 'null',
};

const anzeige = (wert) => {
  const t = typVon(wert);
  return t === 'number' && Number.isInteger(wert) ? 'ganze Zahl' : (TYPNAMEN[t] ?? t);
};

export function validiere(daten, schema) {
  const fehler = [];
  pruefe(daten, schema, '', fehler);
  return fehler;
}

function pruefe(wert, schema, pfad, fehler) {
  for (const schluessel of Object.keys(schema)) {
    if (!BEKANNT.has(schluessel)) throw new Error(`Schema-Schlüsselwort „${schluessel}“ wird nicht unterstützt.`);
  }
  const ort = pfad || '(Wurzel)';
  const melde = (text) => fehler.push(`${ort}: ${text}`);

  if (schema.type !== undefined) {
    const erlaubt = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!erlaubt.some((t) => passtZuTyp(wert, t))) {
      melde(`erwartet ${erlaubt.map((t) => TYPNAMEN[t] ?? t).join(' oder ')}, gefunden ${anzeige(wert)}`);
      return;
    }
  }
  if (schema.enum && !schema.enum.includes(wert)) {
    melde(`muss einer von ${schema.enum.map((e) => `„${e}“`).join(', ')} sein`);
  }
  if (typeof wert === 'string' && schema.pattern && !new RegExp(schema.pattern).test(wert)) {
    melde(`„${wert}“ hat nicht das erwartete Format`);
  }
  if (typeof wert === 'number') {
    if (schema.minimum !== undefined && wert < schema.minimum) melde(`mindestens ${schema.minimum}, gefunden ${wert}`);
    if (schema.maximum !== undefined && wert > schema.maximum) melde(`höchstens ${schema.maximum}, gefunden ${wert}`);
  }
  if (Array.isArray(wert)) {
    if (schema.minItems !== undefined && wert.length < schema.minItems) melde(`mindestens ${schema.minItems} Einträge, gefunden ${wert.length}`);
    if (schema.maxItems !== undefined && wert.length > schema.maxItems) melde(`höchstens ${schema.maxItems} Einträge, gefunden ${wert.length}`);
    if (schema.items) wert.forEach((eintrag, i) => pruefe(eintrag, schema.items, `${pfad}[${i}]`, fehler));
  }
  if (typVon(wert) === 'object') {
    const props = schema.properties ?? {};
    for (const name of schema.required ?? []) {
      if (!Object.hasOwn(wert, name)) fehler.push(`${pfad ? `${pfad}.` : ''}${name}: Pflichtfeld fehlt`);
    }
    for (const name of Object.keys(wert)) {
      const unterpfad = pfad ? `${pfad}.${name}` : name;
      if (Object.hasOwn(props, name)) pruefe(wert[name], props[name], unterpfad, fehler);
      else if (schema.additionalProperties === false) fehler.push(`${unterpfad}: unbekanntes Feld`);
    }
  }
}
