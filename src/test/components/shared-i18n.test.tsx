import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot G de la traduction : composants communs à toutes les pages
 * (en-tête, pied de page, bascule de thème, écrans d'erreur).
 * Les composants sont affichés avec les VRAIS fichiers messages/fr.json et en.json ;
 * seuls l'authentification, le routeur, les animations, le thème et les toasts sont remplacés.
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
import { ThemeToggle } from '@/components/ThemeToggle';
import { ErrorBoundary as UIErrorBoundary } from '@/components/UI/ErrorBoundary';
import { ErrorBoundary as SimpleErrorBoundary } from '@/components/ErrorBoundary';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Valeurs de `shared.*` qui existent en français et qui diffèrent de l'anglais : elles ne doivent jamais fuiter en mode anglais. */
const leaves = (o: any): string[] => Object.values(o).flatMap((v) => (typeof v === 'object' ? leaves(v) : [String(v)]));
const FRENCH_ONLY = leaves((fr as any).shared).filter((v) => !leaves((en as any).shared).includes(v));

/** Texte visible + attributs accessibles (aria-label, title, alt, placeholder) d'une zone de la page. */
const allText = (root: HTMLElement) => {
  const attrs = Array.from(root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')).flatMap((el) =>
    ['aria-label', 'title', 'placeholder', 'alt'].map((a) => el.getAttribute(a) ?? ''),
  );
  return [root.textContent ?? '', ...attrs].join(' | ');
};
const expectNoFrench = (root: HTMLElement) => {
  const text = allText(root);
  for (const word of FRENCH_ONLY) expect(text, `« ${word} » ne doit pas apparaître en anglais`).not.toContain(word);
};
const wrap = (locale: Locale, ui: React.ReactElement) => (
  <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
    {ui}
  </NextIntlClientProvider>
);
async function renderUI(locale: Locale, ui: React.ReactElement) {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(wrap(locale, ui));
  });
  return view;
}

const USER = {
  firstname: 'Ada',
  lastname: 'Lovelace',
  email: 'ada@example.com',
  occupation: '',
  profile_picture: '/uploads/ada.png',
};
const signIn = (extra: Record<string, unknown> = {}) =>
  Object.assign(mocks.auth, { user: { ...USER }, isAuthenticated: true, isLoading: false, isAdmin: false, ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname = '/';
  mocks.theme = 'light';
  Object.assign(mocks.auth, { user: null, isAuthenticated: false, isLoading: false, isAdmin: false });
});
afterEach(() => {
  vi.restoreAllMocks();
});

// ─── Contrôle de la parité des clés utilisées ───────────────────────────────────────────────

describe('espace de noms shared', () => {
  it('existe en français et en anglais avec les mêmes clés', () => {
    const keys = (o: any, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys((en as any).shared).sort()).toEqual(keys((fr as any).shared).sort());
    expect(keys((fr as any).shared).length).toBeGreaterThan(25);
  });

  it('l\'anglais ne reprend pas les textes français', () => {
    // Garde-fou : si quelqu'un colle la version française dans en.json, ce test le signale.
    expect(FRENCH_ONLY.length).toBeGreaterThan(20);
  });
});

// ─── En-tête ─────────────────────────────────────────────────────────────────────────────────

