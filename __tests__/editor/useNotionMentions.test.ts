/**
 * Tests — mentions (sélecteur, ouverture, cibles) branchées sur un éditeur TipTap réel.
 * Lancer : npx vitest run __tests__/editor/useNotionMentions.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { NotionMention, NOTION_MENTION_OPEN_EVENT } from '@/components/Editor/Blocks/NotionMention';
import { useNotionMentions } from '@/hooks/useNotionMentions';

const ALPHA = { notion_id: '64b000000000000000000001', notion_name: 'Alpha' };
const BETA = { notion_id: '64b000000000000000000002', notion_name: 'Bêta' };

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: { error: toastError } }));

const onOpen = vi.fn();
let editor: Editor;
afterEach(() => { editor?.destroy(); vi.clearAllMocks(); });

function setup(content = '<p></p>') {
    editor = new Editor({ extensions: [StarterKit, NotionMention], content });
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    return renderHook(() => useNotionMentions({
        editor, notions: [ALPHA, BETA], currentNotionId: ALPHA.notion_id, onOpen,
    }));
}
/** Frappe de « @ » au curseur, comme le navigateur la transmet à ProseMirror. */
function typeAt() {
    const { from, to } = editor.state.selection;
    act(() => { editor.view.someProp('handleTextInput', (f) => f(editor.view, from, to, '@', () => editor.state.tr)); });
}

describe('useNotionMentions', () => {
    it('propose les autres notions, jamais celle en cours d’édition', () => {
        expect(setup().result.current.mentionable).toEqual([BETA]);
    });

    it('s’ouvre à la saisie de « @ », puis remplace le « @ » par la mention', () => {
        const { result } = setup('<p>voir </p>');
        editor.commands.insertContent(' ');
        typeAt();
        expect(result.current.isOpen).toBe(true);

        act(() => { result.current.insert(BETA); result.current.close(); });
        expect(result.current.isOpen).toBe(false);
        expect(editor.getText()).not.toContain('@');
        expect(editor.getHTML()).toContain(`data-reference-id="${BETA.notion_id}"`);
    });

    it('fermé sans choix, laisse le « @ » dans le texte', () => {
        const { result } = setup();
        typeAt();
        act(() => result.current.close());
        expect(editor.getText()).toBe('@');
    });

    it('ouvert par le menu, insère au curseur sans toucher à un ancien « @ »', () => {
        const { result } = setup();
        typeAt();
        act(() => result.current.close());
        act(() => result.current.openFromMenu());
        act(() => result.current.insert(BETA));
        expect(editor.getText()).toContain('@');
        expect(editor.getHTML()).toContain(`data-reference-id="${BETA.notion_id}"`);
    });

    it('ouvre la notion mentionnée, ou dit qu’elle a été supprimée', () => {
        setup();
        act(() => { editor.emit(NOTION_MENTION_OPEN_EVENT, { notionId: BETA.notion_id }); });
        expect(onOpen).toHaveBeenCalledWith(BETA.notion_id);

        onOpen.mockClear();
        act(() => { editor.emit(NOTION_MENTION_OPEN_EVENT, { notionId: 'disparue' }); });
        expect(onOpen).not.toHaveBeenCalled();
        expect(toastError).toHaveBeenCalledWith('Cette notion a été supprimée du cours.');
    });

    it('barre dans le texte les mentions dont la notion n’existe plus', () => {
        setup('<p><a data-type="notion-mention" data-reference-id="disparue">X</a></p>');
        expect(editor.view.dom.querySelector('a')).toHaveClass('notion-mention-broken');
    });

    it('accepte un éditeur déjà détruit (panneau de la carte refermé)', () => {
        editor = new Editor({ extensions: [StarterKit, NotionMention], content: '' });
        editor.destroy();
        expect(() => renderHook(() => useNotionMentions({ editor, notions: [ALPHA], onOpen }))).not.toThrow();
    });
});
