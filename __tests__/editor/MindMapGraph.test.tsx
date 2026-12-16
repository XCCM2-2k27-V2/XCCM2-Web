/**
 * Tests — Carte mentale : vue « graphe des mentions » (graphe de connaissances)
 *
 *  1. buildMentionGraph : nœuds dans l'ordre du cours, arêtes, mentions rompues
 *  2. MindMapWorkspace : bascule Hiérarchie / Mentions, état vide, légende
 *
 * Lancer : npx vitest run __tests__/editor/MindMapGraph.test.tsx
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/components/Editor/TiptapEditor', () => ({ default: () => null }));
vi.mock('@/components/Editor/EditorToolBar', () => ({ default: () => null }));
vi.mock('@/services/exerciseService', () => ({
    exerciseService: { getExercises: vi.fn().mockResolvedValue([]) },
}));

import { buildMentionGraph } from '@/lib/mentionGraph';
import { MindMapWorkspace, type MindMapViewState, type MindMapWorkspaceProps } from '@/components/Editor/MindMapWorkspace';

const ID_A = '64b000000000000000000001';
const ID_B = '64b000000000000000000002';
const ID_C = '64b000000000000000000003';
const ID_GONE = '64b0000000000000000000ff';

const mention = (id: string, label = 'lien') =>
    `<a data-type="notion-mention" data-reference-id="${id}" href="#${id}" class="notion-mention-link">${label}</a>`;

const notion = (id: string, name: string, content: string, n: number) => ({
    notion_id: id, notion_name: name, notion_content: content, notion_number: n,
});

/** Un cours : partie 1 › chapitre 1 › paragraphe 1, avec les notions données. */
function courseWith(...notions: ReturnType<typeof notion>[]) {
    return [{
        part_id: 'p1', part_title: 'Partie 1', part_number: 1,
        chapters: [{
            chapter_id: 'c1', chapter_title: 'Chapitre 1', chapter_number: 1,
            paragraphs: [{ para_id: 'pa1', para_name: 'Paragraphe 1', para_number: 1, notions }],
        }],
    }];
}

// ─── 1. buildMentionGraph ─────────────────────────────────────────────────────

