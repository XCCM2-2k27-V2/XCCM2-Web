import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { NOTION_MENTION_TRIGGER_EVENT, type MentionTriggerRange } from '@/components/Editor/Blocks/NotionMention';

interface Options<T> {
  /** Éditeur qui émet la saisie de « @ » et reçoit la mention. */
  editor: Editor | null;
  /** Notions du projet. */
  notions: T[];
  /** Notion en cours d'édition : elle ne se mentionne pas elle-même. */
  currentNotionId?: string;
}

/**
 * Sélecteur de mention (NotionMentionPicker) branché sur un éditeur : ouverture par
 * la saisie de « @ » ou par le menu « / », puis insertion de la mention choisie.
 */
export function useNotionMentionPicker<T extends { notion_id: string; notion_name: string }>({
  editor, notions, currentNotionId,
}: Options<T>) {
  const [isOpen, setIsOpen] = useState(false);
  // Position du « @ » à remplacer par la mention ; null si le sélecteur vient du menu « / »
  const triggerRef = useRef<MentionTriggerRange | null>(null);

  useEffect(() => {
    if (!editor) return;
    const openAtTrigger = (range: MentionTriggerRange) => {
      triggerRef.current = range;
      setIsOpen(true);
    };
    editor.on(NOTION_MENTION_TRIGGER_EVENT, openAtTrigger);
    return () => { editor.off(NOTION_MENTION_TRIGGER_EVENT, openAtTrigger); };
  }, [editor]);

  const openFromMenu = useCallback(() => {
    triggerRef.current = null;
    setIsOpen(true);
  }, []);

  /** Fermé sans choix : le « @ » éventuel reste dans le texte. */
  const close = useCallback(() => {
    setIsOpen(false);
    triggerRef.current = null;
    editor?.commands.focus();
  }, [editor]);

  const insert = useCallback((notion: T) => {
    if (!editor) return;
    editor.commands.insertNotionMention(
      { notionId: notion.notion_id, label: notion.notion_name },
      triggerRef.current,
    );
    triggerRef.current = null;
  }, [editor]);

  const mentionable = useMemo(
    () => notions.filter((notion) => notion.notion_id !== currentNotionId),
    [notions, currentNotionId],
  );

  return { isOpen, openFromMenu, close, insert, mentionable };
}
