import { describe, it, expect } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import React from 'react';
import TiptapEditor from '@/components/Editor/TiptapEditor';

async function mountEditor() {
    let editor: any = null;
    render(
        <TiptapEditor
            content="<p>Contenu</p>"
            onChange={() => { }}
            onReady={(instance) => { editor = instance; }}
        />
    );
    await waitFor(() => expect(editor).not.toBeNull());
    return editor;
}

function findImagePos(editor: any): number {
    let pos = -1;
    editor.state.doc.descendants((node: any, nodePos: number) => {
        if (node.type.name === 'image') {
            pos = nodePos;
            return false;
        }
        return true;
    });
    return pos;
}

describe('Image — alt et légende', () => {
    it('sérialise une image simple sans légende', async () => {
        const editor = await mountEditor();
        editor.chain().focus().setImage({ src: 'https://example.com/a.png', alt: 'Un texte' }).run();

        const html = editor.getHTML();
        expect(html).toContain('<img');
        expect(html).toContain('alt="Un texte"');
        expect(html).not.toContain('<figure');
    });

    it('sérialise une figure avec légende et conserve le texte alternatif', async () => {
        const editor = await mountEditor();
        editor.chain().focus().setImage({ src: 'https://example.com/a.png', alt: 'Cycle de l’eau' }).run();

        const pos = findImagePos(editor);
        expect(pos).toBeGreaterThanOrEqual(0);
        editor.commands.setNodeSelection(pos);
        editor.chain().updateAttributes('image', { caption: 'Schéma du cycle de l’eau' }).run();

        const html = editor.getHTML();
        expect(html).toContain('<figure');
        expect(html).toContain('<figcaption>Schéma du cycle de l’eau</figcaption>');
        expect(html).toContain('alt="Cycle de l’eau"');
        expect(html).toContain('data-caption="Schéma du cycle de l’eau"');
    });

    it('relit une image simple (hors figure)', async () => {
        const editor = await mountEditor();
        editor.commands.setContent('<p><img src="https://example.com/b.png" alt="Simple" /></p>');
        const pos = findImagePos(editor);
        expect(pos).toBeGreaterThanOrEqual(0);
        expect(editor.state.doc.nodeAt(pos)?.attrs.src).toBe('https://example.com/b.png');
    });

    it('relit une figure existante et restaure la légende', async () => {
        const source =
            '<figure data-type="image" class="image-block"><img src="https://example.com/a.png" alt="Alt" data-caption="Ma légende" /><figcaption>Ma légende</figcaption></figure>';
        const editor = await mountEditor();
        editor.commands.setContent(source);

        const pos = findImagePos(editor);
        const node = editor.state.doc.nodeAt(pos);
        expect(node.attrs.caption).toBe('Ma légende');
        expect(node.attrs.alt).toBe('Alt');
    });
});
