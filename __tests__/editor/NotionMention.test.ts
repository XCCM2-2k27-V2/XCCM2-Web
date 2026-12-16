/**
 * Tests — nœud NotionMention (graphe de connaissances)
 *
 * Éditeur TipTap réel (jsdom), sans mock : on vérifie le contrat HTML lu par les
 * lecteurs et l'API, la commande d'insertion et le déclencheur « @ ».
 *
 * Lancer : npm test -- __tests__/editor/NotionMention.test.ts
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {
    NotionMention,
    NOTION_MENTION_OPEN_EVENT,
    NOTION_MENTION_TRIGGER_EVENT,
    isMentionTrigger,
} from '@/components/Editor/Blocks/NotionMention';

const MENTION_HTML =
    '<a data-type="notion-mention" data-reference-id="n1" href="#n1" class="notion-mention-link">Récursivité</a>';

let editor: Editor | null = null;

function createEditor(content: string | object): Editor {
    editor = new Editor({ extensions: [StarterKit, NotionMention], content });
    return editor;
}

/**
 * Paragraphe contenant `text`, curseur à la fin. On passe par le JSON : l'analyse
 * HTML supprimerait l'espace finale de « Voir ».
 */
function createEditorAtEnd(text: string): Editor {
    const ed = createEditor({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    });
    ed.commands.setTextSelection(ed.state.doc.content.size - 1);
    return ed;
}

/** Attributs de la première mention du HTML produit (l'ordre des attributs est libre). */
function firstMentionAttributes(html: string): Record<string, string> {
    const anchor = new DOMParser().parseFromString(html, 'text/html').querySelector('a');
    if (!anchor) return {};
    return Object.fromEntries(Array.from(anchor.attributes).map((a) => [a.name, a.value]));
}

/** Simule la frappe d'un caractère au curseur, comme le ferait le navigateur. */
function typeChar(ed: Editor, char: string): void {
    const { from, to } = ed.state.selection;
    const defaultInsert = () => ed.state.tr.insertText(char, from, to);
    const handled = ed.view.someProp('handleTextInput', (fn) => fn(ed.view, from, to, char, defaultInsert));
    if (!handled) ed.view.dispatch(defaultInsert());
}

function mentionNodes(ed: Editor) {
    const nodes: { notionId: string; label: string }[] = [];
    ed.state.doc.descendants((node) => {
        if (node.type.name === 'notionMention') nodes.push(node.attrs as { notionId: string; label: string });
    });
    return nodes;
}

afterEach(() => {
    editor?.destroy();
    editor = null;
});

describe('NotionMention — contrat HTML', () => {
    it('lit une mention enregistrée et la restitue à l’identique', () => {
        const ed = createEditor(`<p>Voir ${MENTION_HTML} plus loin</p>`);

        expect(mentionNodes(ed)).toEqual([{ notionId: 'n1', label: 'Récursivité' }]);
        const html = ed.getHTML();
        expect(firstMentionAttributes(html)).toEqual({
            'data-type': 'notion-mention',
            'data-reference-id': 'n1',
            href: '#n1',
            class: 'notion-mention-link',
        });
        expect(new DOMParser().parseFromString(html, 'text/html').body.textContent).toBe('Voir Récursivité plus loin');
    });

    it('garde le texte d’une ancre sans identifiant de notion', () => {
        const ed = createEditor('<p><a data-type="notion-mention">Orpheline</a></p>');

        expect(mentionNodes(ed)).toEqual([]);
        expect(ed.getText()).toBe('Orpheline');
    });

    it('rend le libellé dans le texte brut', () => {
        const ed = createEditor(`<p>Voir ${MENTION_HTML}</p>`);
        expect(ed.getText()).toBe('Voir Récursivité');
    });
});

describe('NotionMention — commande insertNotionMention', () => {
    const attrs = { notionId: 'n2', label: 'Pile' };

    it('insère la mention au curseur suivie d’une espace', () => {
        const ed = createEditorAtEnd('Voir ');

        ed.commands.insertNotionMention(attrs);

        expect(mentionNodes(ed)).toEqual([attrs]);
        expect(ed.getText()).toBe('Voir Pile ');
    });

    it('remplace le « @ » désigné par la plage', () => {
        const ed = createEditorAtEnd('Voir @');
        const at = ed.state.doc.content.size - 2; // position du « @ »

        ed.commands.insertNotionMention(attrs, { from: at, to: at + 1 });

        expect(ed.getText()).toBe('Voir Pile ');
    });

    it('ignore une plage périmée et n’écrase pas le texte', () => {
        const ed = createEditorAtEnd('Voir x');
        const end = ed.state.selection.from;

        ed.commands.insertNotionMention(attrs, { from: end - 1, to: end });

        expect(ed.getText()).toBe('Voir xPile ');
    });

    it('ignore une plage hors du document', () => {
        const ed = createEditorAtEnd('Voir ');

        expect(() => ed.commands.insertNotionMention(attrs, { from: 500, to: 501 })).not.toThrow();
        expect(mentionNodes(ed)).toEqual([attrs]);
    });
});