describe('buildMentionGraph', () => {
    const graphOf = (parts: Parameters<typeof buildMentionGraph>[0], options?: Parameters<typeof buildMentionGraph>[2]) =>
        buildMentionGraph(parts, 'Cible supprimée', options);

    it('crée un nœud par notion, dans l’ordre du cours, avec son contexte', () => {
        const { nodes } = graphOf(courseWith(
            notion(ID_A, 'Alpha', '<p>a</p>', 1),
            notion(ID_B, 'Bêta', '<p>b</p>', 2),
        ));
        expect(nodes.map(n => [n.id, n.label, n.type])).toEqual([
            [ID_A, 'Alpha', 'notion'],
            [ID_B, 'Bêta', 'notion'],
        ]);
        expect(nodes[0]).toMatchObject({
            partTitle: 'Partie 1', chapterTitle: 'Chapitre 1', paraName: 'Paragraphe 1',
            editLevel: 'notion', editContent: '<p>a</p>', granuleId: ID_A,
        });
    });

    it('crée une arête orientée par notion mentionnée', () => {
        const { links } = graphOf(courseWith(
            notion(ID_A, 'Alpha', `<p>voir ${mention(ID_B)} et ${mention(ID_C)}</p>`, 1),
            notion(ID_B, 'Bêta', `<p>retour ${mention(ID_A)}</p>`, 2),
            notion(ID_C, 'Gamma', '<p>c</p>', 3),
        ));
        expect(links).toEqual([
            { id: `${ID_A}->${ID_B}`, source: ID_A, target: ID_B, broken: false },
            { id: `${ID_A}->${ID_C}`, source: ID_A, target: ID_C, broken: false },
            { id: `${ID_B}->${ID_A}`, source: ID_B, target: ID_A, broken: false },
        ]);
    });

    it('ajoute un granule dont l’introduction mentionne une notion, et lui seul', () => {
        const [part] = courseWith(notion(ID_A, 'Alpha', '<p>a</p>', 1));
        const intro = `<p>${mention(ID_A)}</p>`;
        const { nodes, links } = graphOf([{
            ...part, part_intro: '<p>sans mention</p>', chapters: [{ ...part.chapters[0], chapter_intro: intro }],
        }]);
        expect(nodes.map(n => [n.id, n.type])).toEqual([['c1', 'chapter'], [ID_A, 'notion']]);
        expect(nodes[0]).toMatchObject({ label: 'Chapitre 1', editLevel: 'intro', editContent: intro, granuleId: 'c1' });
        expect(links).toEqual([{ id: `c1->${ID_A}`, source: 'c1', target: ID_A, broken: false }]);
    });

    it('compte une seule arête quand une notion en mentionne une autre plusieurs fois', () => {
        const { links } = graphOf(courseWith(
            notion(ID_A, 'Alpha', `<p>${mention(ID_B)} puis ${mention(ID_B)}</p>`, 1),
            notion(ID_B, 'Bêta', '<p>b</p>', 2),
        ));
        expect(links).toHaveLength(1);
    });

    it('ignore la mention d’une notion par elle-même', () => {
        const { links } = graphOf(courseWith(
            notion(ID_A, 'Alpha', `<p>${mention(ID_A)}</p>`, 1),
        ));
        expect(links).toEqual([]);
    });

    it('relie les mentions rompues à un seul nœud par cible, nommé par l’appelant', () => {
        const { nodes, links } = graphOf(courseWith(
            notion(ID_A, 'Alpha', `<p>${mention(ID_GONE)}</p>`, 1),
            notion(ID_B, 'Bêta', `<p>${mention(ID_GONE)}</p>`, 2),
        ));
        const ghosts = nodes.filter(n => n.type === 'missing');
        expect(ghosts).toHaveLength(1);
        expect(ghosts[0]).toMatchObject({ label: 'Cible supprimée', editContent: null, editLevel: null });
        expect(links.every(l => l.broken && l.target === ghosts[0].id)).toBe(true);
        expect(links).toHaveLength(2);
    });

    it('place les nœuds sur un cercle centré en (0, 0), le premier en haut', () => {
        const { nodes, radius } = graphOf(courseWith(
            notion(ID_A, 'Alpha', '', 1),
            notion(ID_B, 'Bêta', '', 2),
            notion(ID_C, 'Gamma', '', 3),
        ));
        expect(radius).toBeGreaterThanOrEqual(220);
        for (const n of nodes) {
            const cx = n.x + n.width / 2;
            const cy = n.y + n.height / 2;
            expect(Math.hypot(cx, cy)).toBeCloseTo(radius, 6);
        }
        expect(nodes[0].x + nodes[0].width / 2).toBeCloseTo(0, 6);
        expect(nodes[0].y + nodes[0].height / 2).toBeCloseTo(-radius, 6);
    });

    it('agrandit le cercle quand il y a beaucoup de notions', () => {
        const many = Array.from({ length: 30 }, (_, i) =>
            notion(`64b0000000000000000001${String(i).padStart(2, '0')}`, `N${i}`, '', i));
        expect(graphOf(courseWith(...many)).radius).toBeGreaterThan(220);
    });

    it('pour les lecteurs, ne garde que les notions reliées, sans les introductions', () => {
        const [part] = courseWith(
            notion(ID_A, 'Alpha', `<p>${mention(ID_B)}</p>`, 1),
            notion(ID_B, 'Bêta', '<p>b</p>', 2),
            notion(ID_C, 'Gamma', '<p>citée par une introduction seulement</p>', 3),
        );
        const { nodes, links } = graphOf(
            [{ ...part, part_intro: `<p>${mention(ID_C)}</p>` }], { linkedNotionsOnly: true },
        );
        expect(nodes.map(n => n.id)).toEqual([ID_A, ID_B]);
        expect(links.map(l => l.id)).toEqual([`${ID_A}->${ID_B}`]);
    });

    it('accepte un cours vide ou incomplet', () => {
        expect(graphOf([])).toEqual({ nodes: [], links: [], radius: 220 });
        expect(graphOf([{ part_id: 'p', part_title: 'P', part_number: 1 } as never]).nodes).toEqual([]);
    });
});

// ─── 2. MindMapWorkspace — vue graphe ─────────────────────────────────────────

function renderWorkspace(parts: unknown[], props: Partial<MindMapWorkspaceProps> = {}) {
    const noop = vi.fn();
    return render(
        <MindMapWorkspace
            projectName="Projet" projectId="proj" parts={parts as never[]}
            onClose={noop} onSaveContent={noop} onUpdateContext={noop}
            onCreatePart={noop} onCreateChapter={noop} onCreateParagraph={noop} onCreateNotion={noop}
            onRename={noop} onDelete={noop} onMove={noop}
            {...props}
        />,
    );
}

