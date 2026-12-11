import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

vi.mock('@tiptap/react', () => ({
  NodeViewWrapper: ({ children, ...p }: any) => <div {...p}>{children}</div>,
  NodeViewContent: () => <div />,
}));
vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
  return { default: toast };
});
const getVaultItems = vi.fn();
vi.mock('@/services/vaultService', () => ({ vaultService: { getVaultItems: () => getVaultItems() } }));
const getItems = vi.fn();
const recordDownload = vi.fn();
vi.mock('@/services/marketplaceService', () => ({
  marketplaceService: { getItems: (...a: unknown[]) => getItems(...a), recordDownload: (...a: unknown[]) => recordDownload(...a) },
}));

import toast from 'react-hot-toast';
import { runCode, previewDocument } from '@/components/Editor/Blocks/codeRunner';
import { nextPhase, usePomodoroStore, PHASES } from '@/components/Editor/PomodoroTimer';
import { QuizBlockView } from '@/components/Editor/Blocks/Views/QuizBlockView';
import { firstImageFile } from '@/components/Editor/Blocks/Views/CaptureZoneBlockView';
import { applyFormatCommand, editorCan } from '@/app/edit/lib/editorCommands';
import VaultPanel from '@/components/Editor/Panels/VaultPanel';
import MarketplacePanel from '@/components/Editor/Panels/MarketplacePanel';
import ImportPanel from '@/components/Editor/Panels/ImportPanel';
import Granule from '@/components/Editor/Granule';

beforeEach(() => vi.clearAllMocks());

