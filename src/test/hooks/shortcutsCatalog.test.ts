import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, fireEvent } from '@testing-library/react';
import {
  SHORTCUT_CATALOG,
  matchesKeyCombo,
  shortcutsFromCatalog,
  shortcutLabel,
  useKeyboardShortcuts,
} from '@/hooks/useKeyboardShortcuts';
import { useGlobalKeyboardShortcuts } from '@/hooks/useGlobalKeyboardShortcuts';
import { useCommandPalette } from '@/hooks/useCommandPalette';

const key = (init: Partial<KeyboardEventInit>) => new KeyboardEvent('keydown', init);

afterEach(() => { document.body.innerHTML = ''; });

describe('matchesKeyCombo', () => {
  it('exige exactement les modificateurs demandés', () => {
    expect(matchesKeyCombo(key({ key: 's', ctrlKey: true }), 'cmd+s')).toBe(true);
    expect(matchesKeyCombo(key({ key: 'S', ctrlKey: true, shiftKey: true }), 'cmd+s')).toBe(false);
    expect(matchesKeyCombo(key({ key: 'S', ctrlKey: true, shiftKey: true }), 'cmd+shift+s')).toBe(true);
    expect(matchesKeyCombo(key({ key: 'ArrowUp', altKey: true }), 'alt+up')).toBe(true);
    expect(matchesKeyCombo(key({ key: '?', shiftKey: true }), 'shift+?')).toBe(true);
    expect(matchesKeyCombo(key({ key: 'F1' }), 'f1')).toBe(true);
  });

  it('Alt + lettre : se rabat sur la touche physique (Option+M = « µ » sur Mac)', () => {
    expect(matchesKeyCombo(key({ key: 'µ', code: 'KeyM', altKey: true }), 'alt+m')).toBe(true);
    // Sans Alt, pas de repli sur la touche physique
    expect(matchesKeyCombo(key({ key: ',', code: 'KeyM' }), 'm')).toBe(false);
  });
});

describe('useKeyboardShortcuts : saisie et touches déjà traitées', () => {
  const editable = () => {
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    const p = document.createElement('p');
    div.appendChild(p);
    document.body.appendChild(div);
    return p;
  };

  it('cmd+s marche pendant la saisie (le hook le bloquait avant)', () => {
    const save = vi.fn();
    renderHook(() => useKeyboardShortcuts({ 'cmd+s': save }));
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: 's', ctrlKey: true });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('dans l’éditeur de texte, seuls les raccourcis autorisés passent', () => {
    const undo = vi.fn();
    const mindMap = vi.fn();
    renderHook(() => useKeyboardShortcuts({
      'cmd+z': undo,
      'alt+m': { handler: mindMap, allowInInputs: true },
    }));
    const p = editable();
    fireEvent.keyDown(p, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(p, { key: 'm', altKey: true });
    expect(undo).not.toHaveBeenCalled();
    expect(mindMap).toHaveBeenCalledTimes(1);
  });

  it('ignore une touche déjà traitée par un autre composant', () => {
    const undo = vi.fn();
    renderHook(() => useKeyboardShortcuts({ 'cmd+z': undo }));
    const event = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true, bubbles: true });
    event.preventDefault();
    window.dispatchEvent(event);
    expect(undo).not.toHaveBeenCalled();
  });
});

describe('catalogue', () => {
  it('aucun conflit entre raccourcis branchés par l’application', () => {
    const active = SHORTCUT_CATALOG.filter(s => ['Général', 'Navigation', 'Panneaux'].includes(s.group));
    const combos = active.flatMap(s => s.combos);
    expect(new Set(combos).size).toBe(combos.length);
    expect(new Set(SHORTCUT_CATALOG.map(s => s.id)).size).toBe(SHORTCUT_CATALOG.length);
  });

  it('n’empiète pas sur la mise en forme du texte (sauf annuler/rétablir, voulu)', () => {
    const appCombos = SHORTCUT_CATALOG
      .filter(s => ['Général', 'Navigation', 'Panneaux'].includes(s.group) && !['undoStructure', 'redoStructure'].includes(s.id))
      .flatMap(s => s.combos);
    const textCombos = SHORTCUT_CATALOG.filter(s => ['Mise en forme', 'Blocs'].includes(s.group)).flatMap(s => s.combos);
    expect(appCombos.filter(c => textCombos.includes(c))).toEqual([]);
  });

  it('shortcutsFromCatalog relie chaque action à ses combinaisons', () => {
    const redo = vi.fn();
    const map = shortcutsFromCatalog({ redoStructure: redo, inconnu: () => {} });
    expect(Object.keys(map).sort()).toEqual(['cmd+shift+z', 'cmd+y']);
    expect(shortcutLabel('save')).toBe('Ctrl+S');
  });

  it('n’annonce pas Ctrl+Maj+R (rechargement forcé du navigateur)', () => {
    expect(SHORTCUT_CATALOG.flatMap(s => s.combos)).not.toContain('cmd+shift+r');
  });
});

describe('useGlobalKeyboardShortcuts', () => {
  it('Ctrl+K ouvre la palette, même depuis l’éditeur de texte', () => {
    useCommandPalette.setState({ isOpen: false });
    renderHook(() => useGlobalKeyboardShortcuts());
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    document.body.appendChild(div);
    fireEvent.keyDown(div, { key: 'k', ctrlKey: true });
    expect(useCommandPalette.getState().isOpen).toBe(true);
  });

  it('Alt+Z lance la commande « mode zen » si l’éditeur l’a enregistrée', () => {
    const zen = vi.fn();
    useCommandPalette.setState({ commands: [{ id: 'editor.zen', label: 'Zen', category: 'editor', keywords: [], action: zen }] });
    renderHook(() => useGlobalKeyboardShortcuts());
    fireEvent.keyDown(window, { key: 'z', altKey: true });
    expect(zen).toHaveBeenCalledTimes(1);
  });
});
