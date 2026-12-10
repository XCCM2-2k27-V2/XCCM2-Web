import { useCallback, useRef } from 'react';
import type { Part } from '@/services/structureService';
import type { EditorContext, GranuleType } from './useEditorState';
import {
  parseSynapseDocId,
  resolveGranuleById,
  resolveGranuleByTitles,
  type GranuleTitles,
  type ResolvedGranule,
} from '../lib/granuleLookup';

export interface SelectOptions {
  /** Enregistrer d'abord les modifications en cours du granule quitté. */
  saveFirst?: boolean;
  /** Animer le changement (View Transitions API) si le navigateur le permet. */
  animate?: boolean;
  /** Recréer l'éditeur (nouvelle session collaborative). */
  remountEditor?: boolean;
}

interface Options {
  structure: Part[];
  projectName: string;
  hasUnsavedChanges: boolean;
  setCurrentContext: (ctx: EditorContext) => void;
  setEditorContent: (html: string) => void;
  setHasUnsavedChanges: (v: boolean) => void;
  save: (isAuto?: boolean) => Promise<void>;
  markContextChanged: () => void;
  /** Appelé après chaque changement de granule (fermer le menu mobile…). */
  onNavigated?: () => void;
  onRemountEditor?: () => void;
}

/**
 * Ouverture d'un granule dans l'éditeur, quel que soit le point d'entrée
 * (table des matières, carte mentale, présence, exercices, import).
 */
export function useGranuleNavigation(o: Options) {
  // Valeurs lues au moment de l'appel, pas à la création du callback
  const latest = useRef(o);
  latest.current = o;

  const open = useCallback(async (resolved: ResolvedGranule, opts: SelectOptions = {}) => {
    const apply = async () => {
      const cur = latest.current;
      if (opts.saveFirst && cur.hasUnsavedChanges) await cur.save(true);
      cur.markContextChanged();
      cur.setCurrentContext(resolved.context);
      cur.setEditorContent(resolved.content);
      cur.setHasUnsavedChanges(false);
      if (opts.remountEditor) cur.onRemountEditor?.();
      cur.onNavigated?.();
    };
    const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown };
    if (opts.animate && doc.startViewTransition) doc.startViewTransition(apply);
    else await apply();
  }, []);

  /** Ouvre un granule par son identifiant. Renvoie false s'il est introuvable. */
  const selectGranule = useCallback(async (type: GranuleType, id: string, opts?: SelectOptions) => {
    const { structure, projectName } = latest.current;
    const resolved = resolveGranuleById(structure, type, id, projectName);
    if (!resolved) return false;
    await open(resolved, opts);
    return true;
  }, [open]);

  /** Ouvre un granule désigné par les titres de ses ancêtres. */
  const selectByTitles = useCallback(async (titles: GranuleTitles, opts?: SelectOptions) => {
    const { structure, projectName } = latest.current;
    const resolved = resolveGranuleByTitles(structure, titles, projectName);
    if (!resolved) return false;
    await open(resolved, opts);
    return true;
  }, [open]);

  /** Ouvre le granule d'un document collaboratif (« notion-<id> », « part-<id> »). */
  const selectSynapseDoc = useCallback(async (docId: string, opts?: SelectOptions) => {
    const target = parseSynapseDocId(docId);
    if (!target) return false;
    return selectGranule(target.type, target.id, opts);
  }, [selectGranule]);

  return {
    selectGranule,
    selectByTitles,
    selectSynapseDoc,
    /** Ouvre un granule déjà résolu (utile juste après un rechargement de structure). */
    openResolved: open,
  };
}
