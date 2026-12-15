/**
 * Tests — « Mentionnée par », sous la notion ouverte dans l'éditeur.
 * Lancer : npx vitest run __tests__/editor/NotionBacklinks.test.tsx
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import NotionBacklinks from '@/app/edit/components/NotionBacklinks';

const A = '64b000000000000000000001';
const B = '64b000000000000000000002';
const C = '64b000000000000000000003';
const structure = [{
    part_id: 'p1', chapters: [{
        chapter_id: 'c1', chapter_title: 'Chapitre 1',
        chapter_intro: `<a data-type="notion-mention" data-reference-id="${C}">Gamma</a>`,
        paragraphs: [{
            para_id: 'pa1', notions: [
                { notion_id: A, notion_name: 'Alpha', notion_content: `<a data-type="notion-mention" data-reference-id="${B}">Bêta</a>` },
                { notion_id: B, notion_name: 'Bêta', notion_content: '<p>b</p>' },
            ],
        }],
    }],
}] as never;

describe('NotionBacklinks', () => {
    it('liste les notions qui mentionnent la notion ouverte et les ouvre au clic', () => {
        const onOpen = vi.fn();
        render(<NotionBacklinks structure={structure} notionId={B} onOpen={onOpen} />);
        expect(screen.getByRole('navigation', { name: 'Mentionnée par 1 notion' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
        expect(onOpen).toHaveBeenCalledWith('notion', A);
    });

    it('signale aussi l’introduction d’un chapitre, et l’ouvre au clic', () => {
        const onOpen = vi.fn();
        render(<NotionBacklinks structure={structure} notionId={C} onOpen={onOpen} />);
        expect(screen.getByRole('navigation', { name: 'Mentionnée par 1 introduction' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Introduction de « Chapitre 1 »' }));
        expect(onOpen).toHaveBeenCalledWith('chapter', 'c1');
    });

    it('n’affiche rien si aucune notion ne la mentionne', () => {
        const { container } = render(<NotionBacklinks structure={structure} notionId={A} onOpen={vi.fn()} />);
        expect(container).toBeEmptyDOMElement();
    });
});
