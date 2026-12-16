import { describe, it, expect } from 'vitest';
import { findAnchorRange } from '@/lib/anchorSearch';

describe('findAnchorRange', () => {
  it('trouve un passage dans un seul nœud texte', () => {
    const r = findAnchorRange([{ text: 'Un algorithme est une suite finie', pos: 1 }], 'algorithme');
    expect(r).toEqual({ from: 4, to: 14 });
  });

  it('traverse plusieurs blocs et ignore la casse et les espaces multiples', () => {
    const segs = [
      { text: 'Fin du premier', pos: 1 },
      { text: ' ', pos: -1 },
      { text: 'Début   du second', pos: 20 },
    ];
    const r = findAnchorRange(segs, 'premier début du');
    expect(r).toEqual({ from: 8, to: 30 });
  });

  it("choisit l'occurrence la plus proche de la position d'origine", () => {
    const segs = [{ text: 'boucle puis boucle puis boucle', pos: 1 }];
    expect(findAnchorRange(segs, 'boucle', 14)).toEqual({ from: 13, to: 19 });
    expect(findAnchorRange(segs, 'boucle', null)).toEqual({ from: 1, to: 7 });
  });

  it('renvoie null si le passage a disparu', () => {
    expect(findAnchorRange([{ text: 'texte réécrit', pos: 1 }], 'ancien passage')).toBeNull();
    expect(findAnchorRange([{ text: 'abc', pos: 1 }], '   ')).toBeNull();
  });
});
