import type { Dispatch, SetStateAction } from 'react';
import toast from 'react-hot-toast';
import { structureService, type Part } from '@/services/structureService';
import type { EditorContext } from './useEditorState';

interface Options {
  projectName: string | null;
  currentContext: EditorContext | null;
  setCurrentContext: Dispatch<SetStateAction<EditorContext | null>>;
  setStructure: Dispatch<SetStateAction<Part[]>>;
  setEditorContent: (html: string) => void;
  setHasUnsavedChanges: (v: boolean) => void;
  tiptapEditor: any;
  markSavedNow: () => void;
  /** Recrée l'éditeur si la version n'a pas pu être appliquée en direct. */
  remountEditor: () => void;
  onRestored?: () => void;
}

/** Restauration d'une version antérieure de la notion ouverte. */
export function useNotionRestore(o: Options) {
  return async (content: string) => {
    const notionId = o.currentContext?.notion?.notion_id;
    if (!o.projectName || !notionId) return;
    try {
      // force_ydoc : aligne le CRDT en base sur le HTML restauré. L'éditeur
      // collaboratif lit le ydoc : sans cela, la restauration serait ignorée.
      await structureService.updateGranuleById(o.projectName, notionId, {
        notion_content: content,
        force_ydoc: true,
      });
      o.setEditorContent(content);
      o.setHasUnsavedChanges(false);
      o.markSavedNow();

      // Appliquer au Yjs en direct (sans recréer l'éditeur) : une recréation
      // déclencherait onStoreDocument avec l'ancien CRDT et écraserait force_ydoc.
      let appliedLive = false;
      if (o.tiptapEditor && !o.tiptapEditor.isDestroyed) {
        try {
          o.tiptapEditor.commands.setContent(content, false);
          appliedLive = true;
        } catch (e) {
          console.warn('[Restore] setContent collab failed', e);
        }
      }
      if (!appliedLive) o.remountEditor();

      o.setStructure((prev) => prev.map((part) => ({
        ...part,
        chapters: part.chapters?.map((chapter) => ({
          ...chapter,
          paragraphs: chapter.paragraphs?.map((para) => ({
            ...para,
            notions: para.notions?.map((n) => (n.notion_id === notionId ? { ...n, notion_content: content } : n)),
          })),
        })),
      })));
      o.setCurrentContext((prev) => (prev && prev.notion
        ? { ...prev, notion: { ...prev.notion, notion_content: content } }
        : prev));
      toast.success('Version restaurée');
      o.onRestored?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Échec de la restauration');
    }
  };
}
