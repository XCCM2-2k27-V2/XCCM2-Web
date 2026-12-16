import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { CodeRunnerBlockView } from './Views/CodeRunnerBlockView';

export const CodeRunnerBlock = Node.create({
    name: 'coderunnerblock',

    group: 'block',

    atom: true,

    addAttributes() {
        return {
            code: {
                default: '// Tapez votre code ici...\nconsole.log("Hello World!");',
            },
            language: {
                default: 'javascript',
            },
            output: {
                default: '',
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'div[data-type="code-runner-block"]',
                getAttrs: (element) => {
                    const el = element as HTMLElement;
                    return {
                        code: el.getAttribute('data-code') || '',
                        language: el.getAttribute('data-language') || 'javascript',
                        output: el.getAttribute('data-output') || '',
                    };
                },
            },
        ];
    },

    renderHTML({ node, HTMLAttributes }) {
        const { code, language, output } = node.attrs;
        return [
            'div',
            mergeAttributes(HTMLAttributes, {
                'data-type': 'code-runner-block',
                'data-code': code,
                'data-language': language,
                'data-output': output,
            }),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(CodeRunnerBlockView);
    },

    addCommands() {
        return {
            setCoderunnerBlock:
                () =>
                    ({ commands }: any) => {
                        return commands.insertContent({ type: 'coderunnerblock' });
                    },
        } as any;
    },
});
