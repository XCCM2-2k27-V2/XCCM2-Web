/**
 * Tests — fichier JSON importé : les identifiants d'origine des notions sont gardés
 * (sans eux, les mentions entre notions du fichier ne peuvent pas être reliées).
 *
 * Lancer : npx vitest run __tests__/editor/ImportPanel.mentions.test.tsx
 */
import { it, expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import ImportPanel from '@/components/Editor/Panels/ImportPanel';

it('garde l’identifiant d’origine des notions, à tous les niveaux', async () => {
    const onImportFile = vi.fn();
    const { container } = render(<ImportPanel granules={[]} onDragStart={vi.fn()} onImportFile={onImportFile} />);
    const json = [
        { type: 'paragraph', para_name: 'Bases', children: [{ type: 'notion', notion_id: 'pile', notion_name: 'Pile' }] },
        { type: 'notion', notion_id: 'file', notion_name: 'File' },
    ];
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File([JSON.stringify(json)], 'cours.json')] });
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await waitFor(() => expect(onImportFile).toHaveBeenCalledOnce());
    const [paragraph, notion] = onImportFile.mock.calls[0][0];
    expect(paragraph.children[0].notion_id).toBe('pile');
    expect(notion.notion_id).toBe('file');
});
