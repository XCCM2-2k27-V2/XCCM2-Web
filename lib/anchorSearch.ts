// lib/anchorSearch.ts — Module 8 : retrouver dans le texte le passage d'un commentaire ancré.
//
// Le passage a été capturé avec doc.textBetween(from, to, ' ') : les blocs sont séparés
// par un espace. On compare donc les textes « espaces normalisés » et, si le passage
// apparaît plusieurs fois, on garde l'occurrence la plus proche de la position d'origine.

/** Morceau de texte d'un document avec la position (ProseMirror) de son premier caractère. */
export interface TextSegment {
  text: string;
  pos: number;
}

export interface AnchorRange {
  from: number;
  to: number;
}

const WS = /\s/;

/**
 * Cherche `needle` dans les segments (un segment = un nœud texte ; deux segments
 * de blocs différents doivent être séparés par `{ text: ' ', pos: -1 }`).
 */
export function findAnchorRange(segments: TextSegment[], needle: string, hint?: number | null): AnchorRange | null {
  const target = needle.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!target) return null;

  // Texte normalisé + position de chaque caractère
  let text = '';
  const positions: number[] = [];
  let lastWasSpace = true;
  for (const seg of segments) {
    for (let i = 0; i < seg.text.length; i++) {
      const ch = seg.text[i];
      const pos = seg.pos < 0 ? -1 : seg.pos + i;
      if (WS.test(ch)) {
        if (lastWasSpace) continue;
        text += ' ';
        positions.push(pos);
        lastWasSpace = true;
      } else {
        text += ch.toLowerCase();
        positions.push(pos);
        lastWasSpace = false;
      }
    }
  }

  let best: AnchorRange | null = null;
  let bestDistance = Infinity;
  for (let idx = text.indexOf(target); idx !== -1; idx = text.indexOf(target, idx + 1)) {
    const start = firstReal(positions, idx, idx + target.length, 1);
    const end = firstReal(positions, idx + target.length - 1, idx - 1, -1);
    if (start === -1 || end === -1) continue;
    const range = { from: start, to: end + 1 };
    const distance = hint == null ? 0 : Math.abs(range.from - hint);
    if (distance < bestDistance) {
      best = range;
      bestDistance = distance;
      if (distance === 0) break;
    }
  }
  return best;
}

function firstReal(positions: number[], from: number, stop: number, step: 1 | -1) {
  for (let i = from; i !== stop; i += step) {
    if (positions[i] >= 0) return positions[i];
  }
  return -1;
}
