import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import fr from '@/messages/fr.json';
import { normalizeTheme } from '@/lib/theme';

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { user_id: 'u1', firstname: 'Jean', lastname: 'Dupont', email: 'j@d.com', role: 'user' },
    logout: vi.fn(),
  }),
}));

// Thème actuel de l'interface, modifiable d'un test à l'autre.
const ui = vi.hoisted(() => ({ theme: 'light', setTheme: vi.fn() }));
vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: ui.theme, setTheme: ui.setTheme }),
}));

vi.mock('@/context/LanguageContext', () => ({
  useLanguage: () => ({ language: 'fr', setLanguage: vi.fn() }),
}));

vi.mock('@/lib/apiHelper', () => ({
  getAuthHeaders: vi.fn().mockReturnValue({ Authorization: 'Bearer tok' }),
}));

import SettingsPage from '@/app/settings/page';

// ─── Aides ────────────────────────────────────────────────────────────────────

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function mockApi(profile: Record<string, unknown>) {
  const fetchMock = vi.fn(async (_url: string, opts?: RequestInit) => {
    if (opts?.method === 'PUT') return jsonResponse({ success: true });
    return jsonResponse({ data: { settings: profile } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function openTheme(fetchMock: ReturnType<typeof mockApi>) {
  render(<NextIntlClientProvider locale="fr" messages={fr}><SettingsPage /></NextIntlClientProvider>);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: 'Préférences' }));
  return screen.getByRole('combobox', { name: fr.settingsPage.theme.label }) as HTMLSelectElement;
}

async function savedSettings(fetchMock: ReturnType<typeof mockApi>) {
  fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/ }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, o]) => o?.method === 'PUT')).toBe(true));
  const put = fetchMock.mock.calls.find(([, o]) => o?.method === 'PUT')!;
  return JSON.parse((put[1] as RequestInit).body as string);
}

beforeEach(() => {
  ui.theme = 'light';
  ui.setTheme.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('normalizeTheme', () => {
  it('garde les thèmes connus de next-themes', () => {
    expect(normalizeTheme('light')).toBe('light');
    expect(normalizeTheme('dark')).toBe('dark');
    expect(normalizeTheme('system')).toBe('system');
  });

  it('convertit l’ancienne valeur « auto » en « system »', () => {
    expect(normalizeTheme('auto')).toBe('system');
  });

  it('refuse une valeur absente ou inconnue', () => {
    expect(normalizeTheme(undefined)).toBeNull();
    expect(normalizeTheme('bleu')).toBeNull();
    expect(normalizeTheme(42)).toBeNull();
  });
});

describe('Paramètres : thème « Automatique »', () => {
  it('l’option Automatique a la valeur « system », comprise par next-themes', async () => {
    const select = await openTheme(mockApi({ theme: 'dark' }));
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toEqual(['light', 'dark', 'system']);
    expect(screen.getByRole('option', { name: fr.settingsPage.theme.auto })).toHaveValue('system');
  });

  it('choisir Automatique applique et enregistre « system »', async () => {
    const fetchMock = mockApi({ theme: 'light' });
    const select = await openTheme(fetchMock);
    fireEvent.change(select, { target: { value: 'system' } });
    const body = await savedSettings(fetchMock);
    expect(ui.setTheme).toHaveBeenCalledWith('system');
    expect(body.theme).toBe('system');
  });

  it('un profil enregistré avec « auto » s’affiche et se réenregistre en « system »', async () => {
    const fetchMock = mockApi({ theme: 'auto' });
    const select = await openTheme(fetchMock);
    await waitFor(() => expect(select.value).toBe('system'));
    const body = await savedSettings(fetchMock);
    expect(body.theme).toBe('system');
    expect(ui.setTheme).not.toHaveBeenCalledWith('auto');
  });

  it('un profil sans thème garde le thème actuel au lieu de forcer « clair »', async () => {
    ui.theme = 'dark';
    const fetchMock = mockApi({ language: 'fr' });
    const select = await openTheme(fetchMock);
    expect(select.value).toBe('dark');
    const body = await savedSettings(fetchMock);
    expect(body.theme).toBe('dark');
    expect(ui.setTheme).not.toHaveBeenCalled();
  });
});
