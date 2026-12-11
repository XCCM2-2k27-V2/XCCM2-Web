/**
 * Fonctions pures de la table des matières : parcours, recherche et mise à
 * jour de l'arbre Partie > Chapitre > Paragraphe > Notion.
 * Aucune dépendance React : tout est testable isolément.
 */
import type { Part, Chapter, Paragraph, Notion } from '@/services/structureService';

export type TocItemType = 'part' | 'chapter' | 'paragraph' | 'notion';

export interface FlatTocItem {
  id: string;
  type: TocItemType;
  depth: number;
  data: any;
}

/** Identifiant d'un granule, quel que soit son type. */
export const granuleId = (item: any): string =>
  item?.part_id || item?.chapter_id || item?.para_id || item?.notion_id;

/** Titre d'un granule selon son type. */
export const granuleTitle = (type: TocItemType, item: any): string => {
  if (!item) return '';
  switch (type) {
    case 'part': return item.part_title || '';
    case 'chapter': return item.chapter_title || '';
    case 'paragraph': return item.para_name || '';
    case 'notion': return item.notion_name || '';
  }
};

/** Clé utilisée dans `expandedItems` pour un granule. */
export const expandKey = (type: TocItemType, id: string) => `${type}-${id}`;

export interface GranuleLocation {
  part: Part;
  chapter?: Chapter;
  paragraph?: Paragraph;
  notion?: Notion;
  item: Part | Chapter | Paragraph | Notion;
}

/** Retrouve un granule et ses ancêtres dans la structure. */
export function findGranule(structure: Part[], type: TocItemType, id: string): GranuleLocation | null {
  for (const part of structure || []) {
    if (type === 'part') {
      if (part.part_id === id) return { part, item: part };
      continue;
    }
    for (const chapter of part.chapters || []) {
      if (type === 'chapter') {
        if (chapter.chapter_id === id) return { part, chapter, item: chapter };
        continue;
      }
      for (const paragraph of chapter.paragraphs || []) {
        if (type === 'paragraph') {
          if (paragraph.para_id === id) return { part, chapter, paragraph, item: paragraph };
          continue;
        }
        const notion = paragraph.notions?.find(n => n.notion_id === id);
        if (notion) return { part, chapter, paragraph, notion, item: notion };
      }
    }
  }
  return null;
}

/** Clés à déplier pour rendre un granule visible (ses ancêtres, pas lui-même). */
export function ancestorExpandKeys(structure: Part[], type: TocItemType, id: string): string[] {
  const loc = findGranule(structure, type, id);
  if (!loc) return [];
  const keys: string[] = [];
  if (type !== 'part') keys.push(expandKey('part', loc.part.part_id));
  if ((type === 'paragraph' || type === 'notion') && loc.chapter) keys.push(expandKey('chapter', loc.chapter.chapter_id));
  if (type === 'notion' && loc.paragraph) keys.push(expandKey('paragraph', loc.paragraph.para_id));
  return keys;
}

/** Enfants directs d'un parent (copie), pour un type d'élément donné. */
export function childrenOf(structure: Part[], type: TocItemType, parentId: string | null): any[] {
  if (type === 'part') return [...(structure || [])];
  if (!parentId) return [];
  if (type === 'chapter') {
    return [...(structure.find(p => p.part_id === parentId)?.chapters || [])];
  }
  if (type === 'paragraph') {
    const loc = findGranule(structure, 'chapter', parentId);
    return [...((loc?.item as Chapter | undefined)?.paragraphs || [])];
  }
  const loc = findGranule(structure, 'paragraph', parentId);
  return [...((loc?.item as Paragraph | undefined)?.notions || [])];
}

