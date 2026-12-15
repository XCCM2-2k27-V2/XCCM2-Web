import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react';

// Le panneau d'édition de la carte : une zone de texte suffit pour simuler la frappe
vi.mock('@/components/Editor/TiptapEditor', () => ({
  default: (p: { onChange?: (v: string) => void }) => (
    <textarea aria-label="drawer-editor" onChange={(e) => p.onChange?.(e.target.value)} />
  ),
}));
vi.mock('@/components/Editor/EditorToolBar', () => ({ default: () => <div>toolbar</div> }));
vi.mock('@/services/exerciseService', () => ({ exerciseService: { getExercises: vi.fn().mockResolvedValue([]) } }));
vi.mock('next-intl', () => ({ useTranslations: () => (k: string) => k }));

import {
  applyEditorPosition,
  captureEditorPosition,
  granuleKeyOf,
  useRestoreEditorPosition,
  type EditorPosition,
} from '@/app/edit/hooks/useEditorState';
import { MindMapWorkspace, centerOnNode, granuleAncestorIds } from '@/components/Editor/MindMapWorkspace';

const notionCtx = (id: string) => ({ type: 'notion', projectName: 'p', partTitle: 'A', notion: { notion_id: id } }) as any;

/** Faux éditeur TipTap : assez pour lire et poser la sélection. */
function fakeEditor(text: string, selection = { from: 1, to: 1 }) {
  const listeners: Record<string, Array<() => void>> = {};
  const editor: any = {
    isDestroyed: false,
    state: { selection: { ...selection }, doc: { content: { size: text.length + 2 }, textContent: text } },
    commands: {
      setTextSelection: vi.fn((r: { from: number; to: number }) => { editor.state.selection = { ...r }; return true; }),
    },
    on: (ev: string, fn: () => void) => { (listeners[ev] ||= []).push(fn); },
    off: (ev: string, fn: () => void) => { listeners[ev] = (listeners[ev] || []).filter(f => f !== fn); },
    emit: (ev: string) => (listeners[ev] || []).forEach(f => f()),
    setText: (t: string) => { editor.state.doc = { content: { size: t.length + 2 }, textContent: t }; },
  };
  return editor;
}

describe('éditeur : position conservée', () => {
  beforeEach(() => { vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 0; }); });
  afterEach(() => vi.unstubAllGlobals());

  it('granuleKeyOf identifie le granule ouvert', () => {
    expect(granuleKeyOf(notionCtx('n1'))).toBe('notion:n1');
    expect(granuleKeyOf({ type: 'chapter', chapterId: 'c1' } as any)).toBe('chapter:c1');
    expect(granuleKeyOf(null)).toBeNull();
  });

  it('capture puis remet sélection et défilement', () => {
    const scroll = { scrollTop: 420 } as HTMLElement;
    const pos = captureEditorPosition(fakeEditor('Bonjour tout le monde', { from: 5, to: 9 }), scroll, notionCtx('n1'));
    expect(pos).toEqual({ granuleKey: 'notion:n1', from: 5, to: 9, scrollTop: 420 });

    const editor = fakeEditor('Bonjour tout le monde');
    const target = { scrollTop: 0 } as HTMLElement;
    expect(applyEditorPosition(editor, pos!, target)).toBe(true);
    expect(editor.commands.setTextSelection).toHaveBeenCalledWith({ from: 5, to: 9 });
    expect(target.scrollTop).toBe(420);
  });

  it('attend que le contenu soit chargé', () => {
    const pos: EditorPosition = { granuleKey: 'notion:n1', from: 5, to: 9, scrollTop: 0 };
    expect(applyEditorPosition(fakeEditor(''), pos, null)).toBe(false);
    expect(applyEditorPosition({ ...fakeEditor('x'), isDestroyed: true }, pos, null)).toBe(false);
  });

  it('useRestoreEditorPosition attend la synchronisation puis restaure', () => {
    const editor = fakeEditor('');
    const positionRef = { current: { granuleKey: 'notion:n1', from: 3, to: 6, scrollTop: 100 } as EditorPosition | null };
    const scrollRef = { current: { scrollTop: 0 } as HTMLElement };
    renderHook(() => useRestoreEditorPosition({ editor, isMindMapOpen: false, currentContext: notionCtx('n1'), scrollRef, positionRef }));

    expect(editor.commands.setTextSelection).not.toHaveBeenCalled();
    act(() => { editor.setText('Contenu synchronisé'); editor.emit('update'); });
    expect(editor.commands.setTextSelection).toHaveBeenCalledWith({ from: 3, to: 6 });
    expect(scrollRef.current.scrollTop).toBe(100);
    expect(positionRef.current).toBeNull();
  });

  it('ne restaure rien si un autre granule a été ouvert depuis la carte', () => {
    const editor = fakeEditor('Texte');
    const positionRef = { current: { granuleKey: 'notion:n1', from: 2, to: 2, scrollTop: 0 } as EditorPosition | null };
    renderHook(() => useRestoreEditorPosition({ editor, isMindMapOpen: false, currentContext: notionCtx('n2'), scrollRef: { current: null }, positionRef }));
    expect(editor.commands.setTextSelection).not.toHaveBeenCalled();
    expect(positionRef.current).toBeNull();
  });
});

const parts: any[] = [
  {
    part_id: 'p1', part_title: 'Les bases', part_number: 1,
    chapters: [{
      chapter_id: 'c1', chapter_title: 'Variables', chapter_number: 1,
      paragraphs: [{ para_id: 'pa1', para_name: 'Introduction', para_number: 1, notions: [{ notion_id: 'n1', notion_name: 'Définition', notion_content: '', notion_number: 1 }] }],
    }],
  },
];

