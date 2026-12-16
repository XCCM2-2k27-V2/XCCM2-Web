import { Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { MediaBlockView } from './Views/MediaBlockView';

export type MediaType = 'video' | 'audio';

export interface MediaBlockAttrs {
    src: string;
    mediaType?: MediaType;
    poster?: string | null;
    caption?: string | null;
    title?: string | null;
}

/**
 * Bloc média : vidéo ou audio.
 * Aucun bloc existant ne couvrait ces contenus.
 */
export const MediaBlock = Node.create({
    name: 'mediablock',

    group: 'block',

    atom: true,

    selectable: true,

    draggable: true,

    addAttributes() {
        return {
            src: {
                default: null,
                parseHTML: (element: HTMLElement) =>
                    element.querySelector('video, audio')?.getAttribute('src') ||
                    element.getAttribute('src') ||
                    null,
            },
            mediaType: {
                default: 'video',
                parseHTML: (element: HTMLElement) => {
                    const declared = element.getAttribute('data-media-type');
                    if (declared === 'audio' || declared === 'video') return declared;
                    const media = element.querySelector('audio, video');
                    if (media?.tagName.toLowerCase() === 'audio') return 'audio';
                    return 'video';
                },
                renderHTML: (attributes: Record<string, any>) => ({
                    'data-media-type': attributes.mediaType === 'audio' ? 'audio' : 'video',
                }),
            },
            poster: {
                default: null,
                parseHTML: (element: HTMLElement) => element.querySelector('video')?.getAttribute('poster') || null,
            },
            caption: {
                default: null,
                parseHTML: (element: HTMLElement) =>
                    element.getAttribute('data-caption') ||
                    element.querySelector('figcaption')?.textContent ||
                    null,
                renderHTML: (attributes: Record<string, any>) =>
                    attributes.caption ? { 'data-caption': attributes.caption } : {},
            },
            title: {
                default: null,
                parseHTML: (element: HTMLElement) =>
                    element.querySelector('video, audio')?.getAttribute('title') ||
                    element.getAttribute('title') ||
                    null,
            },
        };
    },

    parseHTML() {
        return [
            { tag: 'figure[data-type="media-block"]' },
            { tag: 'video[data-type="media-block"]' },
            { tag: 'audio[data-type="media-block"]' },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        const type: MediaType = HTMLAttributes['data-media-type'] === 'audio' ? 'audio' : 'video';
        const caption = HTMLAttributes['data-caption'];

        const mediaAttributes: Record<string, any> = {
            src: HTMLAttributes.src,
            controls: 'true',
        };
        if (HTMLAttributes.title) mediaAttributes.title = HTMLAttributes.title;
        if (type === 'video' && HTMLAttributes.poster) mediaAttributes.poster = HTMLAttributes.poster;

        return [
            'figure',
            {
                'data-type': 'media-block',
                'data-media-type': type,
                class: `media-block media-block--${type}`,
            },
            [type, mediaAttributes],
            ...(caption ? [['figcaption', {}, caption]] : []),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(MediaBlockView);
    },

    addCommands() {
        return {
            setMediaBlock:
                (attrs: MediaBlockAttrs) =>
                    ({ commands }: any) => {
                        return commands.insertContent({
                            type: 'mediablock',
                            attrs: {
                                mediaType: 'video',
                                poster: null,
                                caption: null,
                                title: null,
                                ...attrs,
                            },
                        });
                    },
        } as any;
    },
});