/** Remplace les enfants d'un parent (mise à jour optimiste d'un réordonnancement). */
export const updateTree = (
  currentStructure: Part[],
  type: TocItemType,
  parentId: string | null,
  newChildren: any[]
): Part[] => {
  const newStructure = JSON.parse(JSON.stringify(currentStructure));

  if (type === 'part') {
    return newChildren;
  }

  if (type === 'chapter') {
    const part = newStructure.find((p: Part) => p.part_id === parentId);
    if (part) part.chapters = newChildren;
    return newStructure;
  }

  if (type === 'paragraph') {
    for (const part of newStructure) {
      const chap = part.chapters?.find((c: Chapter) => c.chapter_id === parentId);
      if (chap) {
        chap.paragraphs = newChildren;
        return newStructure;
      }
    }
  }

  if (type === 'notion') {
    for (const part of newStructure) {
      for (const chap of part.chapters || []) {
        const para = chap.paragraphs?.find((p: Paragraph) => p.para_id === parentId);
        if (para) {
          para.notions = newChildren;
          return newStructure;
        }
      }
    }
  }

  return newStructure;
};

/** Déplace un élément vers un nouveau parent (ajouté en fin de liste). */
export const moveInTree = (
  currentStructure: Part[],
  type: 'chapter' | 'paragraph' | 'notion',
  itemId: string,
  newParentId: string
): Part[] => {
  const newStructure = JSON.parse(JSON.stringify(currentStructure));
  let itemToMove: any = null;

  // 1. Trouver et retirer l'élément de son ancien emplacement
  if (type === 'chapter') {
    for (const part of newStructure) {
      if (part.chapters) {
        const idx = part.chapters.findIndex((c: Chapter) => c.chapter_id === itemId);
        if (idx !== -1) {
          [itemToMove] = part.chapters.splice(idx, 1);
          break;
        }
      }
    }
  } else if (type === 'paragraph') {
    outer: for (const part of newStructure) {
      for (const chap of part.chapters || []) {
        if (chap.paragraphs) {
          const idx = chap.paragraphs.findIndex((p: Paragraph) => p.para_id === itemId);
          if (idx !== -1) {
            [itemToMove] = chap.paragraphs.splice(idx, 1);
            break outer;
          }
        }
      }
    }
  } else if (type === 'notion') {
    outer: for (const part of newStructure) {
      for (const chap of part.chapters || []) {
        for (const para of chap.paragraphs || []) {
          if (para.notions) {
            const idx = para.notions.findIndex((n: Notion) => n.notion_id === itemId);
            if (idx !== -1) {
              [itemToMove] = para.notions.splice(idx, 1);
              break outer;
            }
          }
        }
      }
    }
  }

  if (!itemToMove) return currentStructure;

  // 2. Ajouter l'élément au nouveau parent
  if (type === 'chapter') {
    const part = newStructure.find((p: Part) => p.part_id === newParentId);
    if (part) {
      if (!part.chapters) part.chapters = [];
      part.chapters.push(itemToMove);
    }
  } else if (type === 'paragraph') {
    outerAdd: for (const part of newStructure) {
      const chap = part.chapters?.find((c: Chapter) => c.chapter_id === newParentId);
      if (chap) {
        if (!chap.paragraphs) chap.paragraphs = [];
        chap.paragraphs.push(itemToMove);
        break outerAdd;
      }
    }
  } else if (type === 'notion') {
    outerAdd: for (const part of newStructure) {
      for (const chap of part.chapters || []) {
        const para = chap.paragraphs?.find((p: Paragraph) => p.para_id === newParentId);
        if (para) {
          if (!para.notions) para.notions = [];
          para.notions.push(itemToMove);
          break outerAdd;
        }
      }
    }
  }

  return newStructure;
};

/**
 * Aplatit l'arbre (ordre d'affichage) pour la navigation clavier.
 * `expandedItems = null` : tout est considéré comme déplié (utile pour la recherche).
 */
