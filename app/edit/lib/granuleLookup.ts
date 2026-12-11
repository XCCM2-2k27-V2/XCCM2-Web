import type { Part } from '@/services/structureService';
import type { EditorContext, GranuleType } from '../hooks/useEditorState';

/** Contexte d'édition d'un granule et le HTML à afficher dans l'éditeur. */
export interface ResolvedGranule {
  context: EditorContext;
  content: string;
}

/**
 * Retrouve un granule par son identifiant et construit son contexte complet
 * (titres et identifiants des ancêtres), pour tout type de granule.
 */
export function resolveGranuleById(
  structure: Part[],
  type: GranuleType,
  id: string,
  projectName: string,
): ResolvedGranule | null {
  for (const part of structure) {
    if (type === 'part') {
      if (part.part_id !== id) continue;
      return {
        context: { type, projectName, partTitle: part.part_title, part },
        content: part.part_intro || '',
      };
    }
    for (const chapter of part.chapters ?? []) {
      const chapterCtx = {
        projectName,
        partTitle: part.part_title,
        part,
        chapterTitle: chapter.chapter_title,
        chapterId: chapter.chapter_id,
        chapter,
      };
      if (type === 'chapter') {
        if (chapter.chapter_id !== id) continue;
        return { context: { type, ...chapterCtx }, content: chapter.chapter_intro || '' };
      }
      for (const paragraph of chapter.paragraphs ?? []) {
        const paraCtx = {
          ...chapterCtx,
          paraName: paragraph.para_name,
          paraId: paragraph.para_id,
          paragraph,
        };
        if (type === 'paragraph') {
          if (paragraph.para_id !== id) continue;
          return { context: { type, ...paraCtx }, content: paragraph.para_intro || '' };
        }
        const notion = paragraph.notions?.find((n) => n.notion_id === id);
        if (notion) {
          return {
            context: { type: 'notion', ...paraCtx, notionName: notion.notion_name, notion },
            content: notion.notion_content || '',
          };
        }
      }
    }
  }
  return null;
}

/** Identifiants par titres, tels que les envoient les panneaux (exercices, agent…). */
export interface GranuleTitles {
  type: GranuleType;
  partTitle?: string;
  chapterTitle?: string;
  paraName?: string;
  notionName?: string;
}

/** Retrouve un granule à partir des titres de ses ancêtres. */
export function resolveGranuleByTitles(
  structure: Part[],
  titles: GranuleTitles,
  projectName: string,
): ResolvedGranule | null {
  const part = structure.find((p) => p.part_title === titles.partTitle);
  if (!part) return null;
  if (titles.type === 'part') return resolveGranuleById(structure, 'part', part.part_id, projectName);

  const chapter = part.chapters?.find((c) => c.chapter_title === titles.chapterTitle);
  if (!chapter) return null;
  if (titles.type === 'chapter') return resolveGranuleById(structure, 'chapter', chapter.chapter_id, projectName);

  const paragraph = chapter.paragraphs?.find((pa) => pa.para_name === titles.paraName);
  if (!paragraph) return null;
  if (titles.type === 'paragraph') return resolveGranuleById(structure, 'paragraph', paragraph.para_id, projectName);

  const notion = paragraph.notions?.find((n) => n.notion_name === titles.notionName);
  if (!notion) return null;
  return resolveGranuleById(structure, 'notion', notion.notion_id, projectName);
}

/**
 * Identifiant du document collaboratif (Synapse) d'un granule :
 * « notion-<id> », « part-<id> », « chapter-<id> » ou « paragraph-<id> »
 * (noms attendus par le serveur Synapse). Tous les granules sont collaboratifs :
 * deux auteurs sur la même introduction ne s'écrasent plus.
 */
export function synapseDocIdFor(context: EditorContext | null): string {
  if (!context) return '';
  if (context.type === 'notion' && context.notion?.notion_id) return `notion-${context.notion.notion_id}`;
  if (context.type === 'part' && context.part?.part_id) return `part-${context.part.part_id}`;
  if (context.type === 'chapter' && context.chapterId) return `chapter-${context.chapterId}`;
  if (context.type === 'paragraph' && context.paraId) return `paragraph-${context.paraId}`;
  return '';
}

const SYNAPSE_PREFIXES: GranuleType[] = ['notion', 'part', 'chapter', 'paragraph'];

/** Inverse de synapseDocIdFor : « notion-<id> » → { type: 'notion', id }. */
export function parseSynapseDocId(docId: string): { type: GranuleType; id: string } | null {
  const type = SYNAPSE_PREFIXES.find((t) => docId.startsWith(`${t}-`));
  if (!type) return null;
  const id = docId.slice(type.length + 1);
  return id ? { type, id } : null;
}

/** Identifiant de l'élément courant, quel que soit son type. */
export function contextGranuleId(context: EditorContext | null): string | undefined {
  if (!context) return undefined;
  switch (context.type) {
    case 'part': return context.part?.part_id;
    case 'chapter': return context.chapterId;
    case 'paragraph': return context.paraId;
    case 'notion': return context.notion?.notion_id;
  }
}

/** Titre d'un granule à partir de son identifiant. */
export function findGranuleTitle(structure: Part[], type: GranuleType, id: string): string {
  const resolved = resolveGranuleById(structure, type, id, '');
  if (!resolved) return '';
  const { context } = resolved;
  switch (type) {
    case 'part': return context.partTitle;
    case 'chapter': return context.chapterTitle || '';
    case 'paragraph': return context.paraName || '';
    case 'notion': return context.notionName || '';
  }
}

/** Liste à plat de toutes les notions, pour le sélecteur de mentions. */
export function flattenNotions(structure: Part[]) {
  return structure.flatMap((part) =>
    (part.chapters ?? []).flatMap((chapter) =>
      (chapter.paragraphs ?? []).flatMap((para) =>
        (para.notions ?? []).map((notion) => ({
          notion_id: notion.notion_id,
          notion_name: notion.notion_name,
          para_name: para.para_name,
          chapter_title: chapter.chapter_title,
          part_title: part.part_title,
        })),
      ),
    ),
  );
}
