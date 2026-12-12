import { describe, it, expect } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import React from 'react';
import TiptapEditor from '@/components/Editor/TiptapEditor';

describe('TiptapEditor — tableaux', () => {
    it('enregistre l’extension tableau et insère un tableau', async () => {
        let editor: any = null;
        let lastHtml = '';

        render(
            <TiptapEditor
                content="<p>Contenu</p>"
                onChange={(html) => { lastHtml = html; }}
                onReady={(instance) => { editor = instance; }}
            />
        );

        await waitFor(() => expect(editor).not.toBeNull());
        expect(typeof editor.commands.insertTable).toBe('function');

        editor.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run();

        expect(editor.getHTML()).toContain('<table');
        expect(editor.getHTML()).toContain('<th');
        expect(lastHtml).toContain('<table');
    });
});
