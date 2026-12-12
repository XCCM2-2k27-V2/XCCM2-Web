import { Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { EmbedBlockView } from './Views/EmbedBlockView';
import { EMBED_PROVIDER_LABELS, type EmbedProvider } from './embedProviders';

export interface EmbedBlockAttrs {
    url?: string | null;
    provider?: EmbedProvider | null;
    embedUrl?: string | null;
    aspectRatio?: string;
    caption?: string | null;
    title?: string | null;
}

/**
 * Bloc « contenu externe » : seuls les fournisseurs de la liste blanche sont acceptés.
 * L'URL d'intégration est dérivée de l'URL saisie (aucune iframe brute stockée).
 */
export const EmbedBlock = Node.create({
    name: 'embedblock',

    group: 'block',

    atom: true,

    selectable: true,

    draggable: true,

    addAttributes() {
        return {
            url: {
                default: null,
                parseHTML: (element: HTMLElement) => element.getAttribute('data-url') || null,
            },
            provider: {
                default: null,
                parseHTML: (element: HTMLElement) => {
                    const value = element.getAttribute('data-provider');
                    return value && value in EMBED_PROVIDER_LABELS ? value : null;
                },
                renderHTML: (attributes: Record<string, any>) =>
                    attributes.provider ? { 'data-provider': attributes.provider } : {},
            },
            embedUrl: {
                default: null,
                parseHTML: (element: HTMLElement) =>
                    element.querySelector('iframe')?.getAttribute('src') ||
                    element.getAttribute('data-embed-url') ||
                    null,
                renderHTML: (attributes: Record<string, any>) =>
                    attributes.embedUrl ? { 'data-embed-url': attributes.embedUrl } : {},
            },
            aspectRatio: {
                default: '16 / 9',
                parseHTML: (element: HTMLElement) => element.getAttribute('data-aspect-ratio') || '16 / 9',
                renderHTML: (attributes: Record<string, any>) => ({
                    'data-aspect-ratio': attributes.aspectRatio || '16 / 9',
                }),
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
                    element.querySelector('iframe')?.getAttribute('title') || null,
            },
        };
    },

    parseHTML() {
        return [{ tag: 'figure[data-type="embed-block"]' }];
    },

    renderHTML({ HTMLAttributes }) {
        const embedUrl = HTMLAttributes['data-embed-url'];
        if (!embedUrl) {
            // Bloc vide (en cours de configuration) : rien à sérialiser.
            return ['figure', { 'data-type': 'embed-block', class: 'embed-block' }] as any;
        }

        const provider = HTMLAttributes['data-provider'] || 'external';
        const aspectRatio = HTMLAttributes['data-aspect-ratio'] || '16 / 9';
        const caption = HTMLAttributes['data-caption'];
        const title = HTMLAttributes.title || 'Contenu externe';

        return [
            'figure',
            {
                'data-type': 'embed-block',
                'data-provider': provider,
                'data-url': HTMLAttributes.url || '',
                'data-embed-url': embedUrl,
                'data-aspect-ratio': aspectRatio,
                class: 'embed-block',
            },
            [
                'div',
                { class: 'embed-frame', style: `aspect-ratio: ${aspectRatio};` },
                [
                    'iframe',
                    {
                        src: embedUrl,
                        title,
                        loading: 'lazy',
                        allow:
                            'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
                        allowfullscreen: 'true',
                        referrerpolicy: 'strict-origin-when-cross-origin',
                        sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups',
                    },
                ],
            ],
            ...(caption ? [['figcaption', {}, caption]] : []),
        ] as any;
    },

    addNodeView() {
        return ReactNodeViewRenderer(EmbedBlockView);
    },

    addCommands() {
        return {
            setEmbedBlock:
                (attrs: EmbedBlockAttrs = {}) =>
                    ({ commands }: any) => {
                        return commands.insertContent({
                            type: 'embedblock',
                            attrs: {
                                url: null,
                                provider: null,
                                embedUrl: null,
                                aspectRatio: '16 / 9',
                                caption: null,
                                title: null,
                                ...attrs,
                            },
                        });
                    },
        } as any;
    },
});
