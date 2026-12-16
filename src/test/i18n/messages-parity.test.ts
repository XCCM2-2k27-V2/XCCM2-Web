import { describe, it, expect } from 'vitest';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Garde-fou des traductions : une clé ajoutée dans une langue doit exister dans l'autre,
 * sans texte vide, avec les mêmes paramètres. Sinon l'interface affiche une clé brute
 * (« auth.xyz ») ou plante à l'affichage dès qu'on change de langue.
 */
type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else Object.assign(out, leaves(value, path));
  }
  return out;
}

// Paramètres ICU « {nom} » et balises de texte enrichi « <strong> » : doivent être identiques.
const tokens = (text: string) =>
  [...(text.match(/\{[A-Za-z0-9_]+\}|<\/?[a-z]+>/g) ?? [])].sort();

const frLeaves = leaves(fr as unknown as Tree);
const enLeaves = leaves(en as unknown as Tree);

describe('messages fr / en', () => {
  it('ont exactement les mêmes clés', () => {
    const missingInEn = Object.keys(frLeaves).filter((k) => !(k in enLeaves));
    const missingInFr = Object.keys(enLeaves).filter((k) => !(k in frLeaves));
    expect({ missingInEn, missingInFr }).toEqual({ missingInEn: [], missingInFr: [] });
  });

  it('ne contiennent aucun texte vide', () => {
    const empty = [...Object.entries(frLeaves), ...Object.entries(enLeaves)]
      .filter(([, text]) => text.trim() === '')
      .map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it('utilisent les mêmes paramètres et balises dans les deux langues', () => {
    const mismatches = Object.keys(frLeaves)
      .filter((k) => k in enLeaves)
      .filter((k) => JSON.stringify(tokens(frLeaves[k])) !== JSON.stringify(tokens(enLeaves[k])))
      .map((k) => `${k} : fr=${JSON.stringify(tokens(frLeaves[k]))} en=${JSON.stringify(tokens(enLeaves[k]))}`);
    expect(mismatches).toEqual([]);
  });
});
