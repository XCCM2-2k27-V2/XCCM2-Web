/**
 * Tests — mentions dans un contenu copié d'un projet à un autre
 *
 * Une copie donne de nouveaux identifiants aux notions. Règle attendue pour chaque mention :
 *   - notion copiée en même temps        → nouvel identifiant ;
 *   - notion déjà présente à destination → mention gardée ;
 *   - toute autre notion                 → simple texte (jamais « supprimée »).
 * Les deux chemins de copie sont couverts : import dans l'éditeur et collecte depuis le lecteur.
 *
 * Lancer : npx vitest run __tests__/editor/copiedMentions.test.ts
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { service, toast } = vi.hoisted(() => ({
    service: {
        createPart: vi.fn(), createChapter: vi.fn(), createParagraph: vi.fn(), createNotion: vi.fn(),
        updateGranuleById: vi.fn(), getProjectStructureOptimized: vi.fn(),
    },
    toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 'toast') }),
}));
vi.mock('@/services/structureService', () => ({ structureService: service }));
vi.mock('@/services/vaultService', () => ({ vaultService: { getVaultItems: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/services/marketplaceService', () => ({ marketplaceService: { getItems: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/services/projectService', () => ({ projectService: { getAllProjects: vi.fn().mockResolvedValue([]) } }));
vi.mock('react-hot-toast', () => ({ default: toast }));

import { useGranuleImport } from '@/app/edit/hooks/useGranuleImport';
import { useCollection } from '@/app/book-reader/hooks/useCollection';

const mention = (id: string, label: string) =>
    `<a data-type="notion-mention" data-reference-id="${id}" href="#${id}" class="notion-mention-link">${label}</a>`;

/** Projet de destination : il contient déjà la notion « Arbre ». */
const DESTINATION = [{
    part_id: 'dp', part_title: 'Partie D', part_number: 1, chapters: [{
        chapter_id: 'dc', chapter_title: 'Chapitre D', chapter_number: 1, paragraphs: [{
            para_id: 'dpa', para_name: 'Paragraphe D', para_number: 1,
            notions: [{ notion_id: 'arbre', notion_name: 'Arbre', notion_content: '<p>arbre</p>' }],
        }],
    }],
}];

/** Partie copiée : Pile et File se mentionnent, Pile vise aussi Arbre (à destination) et Graphe (absente). */
const SOURCE_PART = {
    part_id: 'sp', part_title: 'Structures', part_intro: `<p>Voir ${mention('file', 'File')}</p>`,
    chapters: [{
        chapter_id: 'sc', chapter_title: 'Linéaires', paragraphs: [{
            para_id: 'spa', para_name: 'Bases', notions: [
                {
                    notion_id: 'pile', notion_name: 'Pile',
                    notion_content: `<p>${mention('file', 'File')}, ${mention('arbre', 'Arbre')}, ${mention('graphe', 'Graphe')}</p>`,
                },
                { notion_id: 'file', notion_name: 'File', notion_content: `<p>${mention('pile', 'Pile')}</p>` },
                { notion_id: 'liste', notion_name: 'Liste', notion_content: '<p>Sans mention</p>' },
            ],
        }],
    }],
};

/** Contenu final de chaque granule créé : la dernière écriture l'emporte. */
let saved: Record<string, string>;

beforeEach(() => {
    vi.clearAllMocks();
    saved = {};
    service.createPart.mockImplementation(async (_p, d) => {
        saved[`new-${d.part_title}`] = d.part_intro;
        return { part_id: `new-${d.part_title}`, part_title: d.part_title };
    });
    service.createChapter.mockImplementation(async (_p, _pt, d) => ({ chapter_id: 'nc', chapter_title: d.chapter_title }));
    service.createParagraph.mockImplementation(async (_p, _pt, _ct, d) => ({ para_id: 'npa', para_name: d.para_name }));
    service.createNotion.mockImplementation(async (_p, _pt, _ct, _pa, d) => {
        saved[`new-${d.notion_name}`] = d.notion_content;
        return { notion_id: `new-${d.notion_name}`, notion_name: d.notion_name, notion_content: d.notion_content };
    });
    service.updateGranuleById.mockImplementation(async (_p, id, d) => {
        saved[id] = d.notion_content ?? d.part_intro;
    });
    service.getProjectStructureOptimized.mockResolvedValue(DESTINATION);
});

