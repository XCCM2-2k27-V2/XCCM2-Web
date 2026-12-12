import { describe, it, expect } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import React from 'react';
import TiptapEditor from '@/components/Editor/TiptapEditor';

async function mountEditor() {
    let editor: any = null;
    let lastHtml = '';
    render(
        <TiptapEditor
            content="<p>Contenu</p>"
            onChange={(html) => { lastHtml = html; }}
            onReady={(instance) => { editor = instance; }}
        />
    );
    await waitFor(() => expect(editor).not.toBeNull());
    return { editor, getHtml: () => lastHtml };
}

function findMedia(editor: any) {
    let attrs: any = null;
    editor.state.doc.descendants((node: any) => {
        if (node.type.name === 'mediablock') {
            attrs = node.attrs;
            return false;
        }
        return true;
    });
    return attrs;
}

describe('MediaBlock — vidéo et audio', () => {
    it('sérialise une vidéo avec légende et contrôles', async () => {
        const { editor, getHtml } = await mountEditor();
        editor.chain().focus().setMediaBlock({
            src: 'https://cdn.example.com/cours.mp4',
            mediaType: 'video',
            poster: 'https://cdn.example.com/poster.jpg',
            caption: 'Démonstration',
        }).run();

        const html = editor.getHTML();
        expect(html).toContain('data-type="media-block"');
        expect(html).toContain('data-media-type="video"');
        expect(html).toContain('<video');
        expect(html).toContain('src="https://cdn.example.com/cours.mp4"');
        expect(html).toContain('poster="https://cdn.example.com/poster.jpg"');
        expect(html).toContain('controls');
        expect(html).toContain('<figcaption>Démonstration</figcaption>');
        expect(getHtml()).toContain('media-block');

        const attrs = findMedia(editor);
        expect(attrs.mediaType).toBe('video');
        expect(attrs.caption).toBe('Démonstration');
    });

    it('sérialise un audio et le relit', async () => {
        const { editor } = await mountEditor();
        editor.chain().focus().setMediaBlock({
            src: 'https://cdn.example.com/podcast.mp3',
            mediaType: 'audio',
            caption: 'Épisode 1',
        }).run();

        const html = editor.getHTML();
        expect(html).toContain('<audio');
        expect(html).toContain('data-media-type="audio"');

        editor.commands.setContent(html);
        const attrs = findMedia(editor);
        expect(attrs.mediaType).toBe('audio');
        expect(attrs.src).toBe('https://cdn.example.com/podcast.mp3');
        expect(attrs.caption).toBe('Épisode 1');
    });
});
