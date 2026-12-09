/**
 * NotionMention — nœud TipTap d'une mention de notion (graphe de connaissances).
 *
 * Pourquoi un nœud : l'éditeur n'a aucune extension de lien, donc un <a> inséré
 * en HTML brut était supprimé par le schéma et la mention perdue à l'enregistrement.
 *
 * Contrat HTML (défini dans lib/notionMentions.ts ; partagé avec les lecteurs, l'aperçu et l'API) :
 *   <a data-type="notion-mention" data-reference-id="<notion_id>"
 *      href="#<notion_id>" class="notion-mention-link">Libellé</a>
 *
 * Saisie : taper « @ » en début de mot émet l'événement NOTION_MENTION_TRIGGER_EVENT
 * avec la position du « @ » ; l'hôte ouvre le sélecteur puis appelle
 * insertNotionMention(attrs, range) pour remplacer le « @ » par la mention.
 */
import { Node, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { NOTION_MENTION_CLASS, NOTION_MENTION_HTML_TYPE } from '@/lib/notionMentions';

export const NOTION_MENTION_TRIGGER_EVENT = 'notionMentionTrigger';
const TRIGGER_CHAR = '@';
/** Caractère substitué aux nœuds feuilles quand on lit le texte d'un bloc. */
const LEAF_PLACEHOLDER = '￼';

export interface NotionMentionAttrs {
    notionId: string;
    label: string;
}

/** Position du « @ » saisi, à remplacer par la mention. */
export interface MentionTriggerRange {
    from: number;
    to: number;
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        notionMention: {
            /**
             * Insère une mention suivie d'une espace. Si `range` désigne encore
             * un « @ », il est remplacé ; sinon la mention est insérée au curseur.
             */
            insertNotionMention: (attrs: NotionMentionAttrs, range?: MentionTriggerRange | null) => ReturnType;
        };
    }
    interface EditorEvents {
        [NOTION_MENTION_TRIGGER_EVENT]: MentionTriggerRange;
    }
}

/**
 * Vrai si un « @ » tapé après `textBefore` (texte du bloc avant le curseur)
 * ouvre une mention : en début de bloc, ou après une espace ou une ouverture.
 * Ainsi « contact@ecole.cm » n'ouvre rien.
 */
export function isMentionTrigger(textBefore: string): boolean {
    return textBefore.length === 0 || /[\s ([{«"'“]$/.test(textBefore);
}

export const NotionMention = Node.create({
    name: 'notionMention',
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    draggable: false,

    addAttributes() {
        return {
            notionId: {
                default: null,
                parseHTML: (element) => element.getAttribute('data-reference-id'),
                renderHTML: (attributes) => ({ 'data-reference-id': attributes.notionId }),
            },
            label: {
                default: '',
                parseHTML: (element) => element.textContent?.trim() ?? '',
                rendered: false,
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: `a[data-type="${NOTION_MENTION_HTML_TYPE}"]`,
                // Une ancre sans cible ne peut pas devenir une mention : on garde son texte.
                getAttrs: (element) => ((element as HTMLElement).getAttribute('data-reference-id') ? null : false),
            },
        ];
    },

    renderHTML({ node, HTMLAttributes }) {
        return [
            'a',
            mergeAttributes(
                {
                    'data-type': NOTION_MENTION_HTML_TYPE,
                    href: `#${node.attrs.notionId}`,
                    class: NOTION_MENTION_CLASS,
                },
                HTMLAttributes,
            ),
            node.attrs.label,
        ];
    },

    renderText({ node }) {
        return node.attrs.label;
    },

    addCommands() {
        return {
            insertNotionMention:
                (attrs, range) =>
                    ({ state, chain }) => {
                        const content = [
                            { type: this.name, attrs },
                            { type: 'text', text: ' ' },
                        ];
                        const docSize = state.doc.content.size;
                        // Le document a pu changer (édition à plusieurs) : on ne remplace
                        // la plage que si elle contient toujours le « @ ».
                        const rangeIsValid =
                            !!range &&
                            range.from >= 0 &&
                            range.to <= docSize &&
                            state.doc.textBetween(range.from, range.to) === TRIGGER_CHAR;

                        return rangeIsValid
                            ? chain().focus().insertContentAt(range, content).run()
                            : chain().focus().insertContent(content).run();
                    },
        };
    },

    addProseMirrorPlugins() {
        const editor = this.editor;
        return [
            new Plugin({
                key: new PluginKey('notionMentionTrigger'),
                props: {
                    handleTextInput(view, from, to, text) {
                        if (text !== TRIGGER_CHAR || !editor.isEditable) return false;

                        const $from = view.state.doc.resolve(from);
                        if ($from.parent.type.spec.code) return false;
                        if ($from.marks().some((mark) => mark.type.spec.code)) return false;

                        const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, LEAF_PLACEHOLDER);
                        if (!isMentionTrigger(textBefore)) return false;

                        // On insère le « @ » nous-mêmes pour connaître sa position exacte :
                        // il reste dans le texte si l'auteur ferme le sélecteur sans choisir.
                        view.dispatch(view.state.tr.insertText(TRIGGER_CHAR, from, to));
                        editor.emit(NOTION_MENTION_TRIGGER_EVENT, { from, to: from + TRIGGER_CHAR.length });
                        return true;
                    },
                },
            }),
        ];
    },
});