export function flattenStructure(
  structure: Part[],
  expandedItems: Record<string, boolean> | null
): FlatTocItem[] {
  const isOpen = (key: string) => expandedItems === null || !!expandedItems[key];
  const result: FlatTocItem[] = [];

  (structure || []).forEach(part => {
    result.push({ type: 'part', data: part, depth: 0, id: part.part_id });
    if (!isOpen(`part-${part.part_id}`) || !part.chapters) return;

    part.chapters.forEach(chapter => {
      result.push({ type: 'chapter', data: chapter, depth: 1, id: chapter.chapter_id });
      if (!isOpen(`chapter-${chapter.chapter_id}`) || !chapter.paragraphs) return;

      chapter.paragraphs.forEach(para => {
        result.push({ type: 'paragraph', data: para, depth: 2, id: para.para_id });
        if (!isOpen(`paragraph-${para.para_id}`) || !para.notions) return;

        para.notions.forEach(notion => {
          result.push({ type: 'notion', data: notion, depth: 3, id: notion.notion_id });
        });
      });
    });
  });

  return result;
}

// ============= RECHERCHE =============

/** Texte brut d'un contenu HTML, sans exécuter ni charger quoi que ce soit. */
export const stripHtml = (html: string): string => {
  if (!html) return '';
  // Sépare les blocs voisins : <h1>Titre</h1><p>Texte</p> ne doit pas donner « TitreTexte »
  const spaced = html.replace(/<\/(p|h[1-6]|li|div|blockquote|pre|td|th|tr|figcaption)>|<br\s*\/?>/gi, '$& ');
  const text = typeof DOMParser === 'undefined'
    ? spaced.replace(/<[^>]*>?/gm, '')
    : new DOMParser().parseFromString(spaced, 'text/html').body.textContent || '';
  return text.trim();
};

const contentOf = (type: TocItemType, item: any): string => {
  switch (type) {
    case 'part': return item.part_intro || '';
    case 'chapter': return item.chapter_intro || '';
    case 'paragraph': return item.para_intro || '';
    case 'notion': return item.notion_content || '';
  }
};

export interface TocSearchResult {
  item: any;
  type: TocItemType;
  id: string;
  score: number;
  snippet?: string;
  path: string;
}

/**
 * Cherche `query` dans les titres et contenus de tout le projet
 * (y compris les éléments repliés). Titre trouvé = score 2, contenu seul = 1.
 */
export function searchStructure(structure: Part[], query: string): TocSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q || !structure) return [];
  const results: TocSearchResult[] = [];

  flattenStructure(structure, null).forEach(flat => {
    const title = granuleTitle(flat.type, flat.data);
    const loc = findGranule(structure, flat.type, flat.id);
    const path = [
      flat.type !== 'part' ? loc?.part.part_title : undefined,
      flat.type === 'paragraph' || flat.type === 'notion' ? loc?.chapter?.chapter_title : undefined,
      flat.type === 'notion' ? loc?.paragraph?.para_name : undefined,
      title,
    ].filter(s => s !== undefined).join(' > ');

    const cleanContent = stripHtml(contentOf(flat.type, flat.data));
    const titleMatch = title.toLowerCase().includes(q);
    const contentMatchIdx = cleanContent.toLowerCase().indexOf(q);

    if (titleMatch || contentMatchIdx !== -1) {
      let snippet = '';
      if (contentMatchIdx !== -1) {
        const start = Math.max(0, contentMatchIdx - 40);
        const end = Math.min(cleanContent.length, contentMatchIdx + q.length + 40);
        snippet = (start > 0 ? '...' : '') + cleanContent.substring(start, end) + (end < cleanContent.length ? '...' : '');
      }
      results.push({ item: flat.data, type: flat.type, id: flat.id, score: titleMatch ? 2 : 1, snippet, path });
    }
  });

  return results.sort((a, b) => b.score - a.score);
}

/** Découpe `text` en morceaux, en marquant ceux qui correspondent à `query` (casse ignorée). */
export function highlightParts(text: string, query: string): Array<{ text: string; match: boolean }> {
  const q = query.trim();
  if (!q) return [{ text, match: false }];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .split(new RegExp(`(${escaped})`, 'gi'))
    .filter(part => part !== '')
    .map(part => ({ text: part, match: part.toLowerCase() === q.toLowerCase() }));
}
