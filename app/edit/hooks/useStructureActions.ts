import type { Dispatch, SetStateAction } from 'react';
import toast from 'react-hot-toast';
import { structureService, type Part } from '@/services/structureService';
import type { HistoryAction } from '@/hooks/useEditorHistory';
import type { GranuleType } from './useEditorState';
import { findGranuleTitle } from '../lib/granuleLookup';

const TITLE_FIELD: Record<GranuleType, string> = {
  part: 'part_title',
  chapter: 'chapter_title',
  paragraph: 'para_name',
  notion: 'notion_name',
};

type NewHistoryAction = Omit<HistoryAction, 'id' | 'timestamp'>;

interface Options {
  projectName: string | null;
  structure: Part[];
  setStructure: Dispatch<SetStateAction<Part[]>>;
  loadProject: (isSilent?: boolean) => Promise<Part[] | null>;
  addAction: (action: NewHistoryAction) => void;
}

/** Retire l'élément `itemId` de son parent et l'ajoute à la fin de `newParentId`. */
function moveInStructure(structure: Part[], type: string, itemId: string, newParentId: string): Part[] {
  let itemToMove: any = null;

  const without = structure.map((part) => {
    if (type === 'chapter' && part.chapters?.find((c) => c.chapter_id === itemId)) {
      itemToMove = part.chapters.find((c) => c.chapter_id === itemId);
      return { ...part, chapters: part.chapters.filter((c) => c.chapter_id !== itemId) };
    }
    return {
      ...part,
      chapters: part.chapters?.map((chapter) => {
        if (type === 'paragraph' && chapter.paragraphs?.find((p) => p.para_id === itemId)) {
          itemToMove = chapter.paragraphs.find((p) => p.para_id === itemId);
          return { ...chapter, paragraphs: chapter.paragraphs.filter((p) => p.para_id !== itemId) };
        }
        return {
          ...chapter,
          paragraphs: chapter.paragraphs?.map((para) => {
            if (type === 'notion' && para.notions?.find((n) => n.notion_id === itemId)) {
              itemToMove = para.notions.find((n) => n.notion_id === itemId);
              return { ...para, notions: para.notions.filter((n) => n.notion_id !== itemId) };
            }
            return para;
          }),
        };
      }),
    };
  });

  if (!itemToMove) return structure;

  return without.map((part) => {
    if (type === 'chapter' && part.part_id === newParentId) {
      return { ...part, chapters: [...(part.chapters || []), itemToMove] };
    }
    return {
      ...part,
      chapters: part.chapters?.map((chapter) => {
        if (type === 'paragraph' && chapter.chapter_id === newParentId) {
          return { ...chapter, paragraphs: [...(chapter.paragraphs || []), itemToMove] };
        }
        return {
          ...chapter,
          paragraphs: chapter.paragraphs?.map((para) =>
            type === 'notion' && para.para_id === newParentId
              ? { ...para, notions: [...(para.notions || []), itemToMove] }
              : para,
          ),
        };
      }),
    };
  });
}

/** Remplace les enfants de `parentId` par `items` (nouvel ordre). */
function reorderInStructure(structure: Part[], type: string, parentId: string | null, items: any[]): Part[] {
  if (type === 'part') return items;
  return structure.map((part) => {
    if (type === 'chapter' && part.part_id === parentId) return { ...part, chapters: items };
    return {
      ...part,
      chapters: part.chapters?.map((chapter) => {
        if (type === 'paragraph' && chapter.chapter_id === parentId) return { ...chapter, paragraphs: items };
        if (type === 'notion' && chapter.paragraphs) {
          return {
            ...chapter,
            paragraphs: chapter.paragraphs.map((para) =>
              para.para_id === parentId ? { ...para, notions: items } : para,
            ),
          };
        }
        return chapter;
      }),
    };
  });
}

/** Renommer, réordonner et déplacer des granules, avec mise à jour optimiste. */
export function useStructureActions({ projectName, structure, setStructure, loadProject, addAction }: Options) {
  const handleRename = async (type: string, id: string, newTitle: string) => {
    if (!projectName) return;
    const field = TITLE_FIELD[type as GranuleType] ?? 'notion_name';
    try {
      const oldTitle = findGranuleTitle(structure, type as GranuleType, id);
      await structureService.updateGranuleById(projectName, id, { [field]: newTitle });

      if (oldTitle) {
        addAction({
          type: 'rename',
          description: `Renommer "${oldTitle}" en "${newTitle}"`,
          undo: async () => {
            await structureService.updateGranuleById(projectName, id, { [field]: oldTitle });
            await loadProject(true);
          },
          redo: async () => {
            await structureService.updateGranuleById(projectName, id, { [field]: newTitle });
            await loadProject(true);
          },
        });
      }
      loadProject(true);
    } catch {
      toast.error("Impossible de renommer l'élément");
    }
  };

  const handleReorder = async (type: string, parentId: string | null, items: any[]) => {
    if (!projectName) return;
    const previous = [...structure];
    setStructure((prev) => reorderInStructure(prev, type, parentId, items));
    try {
      const bulkItems = items.map((item, idx) => ({
        id: item.part_id || item.chapter_id || item.para_id || item.notion_id,
        number: idx + 1,
      }));
      await structureService.reorderGranules(projectName, type as any, bulkItems);
      await loadProject(true);
    } catch (err) {
      console.error('[Reorder] Bulk sync failed, rolling back:', err);
      toast.error('Échec du réordonnancement');
      setStructure(previous);
      await loadProject(true);
    }
  };

  const handleMove = async (type: string, itemId: string, newParentId: string) => {
    if (!projectName) return;
    const previous = [...structure];
    setStructure((prev) => moveInStructure(prev, type, itemId, newParentId));
    try {
      await structureService.moveGranule(projectName, type as any, itemId, newParentId);
      await loadProject(true);
      addAction({
        type: 'move',
        description: `Déplacer ${type}`,
        undo: async () => { await loadProject(true); },
        redo: async () => { await loadProject(true); },
      });
    } catch (err) {
      console.error('[Move] Failed:', err);
      toast.error('Échec du déplacement');
      setStructure(previous);
      await loadProject(true);
    }
  };

  return { handleRename, handleReorder, handleMove };
}
