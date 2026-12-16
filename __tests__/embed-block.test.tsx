import { describe, it, expect } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import React from 'react';
import TiptapEditor from '@/components/Editor/TiptapEditor';
import { resolveEmbedUrl } from '@/components/Editor/Blocks/embedProviders';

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

function findEmbed(editor: any) {
    let attrs: any = null;
    editor.state.doc.descendants((node: any) => {
        if (node.type.name === 'embedblock') {
            attrs = node.attrs;
            return false;
        }
        return true;
    });
    return attrs;
}

describe('resolveEmbedUrl', () => {
    it.each([
        ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
        ['https://youtu.be/dQw4w9WgXcQ', 'youtube', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
        ['https://vimeo.com/123456789', 'vimeo', 'https://player.vimeo.com/video/123456789'],
        ['https://dai.ly/x7abcdef', 'dailymotion', 'https://www.dailymotion.com/embed/video/x7abcdef'],
        ['https://www.loom.com/share/abc123def456', 'loom', 'https://www.loom.com/embed/abc123def456'],
        ['https://docs.google.com/presentation/d/ABCdef123/edit', 'google-slides', 'https://docs.google.com/presentation/d/ABCdef123/embed'],
    ])('accepte %s', (input, provider, embedUrl) => {
        const result = resolveEmbedUrl(input);
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.value.provider).toBe(provider);
            expect(result.value.embedUrl).toContain(embedUrl);
        }
    });

    it.each([
        ['https://evil.example.com/video/123'],
        ['javascript:alert(1)'],
        ['ftp://example.com/video.mp4'],
        ['pas une url'],
    ])('refuse %s', (input) => {
        const result = resolveEmbedUrl(input);
        expect(result.ok).toBe(false);
    });
});

describe('EmbedBlock — sérialisation', () => {
    it('sérialise un iframe avec sandbox et relit les attributs', async () => {
        const editor = await mountEditor();
        const resolution = resolveEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
        expect(resolution.ok).toBe(true);
        if (!resolution.ok) return;

        editor.chain().focus().setEmbedBlock({
            url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            provider: resolution.value.provider,
            embedUrl: resolution.value.embedUrl,
            aspectRatio: resolution.value.aspectRatio,
            title: resolution.value.title,
            caption: 'Capsule vidéo',
        }).run();

        const html = editor.getHTML();
        expect(html).toContain('data-type="embed-block"');
        expect(html).toContain('data-provider="youtube"');
        expect(html).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
        expect(html).toContain('sandbox=');
        expect(html).toContain('<figcaption>Capsule vidéo</figcaption>');

        editor.commands.setContent(html);
        const attrs = findEmbed(editor);
        expect(attrs.provider).toBe('youtube');
        expect(attrs.embedUrl).toContain('youtube-nocookie.com');
        expect(attrs.caption).toBe('Capsule vidéo');
    });

    it('insère un bloc vide tant que l’URL n’est pas validée', async () => {
        const editor = await mountEditor();
        editor.chain().focus().setEmbedBlock({}).run();
        const html = editor.getHTML();
        expect(html).toContain('data-type="embed-block"');
        expect(html).not.toContain('<iframe');
    });
});
