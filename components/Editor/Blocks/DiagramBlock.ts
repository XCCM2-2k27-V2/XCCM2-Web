import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { DiagramBlockView } from './Views/DiagramBlockView';

export const DiagramBlock = Node.create({
    name: 'diagramblock',

    group: 'block',

    atom: true,

    selectable: true,

    draggable: true,

    addAttributes() {
        return {
            code: {
                default: 'graph TD\n    A[Début] --> B{Décision}\n    B -->|Oui| C[Action A]\n    B -->|Non| D[Action B]\n    C --> E[Fin]\n    D --> E',
            },
            theme: {
                default: 'default',
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'div[data-type="diagram-block"]',
                getAttrs: (element) => {
                    const el = element as HTMLElement;
                    return {
                        code: el.getAttribute('data-code') || '',
                        theme: el.getAttribute('data-theme') || 'default',
                    };
                },
            },
        ];
    },

    renderHTML({ node, HTMLAttributes }) {
        const { code, theme } = node.attrs;
        return [
            'div',
            mergeAttributes(HTMLAttributes, {
                'data-type': 'diagram-block',
                'data-code': code,
                'data-theme': theme,
            }),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(DiagramBlockView);
    },

    addCommands() {
        return {
            setDiagramBlock:
                () =>
                    ({ commands }: any) => {
                        return commands.insertContent({ type: 'diagramblock' });
                    },
        } as any;
    },
});
