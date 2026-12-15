import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import TutorialPanel, { filterShortcuts } from '@/components/Editor/Panels/TutorialPanel';
import { SHORTCUT_CATALOG, SHORTCUT_GROUPS } from '@/hooks/useKeyboardShortcuts';

describe('TutorialPanel : liste des raccourcis', () => {
  it('affiche par défaut tous les raccourcis du catalogue, groupés', () => {
    render(<TutorialPanel />);
    const list = screen.getByTestId('shortcut-list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(SHORTCUT_CATALOG.length);
    for (const group of SHORTCUT_GROUPS) {
      expect(within(list).getByRole('region', { name: group })).toBeTruthy();
    }
  });

  it('affiche les vraies touches (plus d’erreurs recopiées à la main)', () => {
    render(<TutorialPanel />);
    const save = screen.getByText('Enregistrer').closest('li')!;
    expect(save.textContent).toContain('Ctrl');
    expect(save.textContent).toContain('S');
    const strike = screen.getByText('Barré').closest('li')!;
    expect(strike.textContent).toBe('BarréCtrl+Shift+S');
    expect(screen.queryByText('Insérer un lien')).toBeNull();
  });

  it('la recherche filtre par libellé ou par touche', () => {
    render(<TutorialPanel />);
    fireEvent.change(screen.getByLabelText('Chercher un raccourci'), { target: { value: 'historique' } });
    expect(screen.getAllByRole('listitem').map(li => li.textContent)).toEqual(['Historique de la notionAlt+H']);

    fireEvent.change(screen.getByLabelText('Chercher un raccourci'), { target: { value: 'zzz' } });
    expect(screen.getByText('Aucun raccourci trouvé.')).toBeTruthy();
  });

  it('l’onglet « Commandes / » montre les commandes slash', () => {
    render(<TutorialPanel />);
    fireEvent.click(screen.getByRole('tab', { name: /Commandes/ }));
    expect(screen.getByText('/math')).toBeTruthy();
    expect(screen.queryByTestId('shortcut-list')).toBeNull();
  });

  it('filterShortcuts trouve aussi par nom de touche affiché', () => {
    expect(filterShortcuts(SHORTCUT_CATALOG, 'f2').map(s => s.id)).toEqual(['tocRename']);
    expect(filterShortcuts(SHORTCUT_CATALOG, '').length).toBe(SHORTCUT_CATALOG.length);
  });
});
