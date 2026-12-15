/**
 * Tests — annuler / rétablir une suppression (useEditorModals)
 *
 * L'annulation restaure l'élément avec ses identifiants d'origine et ses enfants
 * (les mentions qui le visaient redeviennent valides) ; le rétablissement le
 * supprime par identifiant.
 *
 * Lancer : npx vitest run __tests__/editor/useEditorModals.undoDelete.test.ts
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const { service } = vi.hoisted(() => ({
    service: {
        deleteGranuleById: vi.fn(),
        restoreGranuleById: vi.fn(),
        createPart: vi.fn(), createChapter: vi.fn(), createParagraph: vi.fn(), createNotion: vi.fn(),
    },
}));
vi.mock('@/services/structureService', () => ({ structureService: service }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { useEditorModals } from '@/app/edit/hooks/useEditorModals';

const NOTION = { notion_id: 'n2', notion_name: 'Pile', notion_number: 2, notion_content: '<p>pile</p>', parent_para: 'pa1' };
const PARAGRAPH = { para_id: 'pa1', para_name: 'Paragraphe 1', para_number: 1, parent_chapter: 'c1', notions: [NOTION] };
const CHAPTER = { chapter_id: 'c1', chapter_title: 'Chapitre 1', chapter_number: 1, parent_part: 'p1', paragraphs: [PARAGRAPH] };
const PART = { part_id: 'p1', part_title: 'Partie 1', part_number: 1, parent_pr: 'proj', chapters: [CHAPTER] };
const STRUCTURE = [PART];

/** Supprime l'élément et renvoie l'action enregistrée dans l'historique. */
async function deleteAndGetHistoryAction(type: string, id: string, title: string) {
    const addAction = vi.fn();
    const loadProject = vi.fn().mockResolvedValue(STRUCTURE);
    const { result } = renderHook(() =>
        useEditorModals('Projet', STRUCTURE, vi.fn(), loadProject, undefined, undefined, addAction));

    act(() => result.current.handleDelete(type, id, title));
    await act(() => result.current.confirmDelete(STRUCTURE));

    expect(addAction).toHaveBeenCalledOnce();
    return { action: addAction.mock.calls[0][0], loadProject };
}

beforeEach(() => vi.clearAllMocks());

describe('annuler une suppression', () => {
    it.each([
        ['notion', 'n2', 'Pile', NOTION],
        ['paragraph', 'pa1', 'Paragraphe 1', PARAGRAPH],
        ['chapter', 'c1', 'Chapitre 1', CHAPTER],
        ['part', 'p1', 'Partie 1', PART],
    ])('restaure le %s supprimé avec ses identifiants et ses enfants', async (type, id, title, backup) => {
        const { action, loadProject } = await deleteAndGetHistoryAction(type, id, title);
        loadProject.mockClear();

        await action.undo();

        expect(service.restoreGranuleById).toHaveBeenCalledWith('Projet', type, backup);
        expect(loadProject).toHaveBeenCalled();
        // Plus de recréation par les routes de création (nouvel identifiant, sans enfants)
        expect(service.createNotion).not.toHaveBeenCalled();
        expect(service.createPart).not.toHaveBeenCalled();
    });

    it('est possible dès la suppression, sans attendre le rechargement du cours', async () => {
        const addAction = vi.fn();
        let endReload = () => {};
        const loadProject = vi.fn()
            .mockImplementationOnce(() => new Promise((resolve) => { endReload = () => resolve(STRUCTURE); }))
            .mockResolvedValue(STRUCTURE);
        const { result } = renderHook(() =>
            useEditorModals('Projet', STRUCTURE, vi.fn(), loadProject, undefined, undefined, addAction));
        act(() => result.current.handleDelete('notion', 'n2', 'Pile'));
        let deletion!: Promise<void>;
        await act(async () => { deletion = result.current.confirmDelete(STRUCTURE); });

        // Le rechargement est encore en cours : l'annulation est déjà enregistrée et restaure
        expect(addAction).toHaveBeenCalledOnce();
        const undone = addAction.mock.calls[0][0].undo();
        await vi.waitFor(() => expect(service.restoreGranuleById).toHaveBeenCalledOnce());
        // ... mais la relecture finale attend la fin de la première, pour ne pas être écrasée par elle
        expect(loadProject).toHaveBeenCalledOnce();

        await act(async () => { endReload(); await deletion; await undone; });
        expect(loadProject).toHaveBeenCalledTimes(2);
    });

    it('rétablit la suppression par identifiant', async () => {
        const { action } = await deleteAndGetHistoryAction('notion', 'n2', 'Pile');
        service.deleteGranuleById.mockClear();

        await action.redo();

        expect(service.deleteGranuleById).toHaveBeenCalledWith('Projet', 'n2');
    });
});
