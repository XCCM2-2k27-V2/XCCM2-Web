/**
 * Tests — sélecteur de mention branché sur un éditeur TipTap réel.
 * Lancer : npx vitest run __tests__/editor/useNotionMentionPicker.test.ts
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { NotionMention } from '@/components/Editor/Blocks/NotionMention';
import { useNotionMentionPicker } from '@/hooks/useNotionMentionPicker';

const ALPHA = { notion_id: '64b000000000000000000001', notion_name: 'Alpha' };
const BETA = { notion_id: '64b000000000000000000002', notion_name: 'Bêta' };

let editor: Editor;
afterEach(() => editor?.destroy());

function setup(content = '<p></p>') {
    editor = new Editor({ extensions: [StarterKit, NotionMention], content });
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    return renderHook(() => useNotionMentionPicker({
        editor, notions: [ALPHA, BETA], currentNotionId: ALPHA.notion_id,
    }));
}
/** Frappe de « @ » au curseur, comme le navigateur la transmet à ProseMirror. */
function typeAt() {
    const { from, to } = editor.state.selection;
    act(() => { editor.view.someProp('handleTextInput', (f) => f(editor.view, from, to, '@', () => editor.state.tr)); });
}

describe('useNotionMentionPicker', () => {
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
});
