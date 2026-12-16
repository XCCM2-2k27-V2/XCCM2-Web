import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import toast from 'react-hot-toast';
import { structureService, type Part } from '@/services/structureService';
import { hasSubstantialHtml, isEmptyEditorHtml, lookupDbHtmlForContext } from '@/lib/editorContentUtils';
import type { EditorContext, GranuleType } from './useEditorState';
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

const GRANULE_TYPES: GranuleType[] = ['notion', 'paragraph', 'chapter', 'part'];

/**
 * - manual : bouton, Ctrl+S, « Réessayer » (messages affichés)
 * - auto : après 5 s d'inactivité (silencieux)
 * - navigate : avant de quitter le granule (silencieux ; l'appelant gère l'échec)
 */
export type SaveMode = 'manual' | 'auto' | 'navigate';

/** Accepte aussi l'ancien booléen « isAuto » (et l'événement d'un onClick). */
function toSaveMode(mode: unknown): SaveMode {
  if (mode === 'manual' || mode === 'auto' || mode === 'navigate') return mode;
  return mode === true ? 'auto' : 'manual';
}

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
function withGranuleContent(structure: Part[], type: GranuleType, id: string, html: string): Part[] {
  return structure.map((part) => {
    if (type === 'part') return part.part_id === id ? { ...part, part_intro: html } : part;
    return {
      ...part,
      chapters: part.chapters?.map((chapter) => {
        if (type === 'chapter') return chapter.chapter_id === id ? { ...chapter, chapter_intro: html } : chapter;
        return {
          ...chapter,
          paragraphs: chapter.paragraphs?.map((para) => {
            if (type === 'paragraph') return para.para_id === id ? { ...para, para_intro: html } : para;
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
  /** Lecteur seul : rien n'est enregistré. */
  readOnly?: boolean;
  /** Éditeur principal (pour appliquer un contenu venu de la carte mentale). */
  tiptapEditor?: any;
  /** Recrée l'éditeur si le contenu n'a pas pu être appliqué en direct. */
  remountEditor?: () => void;
  /** Appelé après chaque enregistrement réussi. */
  onSaved?: () => void;
}

/**
 * Enregistrement du granule courant : manuel, automatique après 5 s
 * d'inactivité, avant navigation, et mise à jour de l'éditeur quand la
 * structure change côté serveur.
 */
export function useEditorPersistence(o: Options) {
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Horodatage du dernier enregistrement réussi (null tant qu'aucun). */
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  /** Enregistrement automatique (ou avant navigation) en cours ; le manuel passe par isSaving. */
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const lastSaveTimestamp = useRef(0);
  /** Envoi en cours : un seul à la fois, les suivants l'attendent. */
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  /** Incrémenté à chaque changement de granule. */
  const contextVersionRef = useRef(0);
  /** Vrai pendant qu'un agent IA écrit dans l'éditeur : pas d'enregistrement automatique. */
  const agentSessionActiveRef = useRef(false);
  /** Valeurs du dernier rendu : lues après chaque attente réseau. */
  const latest = useRef(o);
  latest.current = o;

  const markContextChanged = () => {
    contextVersionRef.current++;
    // Une erreur concernait le granule quitté : « Réessayer » ne doit pas viser le nouveau
    setSaveError(null);
  };
  const markSavedNow = () => {
    lastSaveTimestamp.current = Date.now();
    setLastSavedAt(lastSaveTimestamp.current);
  };

  /** Un envoi. Renvoie true si le texte du granule est en sécurité (enregistré ou rien à faire). */
  const runSave = async (mode: SaveMode): Promise<boolean> => {
    const cur = latest.current;
    // Granule et texte lus ensemble : impossible d'enregistrer le texte d'un granule dans un autre
    const { currentContext, projectName, editorContent } = cur;
    if (!currentContext || !projectName || cur.readOnly) return true;
    const id = granuleId(currentContext);
    if (!id) return true;

    // Hors ligne : ne pas tenter l'envoi. Le texte reste dans l'éditeur et sera
    // enregistré au retour du réseau (voir XCCM2Editor).
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (mode === 'manual') toast('Hors ligne : enregistrement dès le retour du réseau.', { icon: '☁️' });
      return false;
    }
    if (mode === 'auto' && agentSessionActiveRef.current) return true;
    // Ne pas enregistrer automatiquement un éditeur encore lié à un CRDT non synchronisé
    if (mode === 'auto' && cur.synapseDocId && !cur.synapseSynced) return false;

    const dbHtml = lookupDbHtmlForContext(cur.structure, currentContext);
    if (mode !== 'manual' && isEmptyEditorHtml(editorContent) && hasSubstantialHtml(dbHtml)) {
      // Éditeur vide alors que la base contient du texte : on préserve la base
      cur.setHasUnsavedChanges(false);
      return true;
    }

    const version = contextVersionRef.current;
    setSaveError(null);
    if (mode === 'manual') cur.setIsSaving(true);
    else setIsAutoSaving(true);
    try {
      await structureService.updateGranuleById(projectName, id, {
        [CONTENT_FIELD[currentContext.type]]: editorContent,
      });
      markSavedNow();
      // Structure locale à jour : on retrouve ce texte en revenant sur le granule
      cur.setStructure((prev) => withGranuleContent(prev, currentContext.type, id, editorContent));

      // Texte tapé pendant l'envoi : il reste à enregistrer
      const now = latest.current;
      if (contextVersionRef.current === version && now.editorContent === editorContent) {
        now.setHasUnsavedChanges(false);
      }
      if (mode === 'manual') toast.success('Sauvegardé !');
      cur.onSaved?.();

      if (cur.isEmbedded) {
        const targetOrigin = document.referrer ? new URL(document.referrer).origin : '*';
        window.parent?.postMessage(
          { type: 'XCCM_CONTENT_SAVED', payload: { context: currentContext, content: editorContent } },
          targetOrigin,
        );
      }
      return true;
    } catch (err: unknown) {
      console.error('[Save] Error:', err);
      const message = saveErrorMessage(err);
      if (contextVersionRef.current === version) setSaveError(message);
      if (mode === 'manual') toast.error(message);
      return false;
    } finally {
      if (mode === 'manual') cur.setIsSaving(false);
      else setIsAutoSaving(false);
    }
  };

  /**
   * Un envoi à la fois : attend celui en cours avant de lancer le suivant. Deux envois
   * croisés pourraient sinon laisser le texte le plus ancien en base.
   */
  const enqueue = async (send: () => Promise<boolean>): Promise<boolean> => {
    while (inFlightRef.current) await inFlightRef.current;
    const pending = send();
    inFlightRef.current = pending;
    try {
      return await pending;
    } finally {
      if (inFlightRef.current === pending) inFlightRef.current = null;
    }
  };

  /**
   * Enregistre le granule courant. Renvoie false si le texte n'a pas pu être
   * enregistré (hors ligne, erreur) : l'appelant ne doit alors pas le quitter.
   */
  const handleSave = async (modeOrIsAuto?: SaveMode | boolean | unknown): Promise<boolean> => {
    const mode = toSaveMode(modeOrIsAuto);
    // Après l'attente, n'enregistrer que s'il reste quelque chose à enregistrer
    return enqueue(async () => (mode === 'auto' && !latest.current.hasUnsavedChanges) || runSave(mode));
  };

  /**
   * Enregistre le contenu d'un granule modifié ailleurs que dans l'éditeur
   * (carte mentale). Si ce granule est ouvert, le texte est aussi appliqué au
   * document collaboratif en direct, comme une restauration de version :
   * sinon l'ancien CRDT reviendrait et écraserait le nouveau texte.
   */
  const saveGranuleHtml = (targetId: string, html: string) => enqueue(() => writeGranuleHtml(targetId, html));

  const writeGranuleHtml = async (targetId: string, html: string): Promise<boolean> => {
    const cur = latest.current;
    if (!cur.projectName || cur.readOnly) return false;
    const type = GRANULE_TYPES.find((t) => resolveGranuleById(cur.structure, t, targetId, ''));
    if (!type) return false;
    try {
      // force_ydoc : le CRDT en base suit le nouveau HTML (granules non ouverts)
      await structureService.updateGranuleById(cur.projectName, targetId, {
        [CONTENT_FIELD[type]]: html,
        force_ydoc: true,
      });
    } catch (err: unknown) {
      toast.error(saveErrorMessage(err));
      return false;
    }
    markSavedNow();
    const now = latest.current;
    const isOpen = granuleId(now.currentContext) === targetId;
    if (isOpen) {
      // Granule ouvert : écrire dans l'éditeur (donc dans Yjs) sans le recréer.
      // Une recréation renverrait l'ancien CRDT au serveur.
      let appliedLive = false;
      const editor = now.tiptapEditor;
      if (editor && !editor.isDestroyed) {
        try {
          editor.commands.setContent(html, false);
          appliedLive = true;
        } catch (e) {
          console.warn('[Save] setContent failed', e);
        }
      }
      if (!appliedLive) now.remountEditor?.();
    }
    // État à jour avant de rendre la main : si l'appelant change de granule aussitôt,
    // l'enregistrement d'avant navigation renverrait sinon l'ancien texte de l'éditeur.
    flushSync(() => {
      if (isOpen) {
        now.setEditorContent(html);
        now.setHasUnsavedChanges(false);
      }
      now.setStructure((prev) => withGranuleContent(prev, type, targetId, html));
    });
    toast.success('Contenu enregistré');
    now.onSaved?.();
    return true;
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

  // Enregistrement automatique après 5 s d'inactivité (relancé à la fin d'un
  // envoi si l'utilisateur a tapé pendant celui-ci)
  useEffect(() => {
    if (agentSessionActiveRef.current || o.readOnly) return;
    if (o.hasUnsavedChanges && !o.isSaving && !isAutoSaving && !o.isImporting) {
      const timer = setTimeout(() => handleSave('auto'), AUTO_SAVE_DELAY_MS);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.editorContent, o.hasUnsavedChanges, o.isSaving, isAutoSaving, o.isImporting, o.readOnly]);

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
    saveGranuleHtml,
    saveError,
    lastSavedAt,
    isAutoSaving,
    markContextChanged,
    markSavedNow,
    agentSessionActiveRef,
  };
}
