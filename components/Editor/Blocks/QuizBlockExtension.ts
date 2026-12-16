import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { QuizBlockView } from './Views/QuizBlockView';

export const QuizBlock = Node.create({
    name: 'quizblock',

    group: 'block',

    atom: true,

    addAttributes() {
        return {
            question: {
                default: 'Quelle est la capitale de la France ?',
            },
            options: {
                default: ['Paris', 'Lyon', 'Marseille', 'Bordeaux'],
            },
            correctIndex: {
                default: 0,
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'div[data-type="quiz-block"]',
                getAttrs: (element) => {
                    const el = element as HTMLElement;
                    let options: string[] = [];
                    try {
                        options = JSON.parse(el.getAttribute('data-options') || '[]');
                    } catch {
                        options = [];
                    }
                    const correctIndex = Number(el.getAttribute('data-correct-index'));
                    return {
                        question: el.getAttribute('data-question') || '',
                        options,
                        correctIndex: Number.isFinite(correctIndex) ? correctIndex : 0,
                    };
                },
            },
        ];
    },

    renderHTML({ node, HTMLAttributes }) {
        const { question, options, correctIndex } = node.attrs;
        return [
            'div',
            mergeAttributes(HTMLAttributes, {
                'data-type': 'quiz-block',
                'data-question': question,
                'data-options': JSON.stringify(options ?? []),
                'data-correct-index': String(correctIndex ?? 0),
            }),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(QuizBlockView);
    },

    addCommands() {
        return {
            setQuizBlock:
                () =>
                    ({ commands }: any) => {
                        return commands.insertContent({ type: 'quizblock' });
                    },
        } as any;
    },
});