describe.each(LOCALES)('Header (%s)', (locale) => {
  const s = tr(locale, 'shared.header');
  const h = tr(locale, 'header');

  it('nomme la navigation principale', async () => {
    await renderUI(locale, <Header />);
    expect(screen.getByRole('navigation', { name: s('mainNav') })).toBeInTheDocument();
  });

  it('visiteur : pas de lien « Mes classes », boutons du menu mobile nommés', async () => {
    const { container } = await renderUI(locale, <Header />);
    expect(screen.queryByText(s('myClasses'))).not.toBeInTheDocument();
    const burger = screen.getByRole('button', { name: s('openMenu') });
    expect(burger).toHaveAttribute('aria-expanded', 'false');
    if (locale === 'en') expectNoFrench(container);
  });

  it('connecté : lien « Mes classes » traduit et bouton du menu utilisateur nommé', async () => {
    signIn();
    const { container } = await renderUI(locale, <Header />);
    expect(screen.getAllByText(s('myClasses')).length).toBeGreaterThan(0);
    const userMenu = screen.getByRole('button', { name: s('userMenu') });
    expect(userMenu).toHaveAttribute('aria-expanded', 'false');
    expect(userMenu).toHaveAttribute('aria-haspopup', 'menu');
    fireEvent.click(userMenu);
    expect(userMenu).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: tr(locale, 'auth')('settings') })).toBeInTheDocument();
    // Le texte alternatif de la photo de profil est traduit.
    expect(screen.getByAltText(s('profilePicture'))).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('menu mobile : boîte de dialogue nommée, titre et bouton de fermeture traduits', async () => {
    signIn();
    const { container } = await renderUI(locale, <Header />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: s('openMenu') }));
    const dialog = screen.getByRole('dialog', { name: s('navMenu') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(h('menu'))).toBeInTheDocument();
    // La photo de profil du panneau mobile est elle aussi traduite.
    expect(within(dialog).getByAltText(s('profilePicture'))).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
    fireEvent.click(within(dialog).getByRole('button', { name: s('closeMenu') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reste masqué sur les pages qui ont leur propre en-tête', async () => {
    mocks.pathname = '/admin';
    const { container } = await renderUI(locale, <Header />);
    expect(container.querySelector('header')).toBeNull();
  });
});

// ─── Pied de page ────────────────────────────────────────────────────────────────────────────

describe.each(LOCALES)('Footer (%s)', (locale) => {
  const s = tr(locale, 'shared.footer');
  const f = tr(locale, 'footer');

  it('affiche les liens « À propos », le support et les publics visés traduits', async () => {
    const { container } = await renderUI(locale, <Footer />);
    expect(screen.getByRole('link', { name: s('aboutProject') })).toHaveAttribute('href', '/about#presentation');
    expect(screen.getByRole('link', { name: s('aboutVision') })).toHaveAttribute('href', '/about#vision');
    expect(screen.getByRole('link', { name: s('aboutTeam') })).toHaveAttribute('href', '/about#equipe');
    expect(screen.getByRole('link', { name: s('guideAuthors') })).toHaveAttribute('href', '/help#guide');
    expect(screen.getByRole('link', { name: s('technicalSupport') })).toHaveAttribute('href', '/help#support');
    for (const key of ['audienceTeachers', 'audienceInstitutions', 'audienceStudents', 'audienceCreators']) {
      expect(screen.getByText(s(key))).toBeInTheDocument();
    }
    // Les textes déjà traduits avant ce lot sont toujours là.
    expect(screen.getByText(f('newsletter.subscribe'))).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('visiteur non connecté : refuse l\'abonnement à la newsletter avec le message traduit', async () => {
    await renderUI(locale, <Footer />);
    fireEvent.change(screen.getByPlaceholderText(f('newsletter.emailPlaceholder')), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: f('newsletter.subscribe') }));
    expect(mocks.toast.error).toHaveBeenCalledTimes(1);
    expect(mocks.toast.error.mock.calls[0][0]).toBe(s('newsletterLoginRequired'));
    expect(mocks.subscribeNewsletter).not.toHaveBeenCalled();
  });

  it('utilisateur connecté : l\'abonnement est envoyé sans message d\'erreur', async () => {
    signIn();
    mocks.subscribeNewsletter.mockResolvedValue(undefined);
    await renderUI(locale, <Footer />);
    fireEvent.change(screen.getByPlaceholderText(f('newsletter.emailPlaceholder')), {
      target: { value: 'ada@example.com' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: f('newsletter.subscribe') }));
    });
    expect(mocks.subscribeNewsletter).toHaveBeenCalledWith('ada@example.com');
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith(tr(locale, 'contact')('success'));
  });

  it('reste masqué dans l\'administration', async () => {
    mocks.pathname = '/admin/users';
    const { container } = await renderUI(locale, <Footer />);
    expect(container.querySelector('footer')).toBeNull();
  });
});

// ─── Bascule de thème ────────────────────────────────────────────────────────────────────────

