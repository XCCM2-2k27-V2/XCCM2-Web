import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const updateGranuleById = vi.fn();
vi.mock('@/services/structureService', () => ({
  structureService: { updateGranuleById: (...args: unknown[]) => updateGranuleById(...args) },
}));
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { default: toast };
});

import { useEditorPersistence } from '@/app/edit/hooks/useEditorPersistence';
import { useGranuleNavigation } from '@/app/edit/hooks/useGranuleNavigation';
import { resolveGranuleById } from '@/app/edit/lib/granuleLookup';
import type { Part } from '@/services/structureService';

const structure = [{
  part_id: 'p1', part_title: 'Bases', part_intro: '', part_number: 1,
  chapters: [{
    chapter_id: 'c1', chapter_title: 'Variables', chapter_intro: '', chapter_number: 1,
    paragraphs: [{
      para_id: 'pa1', para_name: 'Intro', para_intro: '', para_number: 1,
      notions: [
        { notion_id: 'n1', notion_name: 'Typage', notion_content: '<p>ancien</p>', notion_number: 1 },
        { notion_id: 'n2', notion_name: 'Portée', notion_content: '<p>autre</p>', notion_number: 2 },
      ],
    }],
  }],
}] as unknown as Part[];

const ctx = (id: string) => resolveGranuleById(structure, 'notion', id, 'Projet')!.context;

/** Promesse résolue à la main, pour simuler un envoi lent. */
function deferred<T = unknown>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function persistenceProps(over: Record<string, unknown> = {}) {
  return {
    projectName: 'Projet',
    isEmbedded: false,
    currentContext: ctx('n1'),
    editorContent: '<p>nouveau</p>',
    setEditorContent: vi.fn(),
    structure,
    setStructure: vi.fn(),
    hasUnsavedChanges: true,
    setHasUnsavedChanges: vi.fn(),
    isSaving: false,
    setIsSaving: vi.fn(),
    isImporting: false,
    synapseDocId: 'notion-n1',
    synapseSynced: true,
    ...over,
  };
}

const setOnline = (online: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
};

beforeEach(() => {
  updateGranuleById.mockReset();
  setOnline(true);
});
afterEach(() => setOnline(true));

describe('useEditorPersistence — enregistrement', () => {
  it('renvoie true et marque le texte enregistré quand l envoi réussit', async () => {
    updateGranuleById.mockResolvedValue({});
    const props = persistenceProps();
    const { result } = renderHook(() => useEditorPersistence(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.handleSave('navigate'); });
    expect(ok).toBe(true);
    expect(updateGranuleById).toHaveBeenCalledWith('Projet', 'n1', { notion_content: '<p>nouveau</p>' });
    expect(props.setHasUnsavedChanges).toHaveBeenCalledWith(false);
  });

  it('renvoie false hors ligne, sans rien envoyer', async () => {
    setOnline(false);
    const props = persistenceProps();
    const { result } = renderHook(() => useEditorPersistence(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.handleSave('navigate'); });
    expect(ok).toBe(false);
    expect(updateGranuleById).not.toHaveBeenCalled();
    expect(props.setHasUnsavedChanges).not.toHaveBeenCalledWith(false);
  });

  it('renvoie false et affiche l erreur quand le serveur échoue', async () => {
    updateGranuleById.mockRejectedValue(new TypeError('Failed to fetch'));
    const props = persistenceProps();
    const { result } = renderHook(() => useEditorPersistence(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.handleSave('manual'); });
    expect(ok).toBe(false);
    expect(result.current.saveError).toMatch(/Impossible de joindre le serveur/);
    expect(props.setHasUnsavedChanges).not.toHaveBeenCalledWith(false);
  });

  it('reste « non enregistré » si l utilisateur a tapé pendant l envoi', async () => {
    const send = deferred();
    updateGranuleById.mockReturnValue(send.promise);
    const props = persistenceProps();
    const { result, rerender } = renderHook((p) => useEditorPersistence(p), { initialProps: props });
    let saving!: Promise<boolean>;
    act(() => { saving = result.current.handleSave('auto'); });
    // Frappe pendant l'envoi
    rerender({ ...props, editorContent: '<p>nouveau texte plus long</p>' });
    await act(async () => { send.resolve({}); await saving; });
    expect(props.setHasUnsavedChanges).not.toHaveBeenCalledWith(false);
  });

  it('n envoie qu une requête à la fois : la seconde attend la première', async () => {
    const first = deferred();
    updateGranuleById.mockReturnValueOnce(first.promise).mockResolvedValue({});
    const props = persistenceProps();
    const { result } = renderHook(() => useEditorPersistence(props));
    let a!: Promise<boolean>;
    let b!: Promise<boolean>;
    act(() => {
      a = result.current.handleSave('auto');
      b = result.current.handleSave('navigate');
    });
    await act(async () => { await Promise.resolve(); });
    expect(updateGranuleById).toHaveBeenCalledTimes(1);
    await act(async () => { first.resolve({}); await a; await b; });
    expect(updateGranuleById).toHaveBeenCalledTimes(2);
  });

  it('efface l erreur au changement de granule : « Réessayer » ne vise pas le nouveau', async () => {
    updateGranuleById.mockRejectedValue(new Error('Erreur serveur'));
    const props = persistenceProps();
    const { result } = renderHook(() => useEditorPersistence(props));
    await act(async () => { await result.current.handleSave('manual'); });
    expect(result.current.saveError).toBe('Erreur serveur');
    act(() => result.current.markContextChanged());
    expect(result.current.saveError).toBeNull();
  });

  it('n enregistre rien pour un lecteur seul', async () => {
    const props = persistenceProps({ readOnly: true });
    const { result } = renderHook(() => useEditorPersistence(props));
    await act(async () => { await result.current.handleSave('manual'); });
    expect(updateGranuleById).not.toHaveBeenCalled();
  });
});

