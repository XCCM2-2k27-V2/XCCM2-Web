/**
 * Tests — mentions côté étudiant : « Mentionnée par » et graphe des notions, dans le lecteur
 * public et le lecteur de classe.
 *
 * Lancer : npx vitest run __tests__/reader/mentionsReading.test.tsx
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { toastMock } = vi.hoisted(() => ({ toastMock: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: toastMock }));
vi.mock('@/components/Editor/ExerciseCarousel', () => ({ default: () => null }));

import ReaderContent from '@/app/book-reader/components/ReaderContent';
import ClassroomReaderContent from '@/app/classrooms/[classId]/reader/components/ClassroomReaderContent';
import type { Part } from '@/services/documentService';

const PILE = '64b000000000000000000001';
const FILE = '64b000000000000000000002';
const ARBRE = '64b000000000000000000003';
const SEULE = '64b000000000000000000004';
const GONE = '64b0000000000000000000ff';
const mention = (id: string) =>
    `<a data-type="notion-mention" data-reference-id="${id}" href="#${id}" class="notion-mention-link">lien</a>`;

/** Pile → File, Arbre → File, Arbre → notion supprimée ; l'introduction de la partie → File. */
const course = (contents: Record<string, string> = {}): Part[] => [{
    part_id: 'p1', part_title: 'Structures', part_number: 1, part_intro: `<p>${mention(FILE)}</p>`,
    chapters: [{
        chapter_id: 'c1', chapter_title: 'Linéaires', chapter_number: 1,
        paragraphs: [{
            para_id: 'pa1', para_name: 'Bases', para_number: 1,
            notions: [
                [PILE, 'Pile', `<p>${mention(FILE)}</p>`],
                [FILE, 'File', '<p>Premier arrivé.</p>'],
                [ARBRE, 'Arbre', `<p>${mention(FILE)} ${mention(GONE)}</p>`],
                [SEULE, 'Seule', '<p>Sans lien.</p>'],
            ].map(([id, name, html], i) => ({
                notion_id: id, notion_name: name, notion_number: i + 1, notion_content: contents[id] ?? html,
            })),
        }],
    }],
}];

const READERS = [['lecteur public', ReaderContent], ['lecteur de classe', ClassroomReaderContent]] as const;

describe.each(READERS)('%s', (_name, Reader) => {
    const onNavigate = vi.fn();
    beforeEach(() => {
        vi.clearAllMocks();
        window.scrollTo = vi.fn() as never;
    });

    function read(notionId: string, { lockedIds, structure = course() }: { lockedIds?: Set<string>; structure?: Part[] } = {}) {
        const notion = structure[0].chapters[0].paragraphs[0].notions.find((n) => n.notion_id === notionId)!;
        const props = {
            doc: {}, project: {}, structure, fontSize: 16, onCollect: vi.fn(), lockedIds, onNavigateToNotion: onNavigate,
            playlist: [], currentIndex: 0, currentItem: { type: 'notion', data: notion, context: { partTitle: 'Structures' } },
            isFirst: true, isLast: false, progress: 0, nextStep: vi.fn(), prevStep: vi.fn(), exercisesByNotion: {},
        };
        return render(<Reader {...props} />);
    }
    const openGraph = () => {
        fireEvent.click(screen.getByRole('button', { name: 'Voir le graphe des notions' }));
        return within(screen.getByRole('dialog', { name: 'Graphe des notions' }));
    };

    it('liste les notions qui mentionnent la notion lue, sans les introductions', () => {
        read(FILE);
        const nav = within(screen.getByRole('navigation', { name: 'Mentionnée par 2 notions' }));
        expect(nav.getAllByRole('button').map((b) => b.textContent)).toEqual(['Pile', 'Arbre']);
        fireEvent.click(nav.getByRole('button', { name: 'Arbre' }));
        expect(onNavigate).toHaveBeenCalledWith(ARBRE);
    });

    it('n’affiche rien sous une notion que personne ne mentionne', () => {
        read(PILE);
        expect(screen.queryByText(/Mentionnée par/)).not.toBeInTheDocument();
    });

    it('n’ouvre pas une notion verrouillée depuis « Mentionnée par »', () => {
        read(FILE, { lockedIds: new Set([ARBRE]) });
        const arbre = screen.getByRole('button', { name: 'Arbre' });
        expect(arbre).toHaveAttribute('aria-disabled', 'true');
        fireEvent.click(arbre);
        expect(onNavigate).not.toHaveBeenCalled();
        expect(toastMock).toHaveBeenCalledWith(expect.stringContaining('Arbre'), expect.anything());
    });

    it('montre les notions reliées, signale celle qu’on lit et dit ce que chacune mentionne', () => {
        read(FILE);
        const graph = openGraph();
        expect(graph.getByTitle('Aller à « File »')).toHaveAttribute('aria-current', 'true');
        expect(graph.getByRole('button', { name: /^Arbre ?, mentionne File, Notion supprimée$/ })).toBeInTheDocument();
        expect(graph.getByTitle('Aller à « Pile »')).not.toHaveAttribute('aria-current');
        expect(graph.queryByText('Seule')).not.toBeInTheDocument();
        expect(graph.queryByText('Structures')).not.toBeInTheDocument();
        expect(graph.getByText('mention rompue')).toBeInTheDocument();
    });

    it('un clic dans le graphe ouvre la notion et ferme la fenêtre', () => {
        read(FILE);
        fireEvent.click(openGraph().getByTitle('Aller à « Pile »'));
        expect(onNavigate).toHaveBeenCalledWith(PILE);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('le graphe reste ouvert sur une notion verrouillée ; une notion supprimée n’est pas un bouton', () => {
        read(FILE, { lockedIds: new Set([ARBRE]) });
        const graph = openGraph();
        fireEvent.click(graph.getByTitle(/« Arbre » sera accessible/));
        fireEvent.click(graph.getByText('Notion supprimée'));
        expect(onNavigate).not.toHaveBeenCalled();
        expect(toastMock).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(graph.getByText('Notion supprimée').closest('button')).toBeNull();
    });

    it('Échap ferme le graphe et rend le focus au bouton', () => {
        read(FILE);
        const button = screen.getByRole('button', { name: 'Voir le graphe des notions' });
        button.focus();
        openGraph();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(button).toHaveFocus();
    });

    it('ne propose pas de graphe quand aucune notion n’en mentionne une autre', () => {
        read(FILE, { structure: course({ [PILE]: '<p>a</p>', [ARBRE]: '<p>b</p>' }) });
        expect(screen.queryByRole('button', { name: 'Voir le graphe des notions' })).not.toBeInTheDocument();
    });
});
