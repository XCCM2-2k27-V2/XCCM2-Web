import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import toast from 'react-hot-toast';
import { structureService, type Part } from '@/services/structureService';
import { hasSubstantialHtml, isEmptyEditorHtml, lookupDbHtmlForContext } from '@/lib/editorContentUtils';
import type { EditorContext } from './useEditorState';
import { contextGranuleId as granuleId, resolveGranuleById } from '../lib/granuleLookup';

/** Délai d'inactivité avant l'enregistrement automatique. */
const AUTO_SAVE_DELAY_MS = 5000;
/** Après un enregistrement local, on ignore les données serveur (potentiellement anciennes). */
const EXTERNAL_SYNC_COOLDOWN_MS = 3000;

/** Champ à mettre à jour en base pour chaque type de granule. */
const CONTENT_FIELD = {
  part: 'part_intro',
  chapter: 'chapter_intro',
  paragraph: 'para_intro',
  notion: 'notion_content',
} as const;

/**
 * Message d'erreur compréhensible. Une requête qui n'atteint pas le serveur
 * (« Failed to fetch », « NetworkError… », « Load failed ») devient un message clair.
 */
export function saveErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (err instanceof TypeError || /failed to fetch|networkerror|load failed|network request failed/i.test(raw)) {
    return 'Impossible de joindre le serveur. Vos modifications sont conservées ; réessayez dans un instant.';
  }
  return raw || "Erreur d'enregistrement. Vérifiez votre connexion.";
}

/** Remplace le contenu d'un granule dans la structure locale (par identifiant). */
function withGranuleContent(structure: Part[], context: EditorContext, id: string, html: string): Part[] {
  return structure.map((part) => {
    if (context.type === 'part') return part.part_id === id ? { ...part, part_intro: html } : part;
    return {
      ...part,
      chapters: part.chapters?.map((chapter) => {
        if (context.type === 'chapter') return chapter.chapter_id === id ? { ...chapter, chapter_intro: html } : chapter;
        return {
          ...chapter,
          paragraphs: chapter.paragraphs?.map((para) => {
            if (context.type === 'paragraph') return para.para_id === id ? { ...para, para_intro: html } : para;
            return {
              ...para,
              notions: para.notions?.map((n) => (n.notion_id === id ? { ...n, notion_content: html } : n)),
            };
          }),
        };
      }),
    };
  });
}

interface Options {
  projectName: string | null;
  isEmbedded: boolean;
  currentContext: EditorContext | null;
  editorContent: string;
  setEditorContent: (html: string) => void;
  structure: Part[];
  setStructure: Dispatch<SetStateAction<Part[]>>;
  hasUnsavedChanges: boolean;
  setHasUnsavedChanges: (v: boolean) => void;
  isSaving: boolean;
  setIsSaving: (v: boolean) => void;
  isImporting: boolean;
  /** Document collaboratif du granule courant ('' si aucun). */
  synapseDocId: string;
  synapseSynced: boolean;
  /** Appelé après chaque enregistrement réussi. */
  onSaved?: () => void;
}

/**
 * Enregistrement du granule courant : manuel, automatique après 5 s
 * d'inactivité, et mise à jour de l'éditeur quand la structure change côté serveur.
 */
