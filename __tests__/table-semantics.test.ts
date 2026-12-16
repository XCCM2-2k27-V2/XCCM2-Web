import { describe, it, expect, afterEach } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import { SemanticTable } from '@/extensions/TableSemantics';

let editor: Editor | null = null;

function makeEditor(content: string) {
    editor = new Editor({
        extensions: [
            StarterKit,
            SemanticTable.configure({ resizable: true, allowTableNodeSelection: true }),
            TableRow,
            TableHeader,
            TableCell,
        ],
        content,
    });
    return editor;
}

/** Position absolue d'une cellule identifiée par son texte. */
function cellPos(instance: Editor, text: string): number {
    let found = -1;
    instance.state.doc.descendants((node, pos) => {
        if (
            (node.type.name === 'tableCell' || node.type.name === 'tableHeader') &&
            node.textContent.includes(text)
        ) {
            found = pos;
            return false;
        }
        return true;
    });
    if (found < 0) throw new Error(`Cellule introuvable : ${text}`);
    return found;
}

function selectCells(instance: Editor, from: string, to: string) {
    instance.commands.setCellSelection({
        anchorCell: cellPos(instance, from),
        headCell: cellPos(instance, to),
    });
}

afterEach(() => {
    editor?.destroy();
    editor = null;
});

const TWO_ROWS =
    '<table><tbody><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>';

describe('SemanticTable — en-têtes de ligne', () => {
    it('bascule toute la ligne sélectionnée, pas la première ligne', () => {
        const instance = makeEditor(TWO_ROWS);
        selectCells(instance, '1', '1');

        expect(instance.commands.toggleHeaderRow()).toBe(true);
        let html = instance.getHTML();
        // Ligne 1 : les deux cellules deviennent des en-têtes.
        expect(html).toMatch(/<th[^>]*><p>1<\/p><\/th>/);
        expect(html).toMatch(/<th[^>]*><p>2<\/p><\/th>/);
        // Ligne 0 reste un en-tête (inchangée).
        expect(html).toMatch(/<th[^>]*><p>A<\/p><\/th>/);

        expect(instance.commands.toggleHeaderRow()).toBe(true);
        html = instance.getHTML();
        expect(html).toMatch(/<td[^>]*><p>1<\/p><\/td>/);
        expect(html).toMatch(/<td[^>]*><p>2<\/p><\/td>/);
        expect(html).toMatch(/<th[^>]*><p>A<\/p><\/th>/);
    });

    it('ne fusionne pas en en-tête une sélection mixte (th + td)', () => {
        const instance = makeEditor(
            '<table><tbody><tr><th>A</th><td>B</td></tr><tr><td>1</td><td>2</td></tr></tbody></table>'
        );
        selectCells(instance, 'A', 'B');
        expect(instance.commands.mergeCells()).toBe(true);

        let html = instance.getHTML();
        expect(html).toContain('colspan="2"');
        // La cellule fusionnée est normale : th + td ne donne pas th.
        expect(html).not.toMatch(/<th[^>]*colspan="2"/);

        expect(instance.commands.splitCell()).toBe(true);
        html = instance.getHTML();
        // Après scission, plus aucun en-tête ne subsiste sur la ligne.
        expect(html).not.toContain('<th');
        expect(html).toMatch(/<td[^>]*>.*<p>A<\/p>/);

        // On peut ensuite poser puis retirer proprement l'en-tête.
        selectCells(instance, 'A', 'A');
        expect(instance.commands.toggleHeaderRow()).toBe(true);
        expect(instance.getHTML()).toMatch(/<th[^>]*>.*<p>A<\/p>/);
        expect(instance.commands.toggleHeaderRow()).toBe(true);
        html = instance.getHTML();
        expect(html).not.toContain('<th');
        expect(html).toMatch(/<td[^>]*>.*<p>A<\/p>/);
    });

    it('fusionne en en-tête quand toutes les cellules sont des en-têtes', () => {
        const instance = makeEditor(TWO_ROWS);
        selectCells(instance, 'A', 'B');
        expect(instance.commands.mergeCells()).toBe(true);

        const html = instance.getHTML();
        expect(html).toMatch(/<th[^>]*colspan="2"/);
    });
});
