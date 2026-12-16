/**
 * Tests — mentions dans le panneau d'édition de la carte mentale : « @ » et Ctrl+clic
 * y fonctionnent comme dans l'éditeur principal.
 *
 * Lancer : npx vitest run __tests__/editor/MindMapMentions.test.tsx
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { NotionMention } from '@/components/Editor/Blocks/NotionMention';

/** Dernier éditeur ouvert dans le panneau : un vrai TipTap, sans l'habillage de TiptapEditor. */
let editor: Editor;
vi.mock('@/components/Editor/TiptapEditor', async () => {
    const { useEffect, useRef } = await import('react');
    return {
        default: function FakeTiptap({ content, onChange, onReady }: {
            content: string; onChange: (html: string) => void; onReady: (e: Editor) => void;
        }) {
            const host = useRef<HTMLDivElement>(null);
            useEffect(() => {
                const created = new Editor({
                    element: host.current!, extensions: [StarterKit, NotionMention], content,
                    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
                });
                editor = created;
                onReady(created);
                return () => created.destroy();
                // eslint-disable-next-line react-hooks/exhaustive-deps
            }, []);
            return <div ref={host} />;
        },
    };
});
vi.mock('@/components/Editor/EditorToolBar', () => ({ default: () => null }));
vi.mock('@/services/exerciseService', () => ({ exerciseService: { getExercises: vi.fn().mockResolvedValue([]) } }));

import { MindMapWorkspace } from '@/components/Editor/MindMapWorkspace';

const A = '64b000000000000000000001';
const B = '64b000000000000000000002';
const mention = (id: string, label: string) =>
    `<a data-type="notion-mention" data-reference-id="${id}" href="#${id}" class="notion-mention-link">${label}</a>`;
const PARTS = [{
    part_id: 'p1', part_title: 'Partie 1', part_number: 1, chapters: [{
        chapter_id: 'c1', chapter_title: 'Chapitre 1', chapter_number: 1, paragraphs: [{
            para_id: 'pa1', para_name: 'Paragraphe 1', para_number: 1, notions: [
                { notion_id: A, notion_name: 'Alpha', notion_content: `<p>${mention(B, 'Bêta')}</p>`, notion_number: 1 },
                { notion_id: B, notion_name: 'Bêta', notion_content: '<p>texte de bêta</p>', notion_number: 2 },
            ],
        }],
    }],
}];

const onSaveContent = vi.fn();
const onUpdateContext = vi.fn();

beforeEach(() => {
    onSaveContent.mockResolvedValue(true);
    const noop = vi.fn();
    render(
        <MindMapWorkspace
            projectName="Projet" projectId="proj" parts={PARTS} onClose={noop}
            onSaveContent={onSaveContent} onUpdateContext={onUpdateContext}
            onCreatePart={noop} onCreateChapter={noop} onCreateParagraph={noop} onCreateNotion={noop}
            onRename={noop} onDelete={noop} onMove={noop}
        />,
    );
});
afterEach(() => vi.clearAllMocks());

async function openDrawer(label: string) {
    await act(async () => { fireEvent.doubleClick(screen.getByTitle(label)); });
    await screen.findByRole('heading', { name: label });
}
const ctrlClickMention = () => act(async () => {
    fireEvent.click(editor.view.dom.querySelector('a')!, { ctrlKey: true });
});

describe('panneau d’édition de la carte mentale', () => {
    it('« @ » propose les autres notions et insère la mention choisie', async () => {
        await openDrawer('Bêta');
        editor.commands.setContent('<p></p>');
        act(() => { editor.view.someProp('handleTextInput', (f) => f(editor.view, 1, 1, '@', () => editor.state.tr)); });

        const list = await screen.findByRole('listbox', { name: 'Notions du projet' });
        expect(within(list).getAllByRole('option')).toHaveLength(1);
        fireEvent.click(within(list).getByRole('option', { name: /Alpha/ }));
        expect(editor.getHTML()).toContain(`data-reference-id="${A}"`);
        expect(editor.getText()).not.toContain('@');
    });

    it('Ctrl+clic enregistre le texte en cours, puis ouvre la notion mentionnée', async () => {
        await openDrawer('Alpha');
        act(() => { editor.commands.insertContentAt(1, 'ajout '); });
        await ctrlClickMention();

        expect(onSaveContent).toHaveBeenCalledWith(A, expect.stringContaining('ajout'));
        await screen.findByRole('heading', { name: 'Bêta' });
        await waitFor(() => expect(editor.getText()).toBe('texte de bêta'));
        expect(onUpdateContext).toHaveBeenLastCalledWith('notion', B);
    });

    it('reste sur le texte en cours si son enregistrement échoue', async () => {
        onSaveContent.mockResolvedValue(false);
        await openDrawer('Alpha');
        act(() => { editor.commands.insertContentAt(1, 'ajout '); });
        onUpdateContext.mockClear();
        await ctrlClickMention();

        expect(screen.getByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
        expect(editor.getText()).toContain('ajout');
        expect(onUpdateContext).not.toHaveBeenCalled();
    });
});
