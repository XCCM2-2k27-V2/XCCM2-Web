import { useCallback, useRef } from 'react';
import type { Part } from '@/services/structureService';
import type { EditorContext, GranuleType } from './useEditorState';
import type { SaveMode } from './useEditorPersistence';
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
  /** Renvoie false si le texte n'a pas pu être enregistré. */
  save: (mode?: SaveMode) => Promise<boolean>;
  markContextChanged: () => void;
  /** Appelé après chaque changement de granule (fermer le menu mobile…). */
  onNavigated?: () => void;
  onRemountEditor?: () => void;
  /** Navigation annulée : le texte du granule courant n'a pas pu être enregistré. */
  onBlocked?: () => void;
}

/**
 * Ouverture d'un granule dans l'éditeur, quel que soit le point d'entrée
 * (table des matières, carte mentale, présence, exercices, import).
 *
 * Avec saveFirst, on ne quitte jamais un granule dont le texte n'a pas pu être
 * enregistré (hors ligne, erreur serveur) : il serait perdu.
 */
export function useGranuleNavigation(o: Options) {
  // Valeurs lues au moment de l'appel, pas à la création du callback
  const latest = useRef(o);
  latest.current = o;

  /** Renvoie false si la navigation a été bloquée. */
  const open = useCallback(async (resolved: ResolvedGranule, opts: SelectOptions = {}) => {
    if (opts.saveFirst && latest.current.hasUnsavedChanges) {
      const saved = await latest.current.save('navigate');
      if (!saved) {
        latest.current.onBlocked?.();
        return false;
      }
    }
    const apply = () => {
      const cur = latest.current;
      cur.markContextChanged();
      cur.setCurrentContext(resolved.context);
      cur.setEditorContent(resolved.content);
      cur.setHasUnsavedChanges(false);
      if (opts.remountEditor) cur.onRemountEditor?.();
      cur.onNavigated?.();
    };
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
    };
    if (opts.animate && doc.startViewTransition) {
      // Rendu lent (première compilation en dev) : le navigateur abandonne l'animation
      // (« DOM update timed out ») mais applique quand même la mise à jour → rejet ignoré.
      const transition = doc.startViewTransition(apply);
      transition.ready?.catch(() => {});
      transition.finished?.catch(() => {});
      transition.updateCallbackDone?.catch((err) => console.error('Erreur pendant la mise à jour du granule :', err));
    } else apply();
    return true;
  }, []);

  /** Ouvre un granule par son identifiant. Renvoie false s'il est introuvable ou si la navigation est bloquée. */
  const selectGranule = useCallback(async (type: GranuleType, id: string, opts?: SelectOptions) => {
    const { structure, projectName } = latest.current;
    const resolved = resolveGranuleById(structure, type, id, projectName);
    if (!resolved) return false;
    return open(resolved, opts);
  }, [open]);

  /** Ouvre un granule désigné par les titres de ses ancêtres. */
  const selectByTitles = useCallback(async (titles: GranuleTitles, opts?: SelectOptions) => {
    const { structure, projectName } = latest.current;
    const resolved = resolveGranuleByTitles(structure, titles, projectName);
    if (!resolved) return false;
    return open(resolved, opts);
  }, [open]);

  /** Ouvre le granule d'un document collaboratif (« notion-<id> », « chapter-<id> »…). */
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
