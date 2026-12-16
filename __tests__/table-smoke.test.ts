import { describe, it, expect } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';

function makeEditor(content: string) {
    return new Editor({
        extensions: [
            StarterKit,
            Table.configure({ resizable: true, allowTableNodeSelection: true }),
            TableRow,
            TableHeader,
            TableCell,
        ],
        content,
    });
}

describe('Table extension', () => {
    it('inserts a 2x3 table with a header row', () => {
        const editor = makeEditor('<p>Avant</p>');
        editor.commands.insertTable({ rows: 2, cols: 3, withHeaderRow: true });

        const html = editor.getHTML();
        expect(html).toContain('<table');
        expect(html).toContain('<th');
        expect((html.match(/<tr/g) || []).length).toBe(2);
        expect((html.match(/<col /g) || []).length).toBe(3);
        editor.destroy();
    });

    it('supports row/column operations', () => {
        const editor = makeEditor('');
        editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
        // Place le curseur dans une cellule
        editor.commands.setTextSelection(editor.state.doc.content.size - 1);

        expect(editor.commands.addRowAfter()).toBe(true);
        expect(editor.commands.addColumnAfter()).toBe(true);
        expect((editor.getHTML().match(/<tr/g) || []).length).toBe(3);

        expect(editor.commands.deleteRow()).toBe(true);
        expect(editor.commands.deleteTable()).toBe(true);
        expect(editor.getHTML()).not.toContain('<table');
        editor.destroy();
    });

    it('round-trips table HTML through setContent', () => {
        const source =
            '<table><tbody><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>';
        const editor = makeEditor(source);
        expect(editor.getHTML()).toContain('<th');
        expect(editor.getHTML()).toContain('>2<');
        editor.destroy();
    });
});