describe('NotionMention — déclencheur « @ »', () => {
    it.each([
        ['', true],
        ['Voir ', true],
        ['Voir ', true],
        ['(', true],
        ['«', true],
        ['contact', false],
        ['Voir x', false],
    ])('isMentionTrigger(%j) → %s', (textBefore, expected) => {
        expect(isMentionTrigger(textBefore)).toBe(expected);
    });

    it('émet la position du « @ » tapé après une espace et le garde dans le texte', () => {
        const ed = createEditorAtEnd('Voir ');
        const listener = vi.fn();
        ed.on(NOTION_MENTION_TRIGGER_EVENT, listener);

        typeChar(ed, '@');

        expect(ed.getText()).toBe('Voir @');
        expect(listener).toHaveBeenCalledTimes(1);
        const range = listener.mock.calls[0][0];
        expect(ed.state.doc.textBetween(range.from, range.to)).toBe('@');
    });

    it('n’émet rien au milieu d’un mot (adresse électronique)', () => {
        const ed = createEditorAtEnd('contact');
        const listener = vi.fn();
        ed.on(NOTION_MENTION_TRIGGER_EVENT, listener);

        typeChar(ed, '@');

        expect(listener).not.toHaveBeenCalled();
        expect(ed.getText()).toBe('contact@');
    });

    it('n’émet rien dans un bloc de code', () => {
        const ed = createEditor('<pre><code>x = </code></pre>');
        ed.commands.setTextSelection(ed.state.doc.content.size - 1);
        const listener = vi.fn();
        ed.on(NOTION_MENTION_TRIGGER_EVENT, listener);

        typeChar(ed, '@');

        expect(listener).not.toHaveBeenCalled();
    });

    it('enchaîne « @ » puis le choix d’une notion', () => {
        const ed = createEditorAtEnd('Voir ');
        let range: { from: number; to: number } | null = null;
        ed.on(NOTION_MENTION_TRIGGER_EVENT, (r) => { range = r; });

        typeChar(ed, '@');
        ed.commands.insertNotionMention({ notionId: 'n3', label: 'File' }, range);

        expect(ed.getText()).toBe('Voir File ');
        expect(ed.getHTML()).toContain('data-reference-id="n3"');
    });
});

describe('NotionMention — mentions rompues', () => {
    const anchor = (ed: Editor) => ed.view.dom.querySelector('a')!;

    it('ne juge rien avant de connaître les notions du projet', () => {
        expect(anchor(createEditor(`<p>${MENTION_HTML}</p>`))).not.toHaveClass('notion-mention-broken');
    });

    it('barre la mention quand sa cible disparaît, et la rétablit quand elle revient', () => {
        const ed = createEditor(`<p>${MENTION_HTML}</p>`);
        const onUpdate = vi.fn();
        ed.on('update', onUpdate);
        const saved = ed.getHTML();

        ed.commands.setNotionMentionTargets(new Map([['n1', 'Récursivité']]));
        expect(anchor(ed)).not.toHaveClass('notion-mention-broken');
        expect(anchor(ed)).toHaveAttribute('title', 'Ctrl+clic pour ouvrir « Récursivité »');

        ed.commands.setNotionMentionTargets(new Map());
        expect(anchor(ed)).toHaveClass('notion-mention-link', 'notion-mention-broken');

        // Affichage seul : rien à enregistrer
        expect(ed.getHTML()).toBe(saved);
        expect(onUpdate).not.toHaveBeenCalled();

        ed.commands.setNotionMentionTargets(new Map([['n1', 'Récursivité']]));
        expect(anchor(ed)).not.toHaveClass('notion-mention-broken');
    });

    it('signale aussi une mention rompue ajoutée ensuite (collage, autre auteur)', () => {
        const ed = createEditor('<p>a</p>');
        ed.commands.setNotionMentionTargets(new Map());
        ed.commands.setContent(`<p>${MENTION_HTML}</p>`);
        expect(anchor(ed)).toHaveClass('notion-mention-broken');
    });
});

describe('NotionMention — ouverture', () => {
    function setup() {
        const ed = createEditor(`<p>Voir ${MENTION_HTML}</p>`);
        const onOpen = vi.fn();
        ed.on(NOTION_MENTION_OPEN_EVENT, onOpen);
        const click = (init: MouseEventInit = {}) => {
            const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
            ed.view.dom.querySelector('a')!.dispatchEvent(event);
            return event;
        };
        return { ed, onOpen, click };
    }

    it.each([['Ctrl', { ctrlKey: true }], ['⌘', { metaKey: true }]])('%s+clic ouvre la notion sans suivre le lien', (_key, init) => {
        const { onOpen, click } = setup();
        expect(click(init).defaultPrevented).toBe(true);
        expect(onOpen).toHaveBeenCalledWith({ notionId: 'n1' });
    });

    it('le clic simple reste réservé à l’édition, sauf en lecture seule', () => {
        const { ed, onOpen, click } = setup();
        // Le lien n'est pas suivi pour autant : il ajouterait « #n1 » à l'adresse de la page
        expect(click().defaultPrevented).toBe(true);
        expect(onOpen).not.toHaveBeenCalled();
        ed.setEditable(false);
        click();
        expect(onOpen).toHaveBeenCalledWith({ notionId: 'n1' });
    });

    it('au clavier, Ctrl+Entrée ouvre la mention sélectionnée et ne fait rien d’autre ailleurs', () => {
        const { ed, onOpen } = setup();
        ed.commands.setNodeSelection(6);
        ed.commands.keyboardShortcut('Mod-Enter');
        expect(onOpen).toHaveBeenCalledWith({ notionId: 'n1' });
        expect(ed.getText()).toBe('Voir Récursivité');

        onOpen.mockClear();
        ed.commands.setTextSelection(2);
        ed.commands.keyboardShortcut('Mod-Enter');
        expect(onOpen).not.toHaveBeenCalled();
    });
});
