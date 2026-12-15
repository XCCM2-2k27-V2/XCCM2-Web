import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';

/**
 * Accessibilité clavier de l'en-tête (module 12) : menu mobile et menu utilisateur.
 * - Échap ferme le menu ouvert ;
 * - le focus reste dans le menu mobile tant qu'il est ouvert, puis revient au bouton qui l'a ouvert.
 */

const mocks = vi.hoisted(() => ({
  pathname: '/',
  push: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn() },
  subscribeNewsletter: vi.fn(),
  setTheme: vi.fn(),
  theme: 'light' as 'light' | 'system' | 'dark',
  auth: {
    user: null as any,
    isAuthenticated: false,
    isLoading: false,
    isAdmin: false,
    logout: vi.fn(),
  },
}));

vi.mock('framer-motion', () => {
  const strip = ({ initial, animate, exit, transition, whileHover, whileTap, layoutId, layout, ...rest }: any) => rest;
  // Un composant par balise, créé UNE seule fois (sinon React recréerait le composant à chaque rendu).
  const cache: Record<string, any> = {};
  const motion = new Proxy(
    {},
    {
      get: (_t, tag: string) =>
        (cache[tag] ??= React.forwardRef(({ children, ...props }: any, ref: any) =>
          React.createElement(tag, { ...strip(props), ref }, children),
        )),
    },
  );
  return { motion, AnimatePresence: ({ children }: any) => <>{children}</> };
});
vi.mock('next/link', () => ({ default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('next/image', () => ({ default: ({ priority, ...p }: any) => <img src={p.src} alt={p.alt} /> }));
vi.mock('next/navigation', () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: mocks.theme, setTheme: mocks.setTheme, resolvedTheme: 'light' }),
}));
vi.mock('@/services/mailingService', () => ({
  mailingService: { subscribeNewsletter: mocks.subscribeNewsletter },
}));
// Composants voisins hors périmètre de ce lot : remplacés par de simples marqueurs.
vi.mock('@/components/LanguageToggle', () => ({ default: () => <div data-testid="language-toggle" /> }));
vi.mock('@/components/Classroom/NotificationBell', () => ({ default: () => <div data-testid="notification-bell" /> }));

import Header from '@/components/Header';
import Footer from '@/components/Footer';

const s = createTranslator({ locale: 'fr', messages: fr as any, namespace: 'shared.header' }) as any;

async function renderUI(ui: React.ReactElement) {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<NextIntlClientProvider locale="fr" messages={fr}>{ui}</NextIntlClientProvider>);
  });
  return view;
}

const signIn = () =>
  Object.assign(mocks.auth, {
    user: { firstname: 'Ada', lastname: 'Lovelace', email: 'ada@example.com', occupation: '', profile_picture: '' },
    isAuthenticated: true, isLoading: false, isAdmin: false,
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname = '/';
  Object.assign(mocks.auth, { user: null, isAuthenticated: false, isLoading: false, isAdmin: false });
});

describe('Header — menu mobile au clavier', () => {
  it('se ferme avec la touche Échap et rend le focus au bouton du menu', async () => {
    await renderUI(<Header />);
    const opener = screen.getByRole('button', { name: s('openMenu') });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('dialog', { name: s('navMenu') })).toBeInTheDocument();
    await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(opener);
  });

  it('place le focus dans le panneau à l\'ouverture', async () => {
    await renderUI(<Header />);
    fireEvent.click(screen.getByRole('button', { name: s('openMenu') }));
    const dialog = screen.getByRole('dialog', { name: s('navMenu') });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('garde le focus dans le panneau avec Tab et Maj+Tab', async () => {
    signIn();
    await renderUI(<Header />);
    fireEvent.click(screen.getByRole('button', { name: s('openMenu') }));
    const dialog = screen.getByRole('dialog', { name: s('navMenu') });
    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    );
    expect(focusables.length).toBeGreaterThan(2);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});

describe('Header — menu utilisateur au clavier', () => {
  it('se ferme avec Échap et rend le focus au bouton du menu', async () => {
    signIn();
    await renderUI(<Header />);
    const button = screen.getByRole('button', { name: s('userMenu') });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(button);
  });
});

describe('Footer', () => {
  it('ne répète pas le lien vers la bibliothèque', async () => {
    const { container } = await renderUI(<Footer />);
    expect(container.querySelectorAll('a[href="/library"]').length).toBe(1);
  });
});
