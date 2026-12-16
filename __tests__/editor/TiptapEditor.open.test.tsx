/**
 * Tests — ouvrir un texte, ou changer ses droits, n'est pas le modifier : sinon la carte
 * mentale demande d'« abandonner les modifications » et l'éditeur enregistre pour rien.
 *
 * Lancer : npx vitest run __tests__/editor/TiptapEditor.open.test.tsx
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/core';
import { describe, expect, it, vi } from 'vitest';
import TiptapEditor from '@/components/Editor/TiptapEditor';

async function openEditor() {
    let editor!: Editor;
    const onChange = vi.fn();
    const ui = (readOnly: boolean) => (
        <TiptapEditor content="<p>Une file</p>" readOnly={readOnly} onChange={onChange} onReady={(e) => { editor = e; }} />
    );
    const { rerender } = render(ui(false));
    await screen.findByText('Une file');
    await waitFor(() => expect(editor).toBeDefined());
    return { editor, onChange, setReadOnly: (readOnly: boolean) => rerender(ui(readOnly)) };
}

describe('TiptapEditor — signalement des modifications', () => {
    it('ne signale aucune modification à l’ouverture', async () => {
        const { onChange } = await openEditor();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('ne signale aucune modification quand le texte passe en lecture seule, puis revient', async () => {
        const { editor, onChange, setReadOnly } = await openEditor();
        setReadOnly(true);
        expect(editor.isEditable).toBe(false);
        setReadOnly(false);
        expect(editor.isEditable).toBe(true);
        expect(onChange).not.toHaveBeenCalled();
    });

    it('signale une vraie saisie', async () => {
        const { editor, onChange } = await openEditor();
        act(() => { editor.commands.insertContentAt(1, 'Voir : '); });
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange.mock.calls[0][0]).toContain('Voir : Une file');
    });
});