describe('bloc Code : exécution réelle', () => {
  it('refuse un code vide et explique que Python n est pas disponible', async () => {
    expect((await runCode('javascript', '   ')).ok).toBe(false);
    const py = await runCode('python', 'print(1)');
    expect(py.ok).toBe(false);
    expect(py.output).toMatch(/Python n'est pas disponible/);
  });

  it('HTML et CSS donnent un aperçu', async () => {
    expect((await runCode('html', '<h1>Salut</h1>')).ok).toBe(true);
    expect(previewDocument('html', '<h1>Salut</h1>')).toBe('<h1>Salut</h1>');
    expect(previewDocument('css', 'h1{color:red}')).toContain('<style>h1{color:red}</style>');
  });

  it('JavaScript sans Web Worker : message clair, pas de faux résultat', async () => {
    const r = await runCode('javascript', 'console.log(1)');
    expect(r.output).not.toMatch(/Hello World/);
    if (typeof Worker === 'undefined') expect(r.ok).toBe(false);
  });
});

describe('Pomodoro', () => {
  it('pause longue toutes les 4 sessions', () => {
    expect(nextPhase('work', 1)).toBe('shortBreak');
    expect(nextPhase('work', 4)).toBe('longBreak');
    expect(nextPhase('shortBreak', 4)).toBe('work');
  });

  it('le temps tourne même fenêtre fermée et passe à la phase suivante', () => {
    const s = usePomodoroStore.getState();
    s.setPhase('work');
    s.toggle(0);
    expect(usePomodoroStore.getState().endsAt).toBe(PHASES.work.duration * 1000);
    expect(usePomodoroStore.getState().tick(1000)).toBe(false);
    expect(usePomodoroStore.getState().tick(PHASES.work.duration * 1000)).toBe(true);
    expect(usePomodoroStore.getState().phase).toBe('shortBreak');
    expect(usePomodoroStore.getState().sessions).toBe(1);
  });
});

describe('Quiz : testable en lecture', () => {
  const props = (over = {}) => ({
    node: { attrs: { question: 'Capitale ?', options: ['Paris', 'Lyon'], correctIndex: 0 } },
    updateAttributes: vi.fn(),
    deleteNode: vi.fn(),
    ...over,
  }) as any;

  it('indique une bonne réponse', () => {
    render(<QuizBlockView {...props()} />);
    fireEvent.click(screen.getByRole('radio', { name: /Paris/ }));
    expect(screen.getByText('Bonne réponse !')).toBeTruthy();
  });

  it('indique une mauvaise réponse et permet de réessayer', () => {
    render(<QuizBlockView {...props()} />);
    fireEvent.click(screen.getByRole('radio', { name: /Lyon/ }));
    expect(screen.getByText(/Mauvaise réponse/)).toBeTruthy();
    fireEvent.click(screen.getByText('Réessayer'));
    expect(screen.getByText(/Choisissez une réponse/)).toBeTruthy();
  });
});

describe('Zone de capture', () => {
  it('ne retient que les images', () => {
    const txt = new File(['x'], 'a.txt', { type: 'text/plain' });
    const img = new File(['x'], 'a.png', { type: 'image/png' });
    expect(firstImageFile([txt, img])).toBe(img);
    expect(firstImageFile([txt])).toBeNull();
    expect(firstImageFile(null)).toBeNull();
  });
});

describe('barre d outils : police, taille, annuler', () => {
  const fakeEditor = () => {
    const calls: string[] = [];
    const chain: any = new Proxy({}, {
      get: (_t, prop: string) => (...args: unknown[]) => { if (prop !== 'run') calls.push(`${prop}(${args.join(',')})`); return chain; },
    });
    return { calls, editor: { chain: () => chain, isDestroyed: false, can: () => ({ undo: () => true, redo: () => false }) } };
  };

  it('applique police et taille à la sélection', () => {
    const { calls, editor } = fakeEditor();
    applyFormatCommand(editor, 'font:Georgia');
    applyFormatCommand(editor, 'size:18');
    expect(calls).toEqual(['focus()', 'setFontFamily(Georgia)', 'focus()', 'setFontSize(18)']);
  });

  it('sait si le texte peut être annulé', () => {
    const { editor } = fakeEditor();
    expect(editorCan(editor, 'undo')).toBe(true);
    expect(editorCan(editor, 'redo')).toBe(false);
    expect(editorCan(null, 'undo')).toBe(false);
  });
});

describe('Coffre-fort : onglets Favoris / Récents', () => {
  it('Favoris trie par titre, Récents par date d ajout', async () => {
    getVaultItems.mockResolvedValue([
      { id: '1', type: 'notion', title: 'Zèbre', added_at: '2026-01-01', original_id: 'a' },
      { id: '2', type: 'notion', title: 'Abeille', added_at: '2026-03-01', original_id: 'b' },
    ]);
    render(<VaultPanel onDragStart={vi.fn()} />);
    await screen.findByText('Abeille');
    const titles = () => screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(titles()).toEqual(['Abeille', 'Zèbre']);
    fireEvent.click(screen.getByRole('tab', { name: /Récents/ }));
    expect(screen.getByRole('tab', { name: /Récents/ }).getAttribute('aria-selected')).toBe('true');
    expect(titles()).toEqual(['Abeille', 'Zèbre']); // Abeille ajoutée en dernier
  });
});

describe('Marketplace', () => {
  const items = [
    { id: 'm1', type: 'notion', title: 'Fractions', seller: { firstname: 'A', lastname: 'B' }, price: 0, downloads: 3, content: '' },
    { id: 'm2', type: 'notion', title: 'Géométrie', seller: { firstname: 'A', lastname: 'B' }, price: 0, downloads: 0, content: '' },
  ];

  it('filtre en direct pendant la frappe', async () => {
    getItems.mockResolvedValue(items);
    render(<MarketplacePanel onDragStart={vi.fn()} />);
    await screen.findByText('Fractions');
    fireEvent.change(screen.getByPlaceholderText('Rechercher un granule...'), { target: { value: 'géo' } });
    expect(screen.queryByText('Fractions')).toBeNull();
    expect(screen.getByText('Géométrie')).toBeTruthy();
  });

  it('compte un téléchargement au glisser, pas au simple clic', async () => {
    getItems.mockResolvedValue(items);
    recordDownload.mockResolvedValue(undefined);
    const onDragStart = vi.fn();
    render(<MarketplacePanel onDragStart={onDragStart} />);
    const title = await screen.findByText('Fractions');
    fireEvent.click(title);
    expect(recordDownload).not.toHaveBeenCalled();
    const draggable = title.closest('[draggable]')!;
    await act(async () => { fireEvent.dragStart(draggable); });
    expect(onDragStart).toHaveBeenCalled();
    expect(recordDownload).toHaveBeenCalledWith('m1');
    await waitFor(() => expect(screen.getByText('↓ 4')).toBeTruthy());
  });
});

describe('Import et aperçu', () => {
  it('refuse un fichier sans type de granule, sans alert()', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const onImportFile = vi.fn();
    const { container } = render(<ImportPanel granules={[]} onDragStart={vi.fn()} onImportFile={onImportFile} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([JSON.stringify([{ title: 'x' }])], 'a.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(onImportFile).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('affiche l aperçu en texte, sans balises HTML', () => {
    render(<Granule granule={{ id: 'g', type: 'notion', content: 'N', previewContent: '<p>Bonjour <b>tout</b></p>' }} onDragStart={vi.fn()} />);
    fireEvent.click(screen.getByLabelText(/Afficher l.aperçu/));
    expect(screen.getByText('Bonjour tout')).toBeTruthy();
  });
});