/** Dépose un granule dans la table des matières. */
async function importGranule(granule: unknown) {
    const { result } = renderHook(() => useGranuleImport({
        projectName: 'Destination', guestMode: true, structure: DESTINATION as never, currentContext: null,
        loadProject: vi.fn().mockResolvedValue(null), setPendingGranule: vi.fn(), setPulsingId: vi.fn(),
        openResolved: vi.fn().mockResolvedValue(true),
    }));
    await act(() => result.current.handleDropGranule(granule, 'paragraph', 'dpa', 'dc'));
}

/** Collecte un granule depuis le lecteur vers « Paragraphe D ». */
async function collectGranule(granule: unknown) {
    const [part] = DESTINATION; const [chapter] = part.chapters; const [paragraph] = chapter.paragraphs;
    const { result } = renderHook(() => useCollection('doc', {}));
    await act(async () => result.current.handleCollect(granule));
    await act(() => result.current.handleSelectProject({ pr_name: 'Destination' } as never));
    act(() => result.current.handleNavigateIn(part, 'part'));
    act(() => result.current.handleNavigateIn(chapter, 'chapter'));
    act(() => result.current.handleNavigateIn(paragraph, 'paragraph'));
    await act(() => result.current.confirmCollectToProject('dpa', 'Paragraphe D'));
    await waitFor(() => expect(result.current.isInserting).toBe(false));
}

const COPY_PATHS: [string, () => Promise<void>][] = [
    ['import depuis la marketplace', () => importGranule({
        id: 'market-1', type: 'part', content: 'Structures', previewContent: JSON.stringify(SOURCE_PART),
    })],
    ['collecte depuis le lecteur', () => collectGranule({ ...SOURCE_PART, type: 'part', title: 'Structures', id: 'sp' })],
];

describe.each(COPY_PATHS)('partie copiée : %s', (_name, copy) => {
    beforeEach(copy);

    it('relie entre elles les notions copiées ensemble', () => {
        expect(saved['new-Pile']).toContain(mention('new-File', 'File'));
        expect(saved['new-File']).toBe(`<p>${mention('new-Pile', 'Pile')}</p>`);
    });

    it('garde la mention d’une notion déjà présente à destination', () => {
        expect(saved['new-Pile']).toContain(mention('arbre', 'Arbre'));
    });

    it('met en simple texte la mention d’une notion restée dans le projet d’origine', () => {
        expect(saved['new-Pile']).toMatch(/, Graphe<\/p>$/);
    });

    it('traite aussi l’introduction de la partie', () => {
        expect(saved['new-Structures']).toBe(`<p>Voir ${mention('new-File', 'File')}</p>`);
    });

    it('n’écrit une seconde fois que les contenus à relier', () => {
        expect(service.updateGranuleById.mock.calls.map(([, id]) => id).sort()).toEqual(['new-File', 'new-Pile', 'new-Structures']);
    });
});

describe('notion copiée seule', () => {
    const content = `<p>${mention('arbre', 'Arbre')} et ${mention('graphe', 'Graphe &amp; Co')}</p>`;
    const expected = `<p>${mention('arbre', 'Arbre')} et Graphe &amp; Co</p>`;

    it('depuis le coffre-fort', async () => {
        await importGranule({ id: 'vault-1', type: 'notion', content: 'Tas', previewContent: content });
        expect(saved['new-Tas']).toBe(expected);
        // Contenu juste dès la création : pas de seconde écriture
        expect(service.updateGranuleById).not.toHaveBeenCalled();
    });

    it('depuis le lecteur', async () => {
        await collectGranule({ type: 'notion', title: 'Tas', id: 'tas', content });
        expect(saved['new-Tas']).toBe(expected);
    });
});

describe('seconde écriture refusée', () => {
    it('garde la copie, avec des mentions en texte, et le dit', async () => {
        service.updateGranuleById.mockRejectedValue(new Error('réseau'));
        await importGranule({ id: 'm', type: 'part', content: 'Structures', previewContent: JSON.stringify(SOURCE_PART) });

        expect(saved['new-File']).toBe('<p>Pile</p>');
        expect(toast.error).not.toHaveBeenCalled();
        expect(toast).toHaveBeenCalledWith(expect.stringMatching(/simple texte/), expect.anything());
    });
});