export function useEditorPersistence(o: Options) {
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Horodatage du dernier enregistrement réussi (null tant qu'aucun). */
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  /** Enregistrement automatique en cours (le manuel passe par isSaving). */
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const lastSaveTimestamp = useRef(0);
  const isSavingInProgress = useRef(false);
  /** Incrémenté à chaque changement de granule : un enregistrement lancé avant est abandonné. */
  const contextVersionRef = useRef(0);
  /** Vrai pendant qu'un agent IA écrit dans l'éditeur : pas d'enregistrement automatique. */
  const agentSessionActiveRef = useRef(false);

  const markContextChanged = () => { contextVersionRef.current++; };
  const markSavedNow = () => {
    lastSaveTimestamp.current = Date.now();
    setLastSavedAt(lastSaveTimestamp.current);
  };

  const handleSave = async (isAuto = false) => {
    const { currentContext, projectName, editorContent } = o;
    if (!currentContext || !projectName) return;
    if (isSavingInProgress.current) return;

    // Hors ligne : ne pas tenter l'envoi. Le texte reste dans l'onglet et sera
    // enregistré au retour du réseau (voir XCCM2Editor).
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!isAuto) toast('Hors ligne : enregistrement dès le retour du réseau.', { icon: '☁️' });
      return;
    }

    setSaveError(null);
    const saveVersion = contextVersionRef.current;

    try {
      isSavingInProgress.current = true;
      // L'enregistrement automatique ne bloque pas l'interface
      if (!isAuto) o.setIsSaving(true);

      if (contextVersionRef.current !== saveVersion) return;
      if (isAuto && agentSessionActiveRef.current) return;
      // Ne pas enregistrer un éditeur encore lié à un CRDT non synchronisé
      if (isAuto && o.synapseDocId && !o.synapseSynced) return;

      const dbHtml = lookupDbHtmlForContext(o.structure, currentContext);
      if (isAuto && isEmptyEditorHtml(editorContent) && hasSubstantialHtml(dbHtml)) {
        // Éditeur vide alors que la base contient du texte : on préserve la base
        o.setHasUnsavedChanges(false);
        return;
      }

      const id = granuleId(currentContext);
      if (!id) return;
      if (isAuto) setIsAutoSaving(true);
      await structureService.updateGranuleById(projectName, id, {
        [CONTENT_FIELD[currentContext.type]]: editorContent,
      });
      markSavedNow();
      // Mettre à jour la structure locale pour ne pas perdre le contenu en naviguant
      o.setStructure((prev) => withGranuleContent(prev, currentContext, id, editorContent));

      o.setHasUnsavedChanges(false);
      setSaveError(null);
      if (!isAuto) toast.success('Sauvegardé !');
      o.onSaved?.();

      if (o.isEmbedded) {
        const targetOrigin = document.referrer ? new URL(document.referrer).origin : '*';
        window.parent?.postMessage(
          { type: 'XCCM_CONTENT_SAVED', payload: { context: currentContext, content: editorContent } },
          targetOrigin,
        );
      }
    } catch (err: any) {
      console.error('[Save] Error:', err);
      const message = saveErrorMessage(err);
      setSaveError(message);
      if (!isAuto) toast.error(message);
    } finally {
      isSavingInProgress.current = false;
      setIsAutoSaving(false);
      if (!isAuto) o.setIsSaving(false);
    }
  };

  // Prévenir avant de quitter la page avec des modifications non enregistrées
  useEffect(() => {
    if (!o.hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [o.hasUnsavedChanges]);

  // Enregistrement automatique après 5 s d'inactivité
  useEffect(() => {
    if (agentSessionActiveRef.current) return;
    if (o.hasUnsavedChanges && !o.isSaving && !o.isImporting) {
      const timer = setTimeout(() => handleSave(true), AUTO_SAVE_DELAY_MS);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.editorContent, o.hasUnsavedChanges, o.isSaving, o.isImporting]);

  // Changement externe de la structure (autre auteur, agent…) : mettre à jour
  // l'éditeur, sauf si l'utilisateur a des modifications locales en cours.
  useEffect(() => {
    const { currentContext, structure, editorContent } = o;
    if (!structure.length || !currentContext) return;
    if (currentContext.type !== 'notion' && currentContext.type !== 'part') return;
    const id = granuleId(currentContext);
    const found = id ? resolveGranuleById(structure, currentContext.type, id, '') : null;
    if (!found) return;
    const dbHtml = found.content;
    const inCooldown = currentContext.type === 'notion'
      && Date.now() - lastSaveTimestamp.current < EXTERNAL_SYNC_COOLDOWN_MS;
    if (dbHtml !== editorContent && !o.hasUnsavedChanges && !o.isSaving && !inCooldown) {
      o.setEditorContent(dbHtml);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.structure]);

  return {
    handleSave,
    saveError,
    lastSavedAt,
    isAutoSaving,
    markContextChanged,
    markSavedNow,
    agentSessionActiveRef,
  };
}
