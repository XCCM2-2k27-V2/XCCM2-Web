import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import toast from 'react-hot-toast';
import { NOTION_MENTION_OPEN_EVENT, NOTION_MENTION_TRIGGER_EVENT, type MentionTriggerRange } from '@/components/Editor/Blocks/NotionMention';

interface Options<T> {
  /** Éditeur qui émet la saisie de « @ » et reçoit la mention. */
  editor: Editor | null;
  /** Notions du projet. */
  notions: T[];
  /** Notion en cours d'édition : elle ne se mentionne pas elle-même. */
  currentNotionId?: string;
  /** Ouvre une notion (Ctrl+clic sur sa mention). */
  onOpen: (notionId: string) => void;
}

/**
 * Mentions de notions dans un éditeur (page d'édition, panneau de la carte mentale) :
 *  - sélecteur (NotionMentionPicker), ouvert par « @ » ou par le menu « / » ;
 *  - ouverture de la notion mentionnée ;
 *  - mentions rompues signalées dans le texte.
 */
export function useNotionMentions<T extends { notion_id: string; notion_name: string }>({
  editor, notions, currentNotionId, onOpen,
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

  const names = useMemo(() => new Map(notions.map((notion) => [notion.notion_id, notion.notion_name])), [notions]);

  useEffect(() => {
    // L'éditeur d'un panneau refermé est détruit, mais son hôte peut encore le tenir
    if (!editor || editor.isDestroyed) return;
    editor.commands.setNotionMentionTargets(names);
  }, [editor, names]);

  const onOpenRef = useRef(onOpen);
  useEffect(() => { onOpenRef.current = onOpen; });
  useEffect(() => {
    if (!editor) return;
    const open = ({ notionId }: { notionId: string }) => {
      if (names.has(notionId)) onOpenRef.current(notionId);
      else toast.error('Cette notion a été supprimée du cours.');
    };
    editor.on(NOTION_MENTION_OPEN_EVENT, open);
    return () => { editor.off(NOTION_MENTION_OPEN_EVENT, open); };
  }, [editor, names]);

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
