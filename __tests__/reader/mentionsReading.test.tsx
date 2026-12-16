/**
 * Tests — mentions côté étudiant : « Mentionnée par » et graphe des notions, dans le lecteur
 * public et le lecteur de classe.
 *
 * Lancer : npx vitest run __tests__/reader/mentionsReading.test.tsx
 */
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { toastMock } = vi.hoisted(() => ({ toastMock: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: toastMock }));
vi.mock('@/components/Editor/ExerciseCarousel', () => ({ default: () => null }));

import ReaderContent from '@/app/book-reader/components/ReaderContent';
import ClassroomReaderContent from '@/app/classrooms/[classId]/reader/components/ClassroomReaderContent';
import type { Part } from '@/services/documentService';
import { renderWithIntl, type TestLocale } from '@/src/test/helpers/renderWithIntl';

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

    function read(notionId: string, { lockedIds, structure = course(), locale }: { lockedIds?: Set<string>; structure?: Part[]; locale?: TestLocale } = {}) {
        const notion = structure[0].chapters[0].paragraphs[0].notions.find((n) => n.notion_id === notionId)!;
        const props = {
            doc: {}, project: {}, structure, fontSize: 16, onCollect: vi.fn(), lockedIds, onNavigateToNotion: onNavigate,
            playlist: [], currentIndex: 0, currentItem: { type: 'notion', data: notion, context: { partTitle: 'Structures' } },
            isFirst: true, isLast: false, progress: 0, nextStep: vi.fn(), prevStep: vi.fn(), exercisesByNotion: {},
        };
        return renderWithIntl(<Reader {...props} />, locale);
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

    it('s’affiche en anglais, pluriels et notion supprimée compris', () => {
        read(FILE, { locale: 'en', lockedIds: new Set([ARBRE]) });
        expect(screen.getByRole('navigation', { name: 'Mentioned by 2 notions' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'View the notion graph' }));
        const dialog = screen.getByRole('dialog', { name: 'Notion graph' });
        const graph = within(dialog);
        for (const name of ['Close the graph', 'Zoom in', 'Zoom out', 'Recenter']) {
            expect(graph.getByRole('button', { name })).toBeInTheDocument();
        }
        expect(graph.getByTitle('Go to “File”')).toBeInTheDocument();
        expect(graph.getByTitle('“Arbre” will be available after the current step')).toBeInTheDocument();
        expect(graph.getByRole('button', { name: /^Arbre ?, mentions File, Deleted notion$/ })).toBeInTheDocument();
        expect(graph.getByText('broken mention')).toBeInTheDocument();
        expect(dialog.textContent).not.toMatch(/mentionne|supprimée|rompue|Cliquez/);
    });

    it('déplacer le graphe bouge le calque, sans redessiner les notions', () => {
        read(FILE);
        const node = openGraph().getByTitle('Aller à « File »');
        const layer = node.parentElement!;
        const before = { layer: layer.style.transform, node: node.getAttribute('style') };
        fireEvent.pointerDown(layer, { clientX: 10, clientY: 10 });
        fireEvent.pointerMove(layer, { clientX: 60, clientY: 40 });
        expect(layer.style.transform).not.toBe(before.layer);
        expect(node.getAttribute('style')).toBe(before.node);
    });

    it('la molette zoome le graphe sans faire défiler la page', () => {
        read(FILE);
        const node = openGraph().getByTitle('Aller à « File »');
        const width = parseFloat(node.style.width);
        // fireEvent renvoie faux quand le défilement par défaut est annulé
        expect(fireEvent.wheel(node, { deltaY: -100 })).toBe(false);
        expect(parseFloat(node.style.width)).toBeGreaterThan(width);
    });

    it('ne propose pas de graphe quand aucune notion n’en mentionne une autre', () => {
        read(FILE, { structure: course({ [PILE]: '<p>a</p>', [ARBRE]: '<p>b</p>' }) });
        expect(screen.queryByRole('button', { name: 'Voir le graphe des notions' })).not.toBeInTheDocument();
    });
});
