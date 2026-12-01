// felder.js – Welche Stellen der Studiodaten der Chat ändern darf.
// Die Pfade kommen aus dem Schema (data/studio.schema.json), nicht aus einer eigenen Liste: Ein Pfad, den es
// im Schema nicht gibt, kann der Chat nie anfassen. Dazu kommen Bereiche, die bewusst das Team pflegt.

/** Bereiche, die der Chat nicht ändert (Antwort: „Das ändere ich nicht selbst“). */
export const TEAM_BEREICHE = ['id', 'theme', 'akzent', 'bundesland', 'seo', 'hero', 'vorteile', 'stimmen'];

/** Schema-Knoten zu einem Pfad („team.1.rolle“) oder null, wenn der Pfad im Schema nicht vorkommt. */
function knotenFuer(schema, pfad) {
  let knoten = schema;
  for (const teil of pfad.split('.')) {
    if (knoten?.type === 'array') {
      if (!/^\d+$/.test(teil)) return null;
      knoten = knoten.items;
    } else if (knoten?.properties && Object.hasOwn(knoten.properties, teil)) {
      knoten = knoten.properties[teil];
    } else {
      return null;
    }
  }
  return knoten ?? null;
}

/**
 * Darf der Chat diese Operation in den Entwurf legen?
 * `set` auf vorhandene Schemapfade, `add`/`remove` auf Listen; Team-Bereiche gesperrt; Küchen nur hinzufügen.
 */
export function erlaubtImChat(op, schema) {
  if (!op || typeof op !== 'object') return false;
  const pfad = op.op === 'set' ? op.pfad : (op.op === 'add' || op.op === 'remove') ? op.liste : null;
  if (typeof pfad !== 'string' || !pfad) return false;
  if (TEAM_BEREICHE.includes(pfad.split('.')[0])) return false;
  const knoten = knotenFuer(schema, pfad);
  if (!knoten) return false;
  if (op.op === 'set') return !pfad.startsWith('kuechen');
  if (knoten.type !== 'array') return false;
  return op.op === 'add' || !pfad.startsWith('kuechen');
}