describe('useEditorPersistence — texte modifié dans la carte mentale', () => {
  it('écrit le texte dans le document collaboratif ouvert, sans recréer l éditeur', async () => {
    updateGranuleById.mockResolvedValue({});
    const editor = { isDestroyed: false, commands: { setContent: vi.fn() } };
    const remountEditor = vi.fn();
    const props = persistenceProps({ tiptapEditor: editor, remountEditor, hasUnsavedChanges: false });
    const { result } = renderHook(() => useEditorPersistence(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.saveGranuleHtml('n1', '<p>depuis la carte</p>'); });
    expect(ok).toBe(true);
    expect(updateGranuleById).toHaveBeenCalledWith('Projet', 'n1', { notion_content: '<p>depuis la carte</p>', force_ydoc: true });
    expect(editor.commands.setContent).toHaveBeenCalledWith('<p>depuis la carte</p>', false);
    expect(remountEditor).not.toHaveBeenCalled();
    expect(props.setEditorContent).toHaveBeenCalledWith('<p>depuis la carte</p>');
  });

  it('ne touche pas à l éditeur quand le granule modifié n est pas ouvert', async () => {
    updateGranuleById.mockResolvedValue({});
    const editor = { isDestroyed: false, commands: { setContent: vi.fn() } };
    const props = persistenceProps({ tiptapEditor: editor });
    const { result } = renderHook(() => useEditorPersistence(props));
    await act(async () => { await result.current.saveGranuleHtml('n2', '<p>x</p>'); });
    expect(editor.commands.setContent).not.toHaveBeenCalled();
    expect(props.setEditorContent).not.toHaveBeenCalled();
  });

  it('renvoie false si le serveur refuse : le brouillon de la carte est gardé', async () => {
    updateGranuleById.mockRejectedValue(new Error('Erreur serveur'));
    const props = persistenceProps();
    const { result } = renderHook(() => useEditorPersistence(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.saveGranuleHtml('n1', '<p>x</p>'); });
    expect(ok).toBe(false);
  });
});

describe('useGranuleNavigation — on ne quitte pas un granule non enregistré', () => {
  function navProps(save: (mode?: string) => Promise<boolean>, hasUnsavedChanges = true) {
    return {
      structure,
      projectName: 'Projet',
      hasUnsavedChanges,
      setCurrentContext: vi.fn(),
      setEditorContent: vi.fn(),
      setHasUnsavedChanges: vi.fn(),
      save: vi.fn(save),
      markContextChanged: vi.fn(),
      onBlocked: vi.fn(),
    };
  }

  it('bloque la navigation si l enregistrement échoue', async () => {
    const props = navProps(async () => false);
    const { result } = renderHook(() => useGranuleNavigation(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.selectGranule('notion', 'n2', { saveFirst: true }); });
    expect(ok).toBe(false);
    expect(props.save).toHaveBeenCalledWith('navigate');
    expect(props.setCurrentContext).not.toHaveBeenCalled();
    expect(props.onBlocked).toHaveBeenCalled();
  });

  it('change de granule une fois le texte enregistré', async () => {
    const props = navProps(async () => true);
    const { result } = renderHook(() => useGranuleNavigation(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.selectGranule('notion', 'n2', { saveFirst: true }); });
    expect(ok).toBe(true);
    expect(props.setCurrentContext).toHaveBeenCalledWith(expect.objectContaining({ notionName: 'Portée' }));
    expect(props.setEditorContent).toHaveBeenCalledWith('<p>autre</p>');
    expect(props.onBlocked).not.toHaveBeenCalled();
  });

  it('n enregistre pas quand il n y a rien de modifié', async () => {
    const props = navProps(async () => false, false);
    const { result } = renderHook(() => useGranuleNavigation(props));
    await act(async () => { await result.current.selectGranule('notion', 'n2', { saveFirst: true }); });
    expect(props.save).not.toHaveBeenCalled();
    expect(props.setCurrentContext).toHaveBeenCalled();
  });

  it('ouvre le granule d un collaborateur, chapitres compris', async () => {
    const props = navProps(async () => true, false);
    const { result } = renderHook(() => useGranuleNavigation(props));
    let ok: boolean | undefined;
    await act(async () => { ok = await result.current.selectSynapseDoc('chapter-c1', { saveFirst: true }); });
    expect(ok).toBe(true);
    expect(props.setCurrentContext).toHaveBeenCalledWith(expect.objectContaining({ type: 'chapter', chapterId: 'c1' }));
  });
});
