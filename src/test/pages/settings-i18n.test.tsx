import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/** Page Paramètres : textes traduits dans les deux langues et noms accessibles (module 12). */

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

type Locale = 'fr' | 'en';
const MESSAGES = { fr, en } as const;
const tr = (locale: Locale) => createTranslator({ locale, messages: MESSAGES[locale] as any, namespace: 'settingsPage' }) as any;

beforeEach(() => {
  ui.language = 'fr';
  vi.stubGlobal('fetch', vi.fn(async (_u: string, opts?: RequestInit) =>
    new Response(JSON.stringify(opts?.method ? { success: true } : { data: { settings: { language: 'fr' } } }), { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());

async function renderPage(locale: Locale) {
  render(<NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}><SettingsPage /></NextIntlClientProvider>);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
}

describe('espace de noms settingsPage', () => {
  it('a les mêmes clés en français et en anglais', () => {
    const keys = (o: any, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys((en as any).settingsPage).sort()).toEqual(keys((fr as any).settingsPage).sort());
  });
});

describe.each(['fr', 'en'] as Locale[])('Page Paramètres (%s)', (locale) => {
  const t = tr(locale);

  it('affiche le titre et les rubriques dans la langue, avec la rubrique active signalée', async () => {
    await renderPage(locale);
    expect(screen.getByRole('heading', { level: 1, name: t('title') })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: t('navLabel') });
    for (const k of ['notifications', 'privacy', 'security', 'preferences', 'danger']) {
      expect(within(nav).getByRole('button', { name: t(`sections.${k}`) })).toBeInTheDocument();
    }
    expect(within(nav).getByRole('button', { name: t('sections.notifications') })).toHaveAttribute('aria-current', 'true');
  });

  it('donne un nom à chaque interrupteur', async () => {
    await renderPage(locale);
    for (const k of ['emailNotifications', 'courseUpdates', 'weeklyDigest', 'marketingEmails']) {
      expect(screen.getByRole('checkbox', { name: t(`toggles.${k}.title`) })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('button', { name: t('sections.privacy') }));
    for (const k of ['profilePublic', 'showEmail', 'showActivity']) {
      expect(screen.getByRole('checkbox', { name: t(`toggles.${k}.title`) })).toBeInTheDocument();
    }
  });

  it('sécurité : champs de mot de passe étiquetés, bouton afficher / masquer nommé', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('sections.security') }));
    const current = screen.getByLabelText(t('password.current'));
    expect(screen.getByLabelText(t('password.new'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('password.confirm'))).toBeInTheDocument();
    const toggles = screen.getAllByRole('button', { name: t('password.show') });
    expect(toggles).toHaveLength(3);
    fireEvent.click(toggles[0]);
    expect(current).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: t('password.hide') })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('checkbox', { name: t('toggles.twoFactorAuth.title') })).toBeInTheDocument();
  });

  it('affiche les erreurs de mot de passe dans la langue, annoncées aux lecteurs d’écran', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('sections.security') }));
    fireEvent.change(screen.getByLabelText(t('password.current')), { target: { value: 'ancien-mdp' } });
    fireEvent.change(screen.getByLabelText(t('password.new')), { target: { value: 'nouveau-1' } });
    fireEvent.change(screen.getByLabelText(t('password.confirm')), { target: { value: 'nouveau-2' } });
    fireEvent.click(screen.getByRole('button', { name: t('password.title') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('messages.passwordMismatch'));
  });

  it('préférences : langue et thème nommés, thèmes traduits', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('sections.preferences') }));
    expect(screen.getByRole('combobox', { name: t('language') })).toBeInTheDocument();
    const theme = screen.getByRole('combobox', { name: t('theme.label') });
    expect(within(theme).getByRole('option', { name: t('theme.dark') })).toBeInTheDocument();
  });

  it('suppression du compte : fenêtre de dialogue nommée et traduite', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('sections.danger') }));
    fireEvent.click(screen.getByRole('button', { name: t('delete.title') }));
    const dialog = screen.getByRole('dialog', { name: t('delete.confirmTitle') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('button', { name: t('delete.cancel') })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: t('delete.confirm') })).toBeInTheDocument();
    expect(within(dialog).getByText((_, el) => el?.tagName === 'STRONG')).toBeInTheDocument();
  });

  if (locale === 'en') {
    it('ne laisse aucun texte français en anglais', async () => {
      const { container } = render(<NextIntlClientProvider locale="en" messages={en}><SettingsPage /></NextIntlClientProvider>);
      await waitFor(() => expect(fetch).toHaveBeenCalled());
      for (const k of ['notifications', 'privacy', 'security', 'preferences', 'danger']) {
        fireEvent.click(within(container).getByRole('button', { name: t(`sections.${k}`) }));
        const aria = Array.from(container.querySelectorAll('[aria-label]')).map((e) => e.getAttribute('aria-label')).join(' ');
        expect(`${container.textContent} ${aria}`.replace('Français', '')).not.toMatch(/[éèêàùç]/);
      }
    });
  }
});
