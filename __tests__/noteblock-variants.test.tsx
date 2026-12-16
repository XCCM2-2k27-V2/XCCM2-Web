import { describe, it, expect } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import React from 'react';
import TiptapEditor from '@/components/Editor/TiptapEditor';

function mountEditor(content = '<p>Contenu</p>') {
    let editor: any = null;
    let lastHtml = '';

    render(
        <TiptapEditor
            content={content}
            onChange={(html) => { lastHtml = html; }}
            onReady={(instance) => { editor = instance; }}
        />
    );

    return {
        getEditor: () => editor,
        getHtml: () => lastHtml,
    };
}

describe('NoteBlock — variantes', () => {
    it.each([
        ['definition', 'Définition'],
        ['exemple', 'Exemple'],
        ['attention', 'Attention'],
        ['a-retenir', 'À retenir'],
    ])('crée un encadré « %s »', async (variant, title) => {
        const mounted = mountEditor();
        await waitFor(() => expect(mounted.getEditor()).not.toBeNull());

        mounted.getEditor().chain().focus().setNoteBlock(variant).run();

        const html = mounted.getEditor().getHTML();
        expect(html).toContain('data-variant="' + variant + '"');
        expect(html).toContain('note-block--' + variant);
        expect(html).toContain(title);
        expect(mounted.getHtml()).toContain('data-variant="' + variant + '"');
    });

    it('conserve les anciens encadrés sans attribut de variante', async () => {
        const legacy =
            '<div data-type="note-block" class="note-block"><p>Ancien encadré</p></div>';
        const mounted = mountEditor(legacy);
        await waitFor(() => expect(mounted.getEditor()).not.toBeNull());

        const html = mounted.getEditor().getHTML();
        expect(html).toContain('data-variant="note"');
        expect(html).toContain('Ancien encadré');
    });

    it('insère un encadré vide, sans texte d’aide à effacer', async () => {
        const mounted = mountEditor();
        await waitFor(() => expect(mounted.getEditor()).not.toBeNull());

        mounted.getEditor().chain().focus().setNoteBlock('definition').run();

        const html = mounted.getEditor().getHTML();
        expect(html).not.toContain('Tapez votre note ici');
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        const content = wrapper.querySelector('.note-content');
        expect(content).not.toBeNull();
        expect(content?.textContent).toBe('');

        // Le texte d'aide est un placeholder CSS sur le paragraphe vide.
        const firstParagraph = document.querySelector('.note-content p');
        expect(firstParagraph?.className).toContain('is-empty');
    });
});