describe.each(LOCALES)('ThemeToggle (%s)', (locale) => {
  const s = tr(locale, 'shared.theme');

  it('forme un groupe nommé de trois boutons traduits (info-bulle et nom accessible)', async () => {
    const { container } = await renderUI(locale, <ThemeToggle />);
    const group = screen.getByRole('group', { name: s('group') });
    const buttons = within(group).getAllByRole('button');
    expect(buttons).toHaveLength(3);
    for (const key of ['light', 'system', 'dark']) {
      const button = within(group).getByRole('button', { name: s(key) });
      expect(button).toHaveAttribute('title', s(key));
    }
    // Les icônes sont décoratives : elles ne doivent pas être annoncées.
    container.querySelectorAll('svg').forEach((svg) => expect(svg).toHaveAttribute('aria-hidden', 'true'));
    if (locale === 'en') expectNoFrench(container);
  });

  it('annonce le thème actif avec aria-pressed', async () => {
    mocks.theme = 'dark';
    await renderUI(locale, <ThemeToggle />);
    expect(screen.getByRole('button', { name: s('dark') })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: s('light') })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: s('system') })).toHaveAttribute('aria-pressed', 'false');
  });

  it('change le thème au clic', async () => {
    await renderUI(locale, <ThemeToggle />);
    fireEvent.click(screen.getByRole('button', { name: s('dark') }));
    fireEvent.click(screen.getByRole('button', { name: s('system') }));
    fireEvent.click(screen.getByRole('button', { name: s('light') }));
    expect(mocks.setTheme.mock.calls.map((c) => c[0])).toEqual(['dark', 'system', 'light']);
  });
});

// ─── Écrans d'erreur ─────────────────────────────────────────────────────────────────────────

/** Composant qui plante tant que `crash.on` est vrai. */
const crash = { on: true };
const Bomb = () => {
  if (crash.on) throw new Error('Boom technique');
  return <div>Contenu rétabli</div>;
};

describe.each(LOCALES)('Écrans d\'erreur (%s)', (locale) => {
  const e = tr(locale, 'shared.errorBoundary');
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    crash.on = true;
    // React journalise les erreurs interceptées : on les masque pour garder une sortie lisible.
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('écran complet : texte, alerte et actions traduits', async () => {
    const { container } = await renderUI(locale, (
      <UIErrorBoundary>
        <Bomb />
      </UIErrorBoundary>
    ));
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading', { name: e('fullTitle') })).toBeInTheDocument();
    expect(within(alert).getByText(e('fullText'))).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: e('retry') })).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: e('reload') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('écran complet : « Réessayer » réaffiche le contenu une fois le problème corrigé', async () => {
    await renderUI(locale, (
      <UIErrorBoundary>
        <Bomb />
      </UIErrorBoundary>
    ));
    crash.on = false;
    fireEvent.click(screen.getByRole('button', { name: e('retry') }));
    expect(screen.getByText('Contenu rétabli')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('mode compact : message et bouton traduits', async () => {
    const { container } = await renderUI(locale, (
      <UIErrorBoundary inline>
        <Bomb />
      </UIErrorBoundary>
    ));
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText(e('inline'))).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: e('retry') })).toBeInTheDocument();
    expect(screen.queryByText(e('fullTitle'))).not.toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('un écran personnalisé remplace l\'écran par défaut', async () => {
    await renderUI(locale, (
      <UIErrorBoundary fallback={<p>Écran sur mesure</p>}>
        <Bomb />
      </UIErrorBoundary>
    ));
    expect(screen.getByText('Écran sur mesure')).toBeInTheDocument();
    expect(screen.queryByText(e('fullTitle'))).not.toBeInTheDocument();
  });

  it('variante simple : titre, conseil et bouton traduits, puis reprise', async () => {
    const { container } = await renderUI(locale, (
      <SimpleErrorBoundary>
        <Bomb />
      </SimpleErrorBoundary>
    ));
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading', { name: e('title') })).toBeInTheDocument();
    expect(within(alert).getByText(e('hint'))).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
    crash.on = false;
    fireEvent.click(within(alert).getByRole('button', { name: e('retry') }));
    expect(screen.getByText('Contenu rétabli')).toBeInTheDocument();
  });

  it('sans erreur, les enfants s\'affichent normalement', async () => {
    crash.on = false;
    await renderUI(locale, (
      <UIErrorBoundary>
        <Bomb />
      </UIErrorBoundary>
    ));
    expect(screen.getByText('Contenu rétabli')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
