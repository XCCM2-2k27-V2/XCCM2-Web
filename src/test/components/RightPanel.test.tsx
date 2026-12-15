import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// Les panneaux eux-mêmes ne sont pas testés ici : on les remplace par des bouchons
vi.mock('@/components/Editor/Panels/ImportPanel', () => ({ default: () => <div>panneau-import</div> }));
vi.mock('@/components/Editor/Panels/MarketplacePanel', () => ({ default: () => <div>panneau-marketplace</div> }));
vi.mock('@/components/Editor/Panels/VaultPanel', () => ({ default: () => <div>panneau-vault</div> }));
vi.mock('@/components/Editor/Panels/CommentsPanel', () => ({ default: () => <div>panneau-comments</div> }));
vi.mock('@/components/Editor/Panels/InfoPanel', () => ({ default: () => <div>panneau-info</div> }));
vi.mock('@/components/Editor/Panels/SettingsPanel', () => ({ default: () => <div>panneau-settings</div> }));
vi.mock('@/components/Editor/Panels/TutorialPanel', () => ({ default: () => <div>panneau-tutorial</div> }));
vi.mock('@/components/Editor/Panels/UnifiedAIPanel', () => ({ default: () => <div>panneau-ai</div> }));
vi.mock('@/components/Editor/Panels/ExercisePanel', () => ({ default: () => <div>panneau-exercises</div> }));
vi.mock('@/components/Onboarding/DiscoveryTooltip', () => ({ DiscoveryTooltip: ({ children }: any) => <>{children}</> }));
vi.mock('@/components/UI/RichTooltip', () => ({ default: ({ children }: any) => <>{children}</> }));

import RightPanel, { PANEL_GROUPS, findPanel } from '@/components/Editor/RightPanel';

describe('RightPanel : groupes thématiques', () => {
  it('range les 10 panneaux (dont Versions, module 8), chacun une seule fois', () => {
    const ids = PANEL_GROUPS.flatMap(g => g.panels.map(p => p.id));
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
    expect(findPanel('versions')?.group.title).toBe('Projet & équipe');
    expect(findPanel('exercises')?.group.title).toBe('Pédagogie');
    expect(findPanel('inconnu')).toBeNull();
  });

  it('affiche les groupes dans la barre et garde les id de la visite guidée', () => {
    const { container } = render(<RightPanel activePanel={null} onToggle={vi.fn()} />);
    expect(container.querySelectorAll('[data-panel-group]')).toHaveLength(4);
    expect(container.querySelector('#right-panel-tabs')).not.toBeNull();
    expect(container.querySelector('#ai-panel-tab')).not.toBeNull();
    expect(container.querySelector('#exercise-panel-tab')).not.toBeNull();
    const teaching = screen.getByRole('group', { name: 'Pédagogie' });
    expect(within(teaching).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['XCCM AI', 'Exercices']);
  });

  it('un clic sur une icône ouvre le panneau', () => {
    const onToggle = vi.fn();
    render(<RightPanel activePanel={null} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: 'Coffre-fort' }));
    expect(onToggle).toHaveBeenCalledWith('vault');
  });

  it('le panneau ouvert affiche son groupe et les onglets voisins', () => {
    const onToggle = vi.fn();
    render(<RightPanel activePanel="info" onToggle={onToggle} comments={[{ id: 1 }, { id: 2 }]} />);
    expect(screen.getByText('panneau-info')).toBeTruthy();
    expect(screen.getByText('Projet & équipe')).toBeTruthy();

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map(t => t.textContent)).toEqual(['Commentaires2', 'Versions', 'Informations', 'Paramètres']);
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');

    fireEvent.click(tabs[3]);
    expect(onToggle).toHaveBeenCalledWith('settings');
    // Cliquer l'onglet déjà actif ne ferme pas le panneau
    fireEvent.click(tabs[2]);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('pas d’onglets voisins pour un groupe d’un seul panneau', () => {
    render(<RightPanel activePanel="tutorial" onToggle={vi.fn()} />);
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByText('panneau-tutorial')).toBeTruthy();
  });
});
