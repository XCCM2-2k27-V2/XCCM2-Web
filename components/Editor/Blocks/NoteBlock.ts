import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { NoteBlockView } from './Views/NoteBlockView';
import { getNoteVariant, type NoteVariant } from './noteVariants';

export const NoteBlock = Node.create({
    name: 'noteblock',

    group: 'block',

    content: 'block+',

    defining: true,

    addAttributes() {
        return {
            variant: {
                default: 'note',
                parseHTML: (element: HTMLElement) => element.getAttribute('data-variant') || 'note',
                renderHTML: (attributes: Record<string, any>) => ({
                    'data-variant': attributes.variant || 'note',
                }),
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'div[data-type="note-block"]',
                contentElement: (element: HTMLElement) =>
                    element.querySelector('.note-content') || element,
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        const variant = getNoteVariant(HTMLAttributes['data-variant']);

        return [
            'div',
            mergeAttributes(HTMLAttributes, {
                'data-type': 'note-block',
                class: `note-block ${variant.className}`,
            }),
            [
                'div',
                { class: 'note-header' },
                ['span', { class: 'note-icon' }, variant.icon],
                ['span', { class: 'note-title' }, variant.title],
            ],
            ['div', { class: 'note-content' }, 0],
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(NoteBlockView);
    },

    addCommands() {
        return {
            setNoteBlock:
                (variant: NoteVariant = 'note') =>
                    ({ commands }: any) => {
                        return commands.insertContent({
                            type: 'noteblock',
                            attrs: { variant },
                            content: [
                                {
                                    type: 'paragraph',
                                    content: [{ type: 'text', text: 'Tapez votre note ici...' }],
                                },
                            ],
                        });
                    },
            toggleNoteBlock:
                () =>
                    ({ commands }: any) => {
                        return commands.toggleNode('noteblock', 'paragraph');
                    },
        } as any;
    },
});