const mapProps = () => ({
  projectName: 'demo', projectId: 'proj', parts,
  onClose: vi.fn(), onSaveContent: vi.fn(), onUpdateContext: vi.fn(),
  onCreatePart: vi.fn(), onCreateChapter: vi.fn(), onCreateParagraph: vi.fn(), onCreateNotion: vi.fn(),
  onRename: vi.fn(), onDelete: vi.fn(), onMove: vi.fn(),
});

describe('carte mentale : sélection et vue conservées', () => {
  it('helpers : ancêtres et centrage', () => {
    expect(granuleAncestorIds(parts, 'n1')).toEqual(['p1', 'c1', 'pa1']);
    expect(granuleAncestorIds(parts, 'p1')).toEqual([]);
    expect(centerOnNode({ x: 100, y: 50, width: 160, height: 50 }, { width: 1000, height: 600 }, 1))
      .toEqual({ scale: 1, x: 500 - 180, y: 300 - 75 });
  });

  it('met en évidence le granule ouvert, même s’il était dans une branche repliée', () => {
    const { container } = render(
      <MindMapWorkspace {...mapProps()} selectedGranuleId="n1"
        initialView={{ transform: { x: 0, y: 0, scale: 1 }, collapsed: ['c1'], selectedId: 'p1' }} />
    );
    const selected = container.querySelector('[data-selected]');
    expect(selected?.getAttribute('data-node-id')).toBe('n1');
  });

  it('un clic sur un nœud ouvre ce granule (partagé avec l’éditeur)', () => {
    const props = mapProps();
    render(<MindMapWorkspace {...props} selectedGranuleId="n1" />);
    fireEvent.click(screen.getByTitle('Variables'));
    expect(props.onUpdateContext).toHaveBeenCalledWith('chapter', 'c1');
    fireEvent.click(screen.getByTitle('demo')); // nœud projet : rien
    expect(props.onUpdateContext).toHaveBeenCalledTimes(1);
  });

  it('rend sa vue à la fermeture et la reprend telle quelle sur le même granule', () => {
    const onViewChange = vi.fn();
    const view = { transform: { x: 12, y: 34, scale: 1.5 }, collapsed: ['p1'], selectedId: 'p1' };
    const { unmount, container } = render(
      <MindMapWorkspace {...mapProps()} selectedGranuleId="p1" initialView={view} onViewChange={onViewChange} />
    );
    // Chapitre replié : invisible
    expect(container.querySelector('[data-node-id="c1"]')).toBeNull();
    unmount();
    expect(onViewChange).toHaveBeenCalledWith({ transform: { x: 12, y: 34, scale: 1.5 }, collapsed: ['p1'], selectedId: 'p1' });
  });
});

describe('carte mentale : le texte du panneau d\u2019édition n\u2019est jamais perdu', () => {
  const openDrawer = (props: ReturnType<typeof mapProps> & { readOnly?: boolean }, ref: React.RefObject<any>) => {
    render(<MindMapWorkspace ref={ref} {...props} selectedGranuleId="n1" />);
    fireEvent.doubleClick(screen.getByTitle('Définition'));
  };

  it('flushDraft (Ctrl+S, Alt+M, Échap, « Fermer Vue ») enregistre le texte tapé, une seule fois', async () => {
    const props = { ...mapProps(), onSaveContent: vi.fn().mockResolvedValue(true) };
    const ref = React.createRef<any>();
    openDrawer(props, ref);
    await act(async () => { await Promise.resolve(); });
    fireEvent.change(await screen.findByLabelText('drawer-editor'), { target: { value: '<p>nouveau</p>' } });

    let ok: boolean | undefined;
    await act(async () => { ok = await ref.current.flushDraft(); });
    expect(ok).toBe(true);
    expect(props.onSaveContent).toHaveBeenCalledWith('n1', '<p>nouveau</p>');
    await act(async () => { await ref.current.flushDraft(); });
    expect(props.onSaveContent).toHaveBeenCalledTimes(1);
  });

  it('en cas d\u2019échec, renvoie false et garde le brouillon pour réessayer', async () => {
    const props = { ...mapProps(), onSaveContent: vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true) };
    const ref = React.createRef<any>();
    openDrawer(props, ref);
    fireEvent.change(await screen.findByLabelText('drawer-editor'), { target: { value: '<p>x</p>' } });

    let ok: boolean | undefined;
    await act(async () => { ok = await ref.current.flushDraft(); });
    expect(ok).toBe(false);
    await act(async () => { ok = await ref.current.flushDraft(); });
    expect(ok).toBe(true);
    expect(props.onSaveContent).toHaveBeenCalledTimes(2);
  });

  it('sans modification, rien n\u2019est envoyé', async () => {
    const props = mapProps();
    const ref = React.createRef<any>();
    render(<MindMapWorkspace ref={ref} {...props} selectedGranuleId="n1" />);
    let ok: boolean | undefined;
    await act(async () => { ok = await ref.current.flushDraft(); });
    expect(ok).toBe(true);
    expect(props.onSaveContent).not.toHaveBeenCalled();
  });

  it('un lecteur seul ne peut pas ouvrir le panneau d\u2019édition', async () => {
    const ref = React.createRef<any>();
    openDrawer({ ...mapProps(), readOnly: true }, ref);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByLabelText('drawer-editor')).toBeNull();
  });
});
