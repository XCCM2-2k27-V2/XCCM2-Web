import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import fr from '@/messages/fr.json';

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

vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
}));

// Langue actuelle de l'interface, modifiable d'un test à l'autre.
const ui = vi.hoisted(() => ({ language: 'fr', setLanguage: vi.fn() }));
vi.mock('@/context/LanguageContext', () => ({
  useLanguage: () => ({ language: ui.language, setLanguage: ui.setLanguage }),
}));

vi.mock('@/lib/apiHelper', () => ({
  getAuthHeaders: vi.fn().mockReturnValue({ Authorization: 'Bearer tok' }),
}));

import SettingsPage from '@/app/settings/page';

// ─── Aides ────────────────────────────────────────────────────────────────────

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Simule l'API : GET renvoie `profile`, PUT enregistre et renvoie 200. */
function mockApi(profile: Record<string, unknown>) {
  const fetchMock = vi.fn(async (_url: string, opts?: RequestInit) => {
    if (opts?.method === 'PUT') return jsonResponse({ success: true });
    return jsonResponse({ data: { settings: profile } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Affiche la page, ouvre la section « Préférences » et attend la fin du chargement. */
async function openPreferences(fetchMock: ReturnType<typeof mockApi>) {
  render(<NextIntlClientProvider locale="fr" messages={fr}><SettingsPage /></NextIntlClientProvider>);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: 'Préférences' }));
  return screen.getByRole('combobox', { name: 'Langue' }) as HTMLSelectElement;
}

/** Corps du PUT envoyé par la page à l'enregistrement. */
async function savedSettings(fetchMock: ReturnType<typeof mockApi>) {
  fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/ }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([, o]) => o?.method === 'PUT')).toBe(true));
  const put = fetchMock.mock.calls.find(([, o]) => o?.method === 'PUT')!;
  return JSON.parse((put[1] as RequestInit).body as string);
}

beforeEach(() => {
  ui.language = 'fr';
  ui.setLanguage.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Page Paramètres — sélecteur de langue', () => {
  it('ne propose que les langues prises en charge par l\'API (pas d\'espagnol)', async () => {
    const select = await openPreferences(mockApi({}));
    const options = Array.from(select.options).map((o) => [o.value, o.textContent]);
    expect(options).toEqual([['fr', 'Français'], ['en', 'English']]);
  });

  it('affiche la langue enregistrée dans le profil', async () => {
    const select = await openPreferences(mockApi({ language: 'en' }));
    await waitFor(() => expect(select.value).toBe('en'));
  });
});

describe('Page Paramètres — profil avec une langue non prise en charge', () => {
  it('remplace « es » par la langue actuelle de l\'interface', async () => {
    ui.language = 'en';
    const select = await openPreferences(mockApi({ language: 'es', theme: 'dark' }));
    await waitFor(() => expect(select.value).toBe('en'));
  });

  it('n\'envoie jamais « es » à l\'enregistrement (l\'API le refuserait avec 400)', async () => {
    ui.language = 'en';
    const fetchMock = mockApi({ language: 'es', theme: 'dark' });
    const select = await openPreferences(fetchMock);
    await waitFor(() => expect(select.value).toBe('en'));

    const body = await savedSettings(fetchMock);
    expect(body.language).toBe('en');
    expect(body.theme).toBe('dark'); // les autres préférences sont conservées
  });

  it('utilise la langue de l\'interface quand le profil n\'en a pas', async () => {
    ui.language = 'en';
    const select = await openPreferences(mockApi({ theme: 'dark' }));
    await waitFor(() => expect(select.value).toBe('en'));
  });

  it('ne change pas la langue de l\'interface en enregistrant un autre réglage', async () => {
    ui.language = 'en';
    const fetchMock = mockApi({}); // profil sans langue
    const select = await openPreferences(fetchMock);
    await waitFor(() => expect(select.value).toBe('en'));

    await savedSettings(fetchMock);
    // Avant : la valeur par défaut « fr » du formulaire repassait l'interface en français.
    expect(ui.setLanguage).not.toHaveBeenCalled();
  });
});
