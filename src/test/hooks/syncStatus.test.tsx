import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react';
import { deriveSyncStatus, type SyncStatusInput } from '@/hooks/useCollaborativeEditor';
import { useNetworkStatus } from '@/hooks/useAutoReconnect';
import { SyncStatusIndicator } from '@/app/edit/components/EditorHeader';
import { saveErrorMessage } from '@/app/edit/hooks/useEditorPersistence';

const base: SyncStatusInput = {
  isOnline: true,
  isSaving: false,
  saveError: null,
  hasUnsavedChanges: false,
  collaborationExpected: true,
  connectionStatus: 'connected',
};

describe('deriveSyncStatus', () => {
  it('indique "saved" quand tout est enregistré et connecté', () => {
    expect(deriveSyncStatus(base)).toBe('saved');
  });

  it('donne la priorité au hors ligne sur tout le reste', () => {
    expect(deriveSyncStatus({ ...base, isOnline: false, isSaving: true, saveError: 'x', hasUnsavedChanges: true })).toBe('offline');
  });

  it('signale une erreur avant un enregistrement en cours', () => {
    expect(deriveSyncStatus({ ...base, saveError: 'Erreur réseau', isSaving: true })).toBe('error');
  });

  it('signale un enregistrement en cours', () => {
    expect(deriveSyncStatus({ ...base, isSaving: true, hasUnsavedChanges: true })).toBe('saving');
  });

  it('signale la reconnexion seulement si le granule est collaboratif', () => {
    expect(deriveSyncStatus({ ...base, connectionStatus: 'connecting' })).toBe('reconnecting');
    expect(deriveSyncStatus({ ...base, connectionStatus: 'disconnected' })).toBe('reconnecting');
    expect(deriveSyncStatus({ ...base, collaborationExpected: false, connectionStatus: 'disconnected' })).toBe('saved');
  });

  it('signale des modifications non enregistrées', () => {
    expect(deriveSyncStatus({ ...base, hasUnsavedChanges: true })).toBe('unsaved');
  });
});

describe('SyncStatusIndicator', () => {
  afterEach(() => vi.useRealTimers());

  it('affiche la date du dernier enregistrement', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    const savedAt = Date.now() - 3 * 60000;
    render(<SyncStatusIndicator status="saved" lastSavedAt={savedAt} />);
    expect(screen.getByRole('status')).toHaveTextContent('Enregistré il y a 3 min');
  });

  it('affiche "À jour" tant que rien n a été enregistré dans la session', () => {
    render(<SyncStatusIndicator status="saved" lastSavedAt={null} />);
    expect(screen.getByRole('status')).toHaveTextContent('À jour');
  });

  it('propose de réessayer après un échec', () => {
    const onRetry = vi.fn();
    render(<SyncStatusIndicator status="error" lastSavedAt={null} saveError="Serveur indisponible" onRetrySave={onRetry} />);
    expect(screen.getByRole('status')).toHaveAttribute('title', 'Serveur indisponible');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('propose de se reconnecter pendant une coupure de collaboration', () => {
    const onReconnect = vi.fn();
    render(<SyncStatusIndicator status="reconnecting" lastSavedAt={null} onReconnect={onReconnect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reconnecter' }));
    expect(onReconnect).toHaveBeenCalledOnce();
  });

  it('n affiche pas de bouton dans les autres états', () => {
    render(<SyncStatusIndicator status="offline" lastSavedAt={null} />);
    expect(screen.getByRole('status')).toHaveTextContent('Hors ligne');
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('saveErrorMessage', () => {
  it('remplace les erreurs réseau techniques par un message clair', () => {
    expect(saveErrorMessage(new TypeError('Failed to fetch'))).toMatch(/^Impossible de joindre le serveur/);
    expect(saveErrorMessage(new Error('NetworkError when attempting to fetch resource.'))).toMatch(/^Impossible de joindre le serveur/);
  });

  it('garde le message du serveur pour les autres erreurs', () => {
    expect(saveErrorMessage(new Error('Accès refusé'))).toBe('Accès refusé');
  });

  it('donne un message par défaut si l erreur est vide', () => {
    expect(saveErrorMessage(undefined)).toMatch(/enregistrement/i);
  });
});

describe('useNetworkStatus', () => {
  it('suit les événements online / offline', () => {
    const { result } = renderHook(() => useNetworkStatus());
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(result.current.isOnline).toBe(false);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(result.current.isOnline).toBe(true);
  });

  it('retire au démontage chaque écouteur avec le type sous lequel il a été ajouté', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useNetworkStatus());
    unmount();
    for (const type of ['online', 'offline']) {
      const added = add.mock.calls.find(([t]) => t === type)?.[1];
      const removed = remove.mock.calls.find(([t]) => t === type)?.[1];
      expect(added).toBeDefined();
      expect(removed).toBe(added);
    }
    add.mockRestore();
    remove.mockRestore();
  });
});
