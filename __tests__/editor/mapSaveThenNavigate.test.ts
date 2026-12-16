/**
 * Tests — texte modifié dans la carte mentale, puis changement de notion aussitôt
 * (Ctrl+clic sur une mention) : l'éditeur principal, resté sur l'ancien texte, ne doit
 * pas l'enregistrer par-dessus le nouveau.
 *
 * Lancer : npx vitest run __tests__/editor/mapSaveThenNavigate.test.ts
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';

const { updateGranuleById } = vi.hoisted(() => ({ updateGranuleById: vi.fn() }));
vi.mock('@/services/structureService', () => ({ structureService: { updateGranuleById } }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { useEditorPersistence } from '@/app/edit/hooks/useEditorPersistence';
import { useGranuleNavigation } from '@/app/edit/hooks/useGranuleNavigation';
import { resolveGranuleById } from '@/app/edit/lib/granuleLookup';
import type { Part } from '@/services/structureService';

const STRUCTURE = [{
    part_id: 'p1', part_title: 'Partie', part_number: 1, chapters: [{
        chapter_id: 'c1', chapter_title: 'Chapitre', chapter_number: 1, paragraphs: [{
            para_id: 'pa1', para_name: 'Paragraphe', para_number: 1, notions: [
                { notion_id: 'n1', notion_name: 'Alpha', notion_content: '<p>ancien</p>', notion_number: 1 },
                { notion_id: 'n2', notion_name: 'Bêta', notion_content: '<p>bêta</p>', notion_number: 2 },
            ],
        }],
    }],
}] as unknown as Part[];

/** Page d'édition réduite à son état : Alpha ouverte, jugée « non enregistrée ». */
function useEditorPage() {
    const [structure, setStructure] = useState(STRUCTURE);
    const [currentContext, setCurrentContext] = useState(
        () => resolveGranuleById(STRUCTURE, 'notion', 'n1', 'Projet')!.context,
    );
    const [editorContent, setEditorContent] = useState('<p>ancien</p>');
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(true);
    const persistence = useEditorPersistence({
        projectName: 'Projet', isEmbedded: false, currentContext, editorContent, setEditorContent,
        structure, setStructure, hasUnsavedChanges, setHasUnsavedChanges,
        isSaving: false, setIsSaving: () => {}, isImporting: false, synapseDocId: '', synapseSynced: true,
    });
    const navigation = useGranuleNavigation({
        structure, projectName: 'Projet', hasUnsavedChanges, setCurrentContext, setEditorContent, setHasUnsavedChanges,
        save: persistence.handleSave, markContextChanged: persistence.markContextChanged,
    });
    return { ...persistence, ...navigation, editorContent, currentContext };
}

beforeEach(() => { updateGranuleById.mockReset().mockResolvedValue({}); });

it('le nouveau texte reste le dernier enregistré', async () => {
    const { result } = renderHook(useEditorPage);
    // Même enchaînement que la carte : les fonctions viennent du même rendu
    const { saveGranuleHtml, selectGranule } = result.current;
    await act(async () => {
        await saveGranuleHtml('n1', '<p>nouveau</p>');
        await selectGranule('notion', 'n2', { saveFirst: true });
    });

    const written = updateGranuleById.mock.calls.filter(([, id]) => id === 'n1').map(([, , data]) => data.notion_content);
    expect(written).toEqual(['<p>nouveau</p>']);
    expect(result.current.currentContext.notion?.notion_id).toBe('n2');
    expect(result.current.editorContent).toBe('<p>bêta</p>');
});

/** Contenus d'Alpha dans l'ordre où le serveur finit de les écrire : le dernier reste en base. */
function slowServer() {
    const stored: string[] = [];
    const pending: (() => void)[] = [];
    updateGranuleById.mockImplementation((_project, _id, data) => new Promise((resolve) => {
        pending.push(() => { stored.push(data.notion_content); resolve({}); });
    }));
    /** Répond aux envois en attente, le plus récent d'abord (le pire ordre possible). */
    const answerAll = async () => {
        while (pending.length > 0) await act(async () => { pending.pop()!(); await Promise.resolve(); });
    };
    return { stored, answerAll };
}

it.each([
    ['part pendant l’envoi de la carte', ['carte', 'auto']],
    ['est déjà en cours quand la carte enregistre', ['auto', 'carte']],
])('l’enregistrement automatique qui %s ne remet pas l’ancien texte', async (_cas, order) => {
    const { stored, answerAll } = slowServer();
    const { result } = renderHook(useEditorPage);
    const { saveGranuleHtml, handleSave } = result.current;
    const saves: Promise<boolean>[] = [];
    await act(async () => {
        for (const who of order) saves.push(who === 'carte' ? saveGranuleHtml('n1', '<p>nouveau</p>') : handleSave('auto'));
    });
    await answerAll();
    await act(async () => { await Promise.all(saves); });

    expect(stored.at(-1)).toBe('<p>nouveau</p>');
    expect(result.current.editorContent).toBe('<p>nouveau</p>');
});
