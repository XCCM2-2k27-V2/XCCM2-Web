import { useCallback, useMemo } from 'react';
import { useSynapseSync, type UserPresence } from '@/hooks/useSynapseSync';
import type { EditorContext } from './useEditorState';
import { synapseDocIdFor } from '../lib/granuleLookup';

const USER_PALETTE = ['#99334C', '#2563EB', '#10B981', '#F59E0B', '#7C3AED', '#DB2777', '#0891B2'];

/** Couleur stable dérivée de l'identifiant : la même d'une session à l'autre. */
function colorForUser(userId?: string): string {
  if (!userId) return USER_PALETTE[0];
  const hash = userId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return USER_PALETTE[hash % USER_PALETTE.length];
}

function granuleLabel(context: EditorContext | null): string {
  if (!context) return '';
  switch (context.type) {
    case 'notion': return context.notionName || '';
    case 'part': return `${context.partTitle} (Intro)`;
    case 'chapter': return context.chapterTitle || '';
    case 'paragraph': return context.paraName || '';
  }
}

interface Options {
  currentContext: EditorContext | null;
  authUser: any;
  getAuthToken: () => string | null;
  tiptapEditor: any;
}

/**
 * Édition collaborative du granule courant : connexion Synapse (Yjs),
 * données de présence pour Ably et défilement vers le curseur d'un collaborateur.
 */
export function useEditorCollaboration({ currentContext, authUser, getAuthToken, tiptapEditor }: Options) {
  const synapseDocId = useMemo(() => synapseDocIdFor(currentContext), [currentContext]);
  const userName = [authUser?.firstname, authUser?.lastname].filter(Boolean).join(' ') || 'Auteur';
  const userColor = useMemo(() => colorForUser(authUser?.user_id), [authUser?.user_id]);

  const synapse = useSynapseSync({
    documentId: synapseDocId,
    userId: authUser?.user_id || 'anonymous',
    userName,
    userColor,
    serverUrl: process.env.NEXT_PUBLIC_HOCUSPOCUS_URL || 'ws://localhost:1234',
    token: getAuthToken,
    enabled: !!authUser && !!synapseDocId,
  });
  const { provider, yDoc, isSynced } = synapse;

  const granuleName = useMemo(() => granuleLabel(currentContext), [currentContext]);

  /** Présence projet (Ably) : mise à jour à chaque changement de granule. */
  const presenceData = useMemo(() => {
    if (!authUser?.user_id) return undefined;
    return {
      userId: authUser.user_id,
      userName,
      userColor,
      granuleId: synapseDocId || '',
      granuleName,
    };
  }, [authUser?.user_id, userName, userColor, synapseDocId, granuleName]);

  // Attendre la 1ère sync Synapse avant d'activer Yjs : sinon TipTap se lie à un
  // CRDT vide (contenu agent/Mind Map invisible) et l'auto-save peut partir trop tôt.
  // Avant sync, l'éditeur affiche le HTML (notion_content) — même source que la Mind Map.
  const collaborationData = useMemo(() => {
    if (!synapseDocId || !yDoc || !isSynced) return undefined;
    return {
      provider,
      documentId: synapseDocId,
      username: userName,
      userColor,
      colors: ['#99334C', '#2563EB', '#10B981', '#F59E0B'],
      yDoc,
      isSynced,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synapseDocId, provider, yDoc, isSynced]);

  /** Fait défiler l'éditeur jusqu'au curseur d'un collaborateur. */
  const scrollToUserCursor = useCallback((user: UserPresence) => {
    if (!tiptapEditor || !user.cursor) return;
    const { anchor } = user.cursor;
    const docSize = tiptapEditor.state.doc.content.size;
    if (anchor < 0 || anchor > docSize) return;
    try {
      const coords = tiptapEditor.view.coordsAtPos(anchor);
      const editorDom = tiptapEditor.view.dom as HTMLElement;
      const scrollParent = editorDom.closest('[data-scroll]') || editorDom.parentElement;
      if (scrollParent) {
        const parentRect = scrollParent.getBoundingClientRect();
        scrollParent.scrollTo({
          top: scrollParent.scrollTop + (coords.top - parentRect.top) - 120,
          behavior: 'smooth',
        });
      }
    } catch (e) {
      console.warn('[Synapse] scroll to cursor failed', e);
    }
  }, [tiptapEditor]);

  return {
    ...synapse,
    synapseDocId,
    presenceData,
    collaborationData,
    scrollToUserCursor,
  };
}