describe('MindMapWorkspace — bascule vers le graphe des mentions', () => {
    it('affiche la hiérarchie par défaut et indique le nombre de mentions', () => {
        renderWorkspace(courseWith(
            notion(ID_A, 'Alpha', `<p>${mention(ID_B)}</p>`, 1),
            notion(ID_B, 'Bêta', '<p>b</p>', 2),
        ));
        expect(screen.getByRole('button', { name: /Hiérarchie/ })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: 'Mentions (1)' })).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByText('Chapitre 1')).toBeInTheDocument();
    });

    it('en vue graphe, ne montre que les notions et la légende', () => {
        renderWorkspace(courseWith(
            notion(ID_A, 'Alpha', `<p>${mention(ID_B)} ${mention(ID_GONE)}</p>`, 1),
            notion(ID_B, 'Bêta', '<p>b</p>', 2),
        ));
        fireEvent.click(screen.getByRole('button', { name: 'Mentions (2)' }));

        expect(screen.getByRole('button', { name: 'Mentions (2)' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByText('Chapitre 1')).not.toBeInTheDocument();
        expect(screen.getByText('Alpha')).toBeInTheDocument();
        expect(screen.getByText('Bêta')).toBeInTheDocument();
        expect(screen.getByText('Notion supprimée')).toBeInTheDocument();
        expect(screen.getByText('mentionne')).toBeInTheDocument();
        expect(screen.getByText('1 mention rompue')).toBeInTheDocument();
    });

    it('explique comment créer une mention quand il n’y en a aucune', () => {
        renderWorkspace(courseWith(notion(ID_A, 'Alpha', '<p>a</p>', 1)));
        fireEvent.click(screen.getByRole('button', { name: 'Mentions (0)' }));
        expect(screen.getByText(/Aucune mention pour l’instant/)).toBeInTheDocument();
        expect(screen.queryByText('mentionne')).not.toBeInTheDocument();
    });

    it('revient à la hiérarchie', () => {
        renderWorkspace(courseWith(notion(ID_A, 'Alpha', '<p>a</p>', 1)));
        fireEvent.click(screen.getByRole('button', { name: 'Mentions (0)' }));
        fireEvent.click(screen.getByRole('button', { name: /Hiérarchie/ }));
        expect(screen.getByText('Chapitre 1')).toBeInTheDocument();
    });

    it('un clic sur une notion du graphe l’ouvre ; une notion supprimée ne fait rien', () => {
        const onUpdateContext = vi.fn();
        renderWorkspace(courseWith(notion(ID_A, 'Alpha', `<p>${mention(ID_GONE)}</p>`, 1)), { onUpdateContext });
        fireEvent.click(screen.getByRole('button', { name: 'Mentions (1)' }));
        fireEvent.click(screen.getByText('Notion supprimée'));
        expect(onUpdateContext).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('Alpha'));
        expect(onUpdateContext).toHaveBeenCalledWith('notion', ID_A);
    });

    it('en lecture seule, le double-clic n’ouvre pas le panneau d’édition', () => {
        const course = courseWith(notion(ID_A, 'Alpha', '<p>a</p>', 1));
        const { unmount } = renderWorkspace(course, { readOnly: true });
        fireEvent.click(screen.getByRole('button', { name: 'Mentions (0)' }));
        fireEvent.doubleClick(screen.getByText('Alpha'));
        expect(screen.queryByRole('button', { name: 'Enregistrer' })).not.toBeInTheDocument();
        unmount();
    });

    it('retrouve la vue graphe à la réouverture de la carte', () => {
        const course = courseWith(notion(ID_A, 'Alpha', '<p>a</p>', 1));
        const onViewChange = vi.fn();
        const { unmount } = renderWorkspace(course, { onViewChange });
        fireEvent.click(screen.getByRole('button', { name: 'Mentions (0)' }));
        unmount();

        const view = onViewChange.mock.calls[0][0] as MindMapViewState;
        expect(view.mode).toBe('graph');
        renderWorkspace(course, { initialView: view });
        expect(screen.getByRole('button', { name: 'Mentions (0)' })).toHaveAttribute('aria-pressed', 'true');
    });
});
