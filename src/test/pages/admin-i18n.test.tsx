import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot I de la traduction : console d'administration (menu latéral + les 8 pages /admin/*).
 * Les pages sont affichées avec les VRAIS fichiers messages/fr.json et en.json ; seuls les services,
 * le routeur, les messages éphémères (toasts), les animations et les graphiques (recharts) sont remplacés.
 */

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn() },
  pathname: '/admin',
  toast: { error: vi.fn(), success: vi.fn() },
  auth: { user: null as any, isAdmin: true, isLoading: false },
  admin: {
    getStats: vi.fn(),
    getAllUsers: vi.fn(),
    updateUserRole: vi.fn(),
    deleteUser: vi.fn(),
    getAllProjects: vi.fn(),
    getAllTemplates: vi.fn(),
    updateTemplate: vi.fn(),
    deleteTemplate: vi.fn(),
    getMarketplaceItems: vi.fn(),
    getSettings: vi.fn(),
    saveSettings: vi.fn(),
  },
  docs: { getPublishedDocuments: vi.fn(), unpublishDocument: vi.fn() },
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
vi.mock('recharts', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const Nothing = () => null;
  return {
    ResponsiveContainer: Box, AreaChart: Box, LineChart: Box, BarChart: Box, PieChart: Box,
    Area: Nothing, Line: Nothing, Bar: Nothing, Pie: Nothing, Cell: Nothing,
    XAxis: Nothing, YAxis: Nothing, CartesianGrid: Nothing, Tooltip: Nothing, Legend: Nothing,
  };
});
vi.mock('next/link', () => ({ default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router, usePathname: () => mocks.pathname }));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/services/authService', () => ({ authService: {} }));
vi.mock('@/services/adminService', () => ({ adminService: mocks.admin }));
vi.mock('@/services/documentService', () => ({ documentService: mocks.docs }));

import AdminLayout from '@/app/admin/layout';
import AdminDashboard from '@/app/admin/page';
import UserManagement from '@/app/admin/users/page';
import ProjectManagement from '@/app/admin/projects/page';
import PublishedProjects from '@/app/admin/published/page';
import TemplateManagement from '@/app/admin/templates/page';
import MarketplaceManagement from '@/app/admin/marketplace/page';
import AdminSettings from '@/app/admin/settings/page';
import AnalyticsPage from '@/app/admin/analytics/page';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Valeurs de l'espace de noms « admin » qui existent en français et diffèrent de l'anglais : elles ne doivent jamais fuiter en mode anglais. */
const leaves = (o: any): string[] => Object.values(o).flatMap((v) => (typeof v === 'object' ? leaves(v) : [String(v)]));
const ENGLISH_VALUES = leaves((en as any).admin);
// Les valeurs avec paramètres ICU ({count}…) sont comparées via les tests de textes exacts, pas ici.
const FRENCH_ONLY = leaves((fr as any).admin).filter((v) => !v.includes('{') && v.length > 3 && !ENGLISH_VALUES.includes(v));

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
/**
 * Testing Library remplace toute espace (y compris l'espace fine insécable U+202F du français : « 1 200 »)
 * par une espace simple avant de comparer : on normalise donc aussi le texte attendu.
 */
const norm = (s: string) => s.replace(/\s/g, ' ');
const sameText = (expected: string) => (content: string) => content === norm(expected);
const containing = (expected: string) => new RegExp(norm(expected).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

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
const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
const rowOf = (text: string | RegExp) => screen.getByText(text).closest('tr') as HTMLElement;
const iso = (day: number) => `2026-03-${String(day).padStart(2, '0')}T12:00:00Z`;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname = '/admin';
  mocks.auth.user = { user_id: 'me' };
  mocks.auth.isAdmin = true;
  mocks.auth.isLoading = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

// ═══ Titres (textes littéraux : protègent contre une erreur dans les fichiers de messages) ═══

describe('Titres des pages (textes exacts)', () => {
  const EXPECTED: Record<Locale, Record<string, string>> = {
    fr: {
      'admin.users': 'Gestion des Comptes',
      'admin.projects': 'Projets Globaux',
      'admin.published': 'Bibliothèque Publique',
      'admin.templates': 'Catalogue de Templates',
      'admin.marketplace': 'Marketplace Control',
      'admin.settings': 'Paramètres Système',
      'admin.analytics': 'Data Intelligence',
    },
    en: {
      'admin.users': 'Account Management',
      'admin.projects': 'Global Projects',
      'admin.published': 'Public Library',
      'admin.templates': 'Template Catalog',
      'admin.marketplace': 'Marketplace Control',
      'admin.settings': 'System Settings',
      'admin.analytics': 'Data Intelligence',
    },
  };
  it.each(LOCALES)('(%s) les titres correspondent au texte attendu', (locale) => {
    for (const [ns, title] of Object.entries(EXPECTED[locale])) expect(tr(locale, ns)('title')).toBe(title);
    expect(tr(locale, 'admin.dashboard')('titleBefore') + ' ' + tr(locale, 'admin.dashboard')('titleAccent')).toBe(
      locale === 'fr' ? 'Console de Gestion Globale' : 'Global Management Console',
    );
  });
});

// ═══ Menu latéral ════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Menu latéral de la console (%s)', (locale) => {
  const l = tr(locale, 'admin.layout');
  const nav = tr(locale, 'admin.nav');
  const KEYS = ['overview', 'users', 'projects', 'published', 'templates', 'marketplace', 'analytics', 'settings'];
  const HREFS = ['/admin', '/admin/users', '/admin/projects', '/admin/published', '/admin/templates', '/admin/marketplace', '/admin/analytics', '/admin/settings'];
  const Layout = () => (
    <AdminLayout>
      <p>contenu de la page</p>
    </AdminLayout>
  );

  it('affiche les 8 entrées traduites, la navigation nommée, le contenu et le lien de retour', async () => {
    const { container } = await renderUI(locale, <Layout />);
    const navigation = screen.getByRole('navigation', { name: l('navigation') });
    KEYS.forEach((key, i) => {
      const link = within(navigation).getByRole('link', { name: nav(key) });
      expect(link).toHaveAttribute('href', HREFS[i]);
    });
    expect(screen.getByText('contenu de la page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: l('backToEditor') })).toHaveAttribute('href', '/');
    expect(screen.getByText(l('administration'))).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('signale la page courante avec aria-current', async () => {
    mocks.pathname = '/admin/projects';
    await renderUI(locale, <Layout />);
    const navigation = screen.getByRole('navigation', { name: l('navigation') });
    expect(within(navigation).getByRole('link', { name: nav('projects') })).toHaveAttribute('aria-current', 'page');
    expect(within(navigation).getByRole('link', { name: nav('users') })).not.toHaveAttribute('aria-current');
  });

  it('menu réduit : le bouton change de nom, les liens gardent leur nom accessible sans texte visible', async () => {
    await renderUI(locale, <Layout />);
    const collapse = screen.getByRole('button', { name: l('collapseSidebar') });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await click(collapse);
    const expand = screen.getByRole('button', { name: l('expandSidebar') });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    // Plus de libellé visible, mais le nom accessible (et l'infobulle) restent
    expect(screen.queryByText(nav('users'))).not.toBeInTheDocument();
    const usersLink = screen.getByRole('link', { name: nav('users') });
    expect(usersLink).toHaveAttribute('title', nav('users'));
    expect(screen.getByRole('link', { name: l('backToEditor') })).toHaveAttribute('title', l('backToEditor'));
    await click(expand);
    expect(screen.getByText(nav('users'))).toBeInTheDocument();
  });

  it('menu mobile : s\'ouvre en boîte de dialogue nommée, se ferme par le bouton et par le choix d\'un lien', async () => {
    await renderUI(locale, <Layout />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const open = screen.getByRole('button', { name: l('openMenu') });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    await click(open);
    expect(open).toHaveAttribute('aria-expanded', 'true');
    const dialog = screen.getByRole('dialog', { name: l('menuTitle') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    for (const key of KEYS) expect(within(dialog).getByRole('link', { name: nav(key) })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(dialog);
    await click(within(dialog).getByRole('button', { name: l('closeMenu') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await click(screen.getByRole('button', { name: l('openMenu') }));
    const templatesLink = within(screen.getByRole('dialog')).getByRole('link', { name: nav('templates') });
    templatesLink.addEventListener('click', (e) => e.preventDefault()); // jsdom ne sait pas naviguer : on ne teste que la fermeture du menu
    await click(templatesLink);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

// ═══ Tableau de bord ═════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Tableau de bord administrateur (%s)', (locale) => {
  const l = tr(locale, 'admin.dashboard');
  const STATS = {
    global: { totalUsers: 1200, totalProjects: 40, totalDocuments: 10, totalLikes: 3, totalComments: 2 },
    recentUsers: [{ user_id: 'u1', firstname: 'Ada', lastname: 'Lovelace', email: 'ada@example.org', created_at: iso(5) }],
    recentProjects: [{ pr_id: 'p1', pr_name: 'Algebra course', owner: { firstname: 'Grace', lastname: 'Hopper' }, stats: { views: 12, downloads: 4 }, created_at: iso(6) }],
  };
  beforeEach(() => {
    mocks.admin.getStats.mockResolvedValue(STATS);
  });

  it('affiche le titre, les 4 indicateurs et leurs sous-textes traduits, les listes et les liens', async () => {
    const { container } = await renderUI(locale, <AdminDashboard />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${l('titleBefore')} ${l('titleAccent')}`);
    expect(screen.getByText(l('subtitle'))).toBeInTheDocument();
    for (const key of ['userGrowth', 'activeSpaces', 'publicationIndex', 'socialVolume']) {
      expect(screen.getByText(l(`metrics.${key}`))).toBeInTheDocument();
    }
    expect(screen.getByText(sameText((1200).toLocaleString(locale)))).toBeInTheDocument();
    expect(screen.getByText(containing(l('metrics.thisMonth', { count: '144' })))).toBeInTheDocument();
    expect(screen.getByText(containing(l('metrics.retention', { rate: 85 })))).toBeInTheDocument();
    expect(screen.getByText(containing(l('metrics.conversion', { rate: '25.0' })))).toBeInTheDocument();
    expect(screen.getByText(containing(l('metrics.socialImpact')))).toBeInTheDocument();

    expect(screen.getByRole('heading', { level: 2, name: l('recentUsers') })).toBeInTheDocument();
    expect(screen.getByText(l('newMembers'))).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText(new Date(iso(5)).toLocaleDateString(locale, { day: '2-digit', month: 'short' }))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: l('contentActivity') })).toBeInTheDocument();
    expect(screen.getByText(l('latestProjects'))).toBeInTheDocument();
    expect(screen.getByText(l('impact'))).toBeInTheDocument();
    expect(screen.getByText(l('usage'))).toBeInTheDocument();
    expect(screen.getByText(new Date(iso(6)).toLocaleDateString(locale, { day: '2-digit', month: 'long' }))).toBeInTheDocument();

    expect(screen.getByRole('link', { name: l('detailedReports') })).toHaveAttribute('href', '/admin/analytics');
    expect(screen.getByRole('link', { name: l('allUsers') })).toHaveAttribute('href', '/admin/users');
    expect(screen.getByRole('link', { name: l('globalVolume') })).toHaveAttribute('href', '/admin/projects');
    expect(screen.getByRole('button', { name: l('refresh') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('le bouton Actualiser recharge les statistiques', async () => {
    await renderUI(locale, <AdminDashboard />);
    expect(mocks.admin.getStats).toHaveBeenCalledTimes(1);
    await click(screen.getByRole('button', { name: l('refresh') }));
    expect(mocks.admin.getStats).toHaveBeenCalledTimes(2);
  });

  it('refuse l\'accès à un non-administrateur (message traduit + redirection)', async () => {
    mocks.auth.isAdmin = false;
    await renderUI(locale, <AdminDashboard />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('accessDenied'));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
    expect(mocks.admin.getStats).not.toHaveBeenCalled();
  });

  it('signale l\'échec du chargement dans la langue de l\'interface', async () => {
    mocks.admin.getStats.mockRejectedValue(new Error('réseau'));
    await renderUI(locale, <AdminDashboard />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
  });
});

// ═══ Utilisateurs ════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Gestion des utilisateurs (%s)', (locale) => {
  const l = tr(locale, 'admin.users');
  const USERS = [
    { user_id: 'u1', firstname: 'Ada', lastname: 'Lovelace', email: 'ada@example.org', role: 'admin', projectsCount: 1, marketplaceCount: 2, created_at: iso(5) },
    { user_id: 'me', firstname: 'Bob', lastname: 'Stone', email: 'bob@example.org', role: 'user', projectsCount: 3, marketplaceCount: 0, created_at: iso(6) },
    { user_id: 'u3', firstname: 'Cleo', lastname: 'Dane', email: 'cleo@example.org', role: 'moderator', projectsCount: 0, marketplaceCount: 1, created_at: iso(7) },
  ];
  beforeEach(() => {
    mocks.admin.getAllUsers.mockResolvedValue(USERS);
    mocks.admin.updateUserRole.mockResolvedValue({});
    mocks.admin.deleteUser.mockResolvedValue({});
  });

  it('affiche titre, sous-titre au pluriel, colonnes, rôles, activité et dates traduits', async () => {
    const { container } = await renderUI(locale, <UserManagement />);
    expect(screen.getByRole('heading', { level: 1, name: l('title') })).toBeInTheDocument();
    expect(screen.getByText(l('subtitle', { count: 3 }))).toBeInTheDocument();
    for (const key of ['user', 'role', 'activity', 'registeredOn', 'actions']) {
      expect(screen.getByRole('columnheader', { name: l(`columns.${key}`) })).toBeInTheDocument();
    }
    const ada = rowOf('Ada Lovelace');
    expect(within(ada).getByText(l('roles.admin'))).toBeInTheDocument();
    expect(within(ada).getByText(l('workspaces', { count: 1 }))).toBeInTheDocument();
    expect(within(ada).getByText(l('publishedCount', { count: 2 }))).toBeInTheDocument();
    expect(within(ada).getByText(new Date(iso(5)).toLocaleDateString(locale, { day: '2-digit', month: 'long', year: 'numeric' }))).toBeInTheDocument();
    const bob = rowOf('Bob Stone');
    expect(within(bob).getByText(l('roles.user'))).toBeInTheDocument();
    expect(within(bob).getByText(l('workspaces', { count: 3 }))).toBeInTheDocument();
    // Rôle inconnu : affiché tel quel
    expect(within(rowOf('Cleo Dane')).getByText('moderator')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: l('searchLabel') })).toHaveAttribute('placeholder', l('searchPlaceholder'));
    expect(screen.getByRole('button', { name: l('refresh') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('le sous-titre et les libellés utilisent le singulier pour un seul utilisateur', async () => {
    mocks.admin.getAllUsers.mockResolvedValue([USERS[0]]);
    await renderUI(locale, <UserManagement />);
    expect(screen.getByText(l('subtitle', { count: 1 }))).toBeInTheDocument();
    expect(l('subtitle', { count: 1 })).not.toBe(l('subtitle', { count: 2 }));
  });

  it('boutons d\'action nommés par utilisateur ; on ne peut pas se supprimer soi-même', async () => {
    await renderUI(locale, <UserManagement />);
    expect(screen.getByRole('button', { name: `${l('demoteTitle')} : Ada Lovelace` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `${l('promoteTitle')} : Bob Stone` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `${l('delete')} : Ada Lovelace` })).toBeEnabled();
    const self = screen.getByRole('button', { name: l('cannotDeleteSelf') });
    expect(self).toBeDisabled();
    expect(self).toHaveAttribute('title', l('cannotDeleteSelf'));
  });

  it('les actions d\'une ligne restent visibles au focus clavier (focus-within)', async () => {
    await renderUI(locale, <UserManagement />);
    const group = screen.getByRole('button', { name: `${l('delete')} : Ada Lovelace` }).parentElement as HTMLElement;
    expect(group.className).toContain('focus-within:opacity-100');
  });

  it('filtre la liste et affiche l\'état vide traduit', async () => {
    await renderUI(locale, <UserManagement />);
    fireEvent.change(screen.getByRole('textbox', { name: l('searchLabel') }), { target: { value: 'cleo' } });
    expect(screen.getByText('Cleo Dane')).toBeInTheDocument();
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: l('searchLabel') }), { target: { value: 'zzz' } });
    expect(screen.getByText(l('noMatch'))).toBeInTheDocument();
    expect(screen.getByText(l('checkCriteria'))).toBeInTheDocument();
  });

  it('suppression : fenêtre de confirmation traduite (titre, message avec le nom, Annuler, Supprimer) puis appel du service', async () => {
    await renderUI(locale, <UserManagement />);
    await click(screen.getByRole('button', { name: `${l('delete')} : Ada Lovelace` }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(l('confirm.deleteTitle'))).toBeInTheDocument();
    expect(within(dialog).getByText(l('confirm.deleteMessage', { name: 'Ada Lovelace' }))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: l('confirm.cancel') })).toBeInTheDocument();
    await click(within(dialog).getByRole('button', { name: l('delete') }));
    expect(mocks.admin.deleteUser).toHaveBeenCalledWith('u1');
    expect(mocks.toast.success).toHaveBeenCalledWith(l('deleted'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('suppression : Annuler ferme la fenêtre sans appeler le service', async () => {
    await renderUI(locale, <UserManagement />);
    await click(screen.getByRole('button', { name: `${l('delete')} : Ada Lovelace` }));
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: l('confirm.cancel') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.admin.deleteUser).not.toHaveBeenCalled();
  });

  it('promotion : message de confirmation, appel du service, notification traduite', async () => {
    await renderUI(locale, <UserManagement />);
    await click(screen.getByRole('button', { name: `${l('promoteTitle')} : Bob Stone` }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(l('confirm.promoteTitle'))).toBeInTheDocument();
    expect(within(dialog).getByText(l('confirm.promoteMessage'))).toBeInTheDocument();
    await click(within(dialog).getByRole('button', { name: l('promote') }));
    expect(mocks.admin.updateUserRole).toHaveBeenCalledWith('me', 'admin');
    expect(mocks.toast.success).toHaveBeenCalledWith(l('roleUpdated'));
  });

  it('rétrogradation : message de confirmation puis appel du service', async () => {
    await renderUI(locale, <UserManagement />);
    await click(screen.getByRole('button', { name: `${l('demoteTitle')} : Ada Lovelace` }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(l('confirm.demoteTitle'))).toBeInTheDocument();
    expect(within(dialog).getByText(l('confirm.demoteMessage'))).toBeInTheDocument();
    await click(within(dialog).getByRole('button', { name: l('demote') }));
    expect(mocks.admin.updateUserRole).toHaveBeenCalledWith('u1', 'user');
  });

  it('erreurs : messages traduits (ou message du serveur pour la suppression)', async () => {
    mocks.admin.updateUserRole.mockRejectedValue(new Error('x'));
    await renderUI(locale, <UserManagement />);
    await click(screen.getByRole('button', { name: `${l('promoteTitle')} : Bob Stone` }));
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: l('promote') }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('roleUpdateFailed'));

    mocks.admin.deleteUser.mockRejectedValueOnce({});
    await click(screen.getByRole('button', { name: l('confirm.cancel') }));
    await click(screen.getByRole('button', { name: `${l('delete')} : Ada Lovelace` }));
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: l('delete') }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('deleteFailed'));

    mocks.admin.deleteUser.mockRejectedValueOnce(new Error('Message du serveur'));
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: l('delete') }));
    expect(mocks.toast.error).toHaveBeenCalledWith('Message du serveur');
  });

  it('accès refusé et erreur de chargement', async () => {
    mocks.admin.getAllUsers.mockRejectedValue(new Error('x'));
    await renderUI(locale, <UserManagement />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
    mocks.toast.error.mockClear();
    mocks.auth.isAdmin = false;
    await renderUI(locale, <UserManagement />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('accessDenied'));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
  });
});

// ═══ Projets globaux ═════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Projets globaux (%s)', (locale) => {
  const l = tr(locale, 'admin.projects');
  const PROJECTS = [
    { id: 'p1', name: 'Algebra', size: '12 KB', owner: 'Ada Lovelace', email: 'ada@example.org', status: 'Published', created: iso(5) },
    { id: 'p2', name: '', size: '3 KB', owner: 'Bob Stone', email: 'bob@example.org', status: 'Draft', created: iso(6) },
  ];
  beforeEach(() => {
    mocks.admin.getAllProjects.mockResolvedValue(PROJECTS);
  });

  it('affiche titre, sous-titre, colonnes, états traduits et dates', async () => {
    const { container } = await renderUI(locale, <ProjectManagement />);
    expect(screen.getByRole('heading', { level: 1, name: l('title') })).toBeInTheDocument();
    expect(screen.getByText(l('subtitle', { count: 2 }))).toBeInTheDocument();
    for (const key of ['workspace', 'owner', 'status', 'created', 'details']) {
      expect(screen.getByRole('columnheader', { name: l(`columns.${key}`) })).toBeInTheDocument();
    }
    expect(within(rowOf('Algebra')).getByText(l('status.published'))).toBeInTheDocument();
    expect(within(rowOf('Bob Stone')).getByText(l('status.inProgress'))).toBeInTheDocument();
    expect(screen.getByText(new Date(iso(5)).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' }))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: l('searchLabel') })).toHaveAttribute('placeholder', l('searchPlaceholder'));
    expect(screen.getByRole('button', { name: l('refresh') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('ouvre le projet dans l\'éditeur, ou signale un nom manquant', async () => {
    await renderUI(locale, <ProjectManagement />);
    await click(screen.getByRole('button', { name: `${l('openInEditor')} : Algebra` }));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit?projectName=Algebra');
    await click(screen.getByRole('button', { name: `${l('openInEditor')} :` }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('missingName'));
  });

  it('affiche l\'état vide traduit', async () => {
    mocks.admin.getAllProjects.mockResolvedValue([]);
    await renderUI(locale, <ProjectManagement />);
    expect(screen.getByText(l('empty'))).toBeInTheDocument();
  });

  it('accès refusé et erreur de chargement', async () => {
    mocks.admin.getAllProjects.mockRejectedValue(new Error('x'));
    await renderUI(locale, <ProjectManagement />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
    mocks.toast.error.mockClear();
    mocks.auth.isAdmin = false;
    await renderUI(locale, <ProjectManagement />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('accessDenied'));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
  });
});

// ═══ Publications ════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Bibliothèque publique – administration (%s)', (locale) => {
  const l = tr(locale, 'admin.published');
  const DOCS = [
    { doc_id: 'a', doc_name: 'Algebra basics', author: 'Ada Lovelace', category: 'Maths', pages: 12, doc_size: 2048, consult: 5, downloaded: 2, published_at: iso(5) },
    { doc_id: 'b', doc_name: 'Cell biology', author: 'Bob Stone', category: '', pages: 0, doc_size: 0, consult: 0, downloaded: 0, published_at: iso(6) },
  ];
  beforeEach(() => {
    mocks.docs.getPublishedDocuments.mockResolvedValue({ documents: DOCS, hasMore: false });
    mocks.docs.unpublishDocument.mockResolvedValue({});
  });

  it('affiche titre, sous-titre, colonnes, catégorie par défaut, pages/taille, statut et compteurs traduits', async () => {
    const { container } = await renderUI(locale, <PublishedProjects />);
    expect(screen.getByRole('heading', { level: 1, name: l('title') })).toBeInTheDocument();
    expect(screen.getByText(l('subtitle'))).toBeInTheDocument();
    for (const key of ['snapshot', 'author', 'status', 'impact', 'control']) {
      expect(screen.getByRole('columnheader', { name: l(`columns.${key}`) })).toBeInTheDocument();
    }
    const first = rowOf('Algebra basics');
    expect(within(first).getByText('Maths')).toBeInTheDocument();
    expect(within(first).getByText(l('pagesAndSize', { pages: 12, size: '2.0' }))).toBeInTheDocument();
    expect(within(first).getByText(l('statusPublished'))).toBeInTheDocument();
    expect(within(first).getByText(l('visits'))).toBeInTheDocument();
    expect(within(first).getByText(l('exports'))).toBeInTheDocument();
    expect(within(first).getByText(new Date(iso(5)).toLocaleDateString(locale, { day: '2-digit', month: 'long' }))).toBeInTheDocument();
    // Catégorie absente : libellé par défaut traduit
    expect(within(rowOf('Cell biology')).getByText(l('defaultCategory'))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: l('searchLabel') })).toHaveAttribute('placeholder', l('searchPlaceholder'));
    if (locale === 'en') expectNoFrench(container);
  });

  it('le lien du lecteur prévient qu\'il s\'ouvre dans un nouvel onglet et protège l\'ouverture (noopener)', async () => {
    await renderUI(locale, <PublishedProjects />);
    const link = screen.getByRole('link', { name: `${l('openReader')} : Algebra basics (${l('newTab')})` });
    expect(link).toHaveAttribute('href', '/book-reader?docId=a');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    const group = link.parentElement as HTMLElement;
    expect(group.className).toContain('focus-within:opacity-100');
  });

  it('dépublication : fenêtre de confirmation traduite, appel du service, ligne retirée, notification traduite', async () => {
    await renderUI(locale, <PublishedProjects />);
    await click(screen.getByRole('button', { name: `${l('unpublish')} : Algebra basics` }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(l('confirm.title'))).toBeInTheDocument();
    expect(within(dialog).getByText(l('confirm.message', { name: 'Algebra basics' }))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: l('confirm.cancel') })).toBeInTheDocument();
    await click(within(dialog).getByRole('button', { name: l('confirm.confirm') }));
    expect(mocks.docs.unpublishDocument).toHaveBeenCalledWith('a');
    expect(mocks.toast.success).toHaveBeenCalledWith(l('unpublished'));
    expect(screen.queryByText('Algebra basics')).not.toBeInTheDocument();
    expect(screen.getByText('Cell biology')).toBeInTheDocument();
  });

  it('dépublication : échec signalé dans la langue de l\'interface', async () => {
    mocks.docs.unpublishDocument.mockRejectedValue(new Error('x'));
    await renderUI(locale, <PublishedProjects />);
    await click(screen.getByRole('button', { name: `${l('unpublish')} : Cell biology` }));
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: l('confirm.confirm') }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('unpublishFailed'));
    expect(screen.getByText('Cell biology')).toBeInTheDocument();
  });

  it('état vide, accès refusé et erreur de chargement', async () => {
    mocks.docs.getPublishedDocuments.mockResolvedValue({ documents: [], hasMore: false });
    await renderUI(locale, <PublishedProjects />);
    expect(screen.getByText(l('emptyTitle'))).toBeInTheDocument();
    expect(screen.getByText(l('emptyText'))).toBeInTheDocument();

    mocks.docs.getPublishedDocuments.mockRejectedValue(new Error('x'));
    await renderUI(locale, <PublishedProjects />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
    mocks.toast.error.mockClear();
    mocks.auth.isAdmin = false;
    await renderUI(locale, <PublishedProjects />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('accessDenied'));
  });
});

// ═══ Templates ═══════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Catalogue de templates (%s)', (locale) => {
  const l = tr(locale, 'admin.templates');
  const TEMPLATES = [
    { template_id: 't1', template_name: 'Thesis', category: 'Academic', is_public: true, created_at: iso(5), creator: { firstname: 'Ada', lastname: 'Lovelace' } },
    { id: 't2', category: '', is_public: false, created_at: iso(6), creator: { firstname: 'Bob', lastname: 'Stone' } },
    { template_name: 'No id', created_at: iso(7) },
  ];
  beforeEach(() => {
    mocks.admin.getAllTemplates.mockResolvedValue(TEMPLATES);
    mocks.admin.updateTemplate.mockResolvedValue({});
    mocks.admin.deleteTemplate.mockResolvedValue({});
  });

  it('affiche titre, sous-titre au pluriel, indicateurs, cartes (auteur, date, visibilité, catégorie par défaut, nom par défaut)', async () => {
    const { container } = await renderUI(locale, <TemplateManagement />);
    expect(screen.getByRole('heading', { level: 1, name: l('title') })).toBeInTheDocument();
    expect(screen.getByText(l('subtitle', { count: 3 }))).toBeInTheDocument();
    for (const key of ['totalUsage', 'conversionRate', 'newThisMonth']) expect(screen.getByText(l(`metrics.${key}`))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: l('searchLabel') })).toHaveAttribute('placeholder', l('searchPlaceholder'));
    expect(screen.getByText(l('by', { name: 'Ada Lovelace' }))).toBeInTheDocument();
    expect(screen.getByText(new Date(iso(5)).toLocaleDateString(locale))).toBeInTheDocument();
    expect(screen.getByText(l('public'))).toBeInTheDocument();
    expect(screen.getAllByText(l('private')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(l('defaultCategory')).length).toBeGreaterThan(0);
    // Modèle sans nom : libellé traduit
    expect(screen.getByRole('heading', { level: 3, name: l('untitled') })).toBeInTheDocument();
    expect(screen.getAllByText(l('createdOn')).length).toBe(3);
    if (locale === 'en') expectNoFrench(container);
  });

  it('renommer : la boîte de saisie est traduite et le service reçoit le nouveau nom', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('  Dissertation ');
    await renderUI(locale, <TemplateManagement />);
    await click(screen.getByRole('button', { name: `${l('rename')} : Thesis` }));
    expect(prompt).toHaveBeenCalledWith(l('renamePrompt'), 'Thesis');
    expect(mocks.admin.updateTemplate).toHaveBeenCalledWith('t1', { template_name: 'Dissertation' });
    expect(mocks.toast.success).toHaveBeenCalledWith(l('renamed'));
  });

  it('renommer : annulation sans effet, échec traduit', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null);
    await renderUI(locale, <TemplateManagement />);
    await click(screen.getByRole('button', { name: `${l('rename')} : Thesis` }));
    expect(mocks.admin.updateTemplate).not.toHaveBeenCalled();
    prompt.mockReturnValue('Other');
    mocks.admin.updateTemplate.mockRejectedValue({});
    await click(screen.getByRole('button', { name: `${l('rename')} : Thesis` }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('renameFailed'));
  });

  it('supprimer : la confirmation est traduite et cite le nom ; refus = aucun appel ; échec traduit', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await renderUI(locale, <TemplateManagement />);
    await click(screen.getByRole('button', { name: `${l('delete')} : Thesis` }));
    expect(confirm).toHaveBeenCalledWith(l('deleteConfirm', { name: 'Thesis' }));
    expect(mocks.admin.deleteTemplate).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    await click(screen.getByRole('button', { name: `${l('delete')} : Thesis` }));
    expect(mocks.admin.deleteTemplate).toHaveBeenCalledWith('t1');
    expect(mocks.toast.success).toHaveBeenCalledWith(l('deleted'));

    mocks.admin.deleteTemplate.mockRejectedValue({});
    await click(screen.getByRole('button', { name: `${l('delete')} : Thesis` }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('deleteFailed'));
  });

  it('modèle sans identifiant : message traduit, aucun appel', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('x');
    await renderUI(locale, <TemplateManagement />);
    await click(screen.getByRole('button', { name: `${l('rename')} : No id` }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('missingId'));
    expect(mocks.admin.updateTemplate).not.toHaveBeenCalled();
  });

  it('état vide et erreur de chargement', async () => {
    mocks.admin.getAllTemplates.mockResolvedValue([]);
    await renderUI(locale, <TemplateManagement />);
    expect(screen.getByText(l('emptyTitle'))).toBeInTheDocument();
    expect(screen.getByText(l('emptyText'))).toBeInTheDocument();
    mocks.admin.getAllTemplates.mockRejectedValue(new Error('x'));
    await renderUI(locale, <TemplateManagement />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
  });
});

// ═══ Marketplace ═════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Contrôle de la marketplace (%s)', (locale) => {
  const l = tr(locale, 'admin.marketplace');
  beforeEach(() => {
    mocks.admin.getMarketplaceItems.mockResolvedValue([{ id: 1 }, { id: 2 }]);
  });

  it('affiche titre, sous-titre au pluriel, indicateurs et sections nommées avec aria-pressed', async () => {
    const { container } = await renderUI(locale, <MarketplaceManagement />);
    expect(screen.getByRole('heading', { level: 1, name: l('title') })).toBeInTheDocument();
    expect(screen.getByText(l('subtitle', { count: 2 }))).toBeInTheDocument();
    for (const key of ['revenue', 'conversion', 'categories', 'featured']) expect(screen.getByText(l(`stats.${key}`))).toBeInTheDocument();
    const group = screen.getByRole('group', { name: l('sections.label') });
    const categories = within(group).getByRole('button', { name: new RegExp(l('sections.categories.label')) });
    expect(categories).toHaveAttribute('aria-pressed', 'true');
    for (const key of ['featured', 'analytics', 'settings']) {
      expect(within(group).getByRole('button', { name: new RegExp(l(`sections.${key}.label`)) })).toHaveAttribute('aria-pressed', 'false');
    }
    expect(within(group).getByText(l('sections.settings.desc'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: l('refresh') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('onglet Catégories : catégories, compteurs au pluriel et bouton traduits', async () => {
    await renderUI(locale, <MarketplaceManagement />);
    expect(screen.getByRole('heading', { level: 2, name: l('categories.title') })).toBeInTheDocument();
    for (const key of ['professional', 'academic', 'legal', 'technical']) {
      expect(screen.getByRole('heading', { level: 3, name: l(`categories.${key}`) })).toBeInTheDocument();
    }
    expect(screen.getByText(containing(l('categories.itemCount', { count: 450 })))).toBeInTheDocument();
    expect(screen.getByText(containing(l('categories.itemCount', { count: 1200 })))).toBeInTheDocument();
    expect(screen.getAllByText(l('categories.active'))).toHaveLength(4);
    expect(screen.getByRole('button', { name: l('categories.new') })).toBeInTheDocument();
  });

  it('onglet Produits vedettes', async () => {
    await renderUI(locale, <MarketplaceManagement />);
    const group = screen.getByRole('group', { name: l('sections.label') });
    const tab = within(group).getByRole('button', { name: new RegExp(l('sections.featured.label')) });
    await click(tab);
    expect(tab).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2, name: l('featured.title') })).toBeInTheDocument();
    expect(screen.getByText(l('featured.text'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: l('featured.configure') })).toBeInTheDocument();
  });

  it('onglet Paramètres boutique', async () => {
    const { container } = await renderUI(locale, <MarketplaceManagement />);
    const group = screen.getByRole('group', { name: l('sections.label') });
    await click(within(group).getByRole('button', { name: new RegExp(l('sections.settings.label')) }));
    expect(screen.getByRole('heading', { level: 2, name: l('settings.title') })).toBeInTheDocument();
    for (const key of ['commission', 'openMarketplace', 'autoValidation', 'multiDomain']) {
      expect(screen.getByText(l(`settings.${key}`))).toBeInTheDocument();
    }
    expect(screen.getByText(l('settings.enabled'))).toBeInTheDocument();
    expect(screen.getByText(l('settings.disabled'))).toBeInTheDocument();
    expect(screen.getAllByText(l('settings.lastEdit', { name: 'Admin Root' }))).toHaveLength(4);
    if (locale === 'en') expectNoFrench(container);
  });

  it('erreur de chargement traduite', async () => {
    mocks.admin.getMarketplaceItems.mockRejectedValue(new Error('x'));
    await renderUI(locale, <MarketplaceManagement />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
  });
});

// ═══ Paramètres système ══════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Paramètres système (%s)', (locale) => {
  const l = tr(locale, 'admin.settings');
  const SETTINGS = {
    platformName: 'My platform', supportUrl: 'https://help.example.org', metaDescription: 'Desc',
    maintenanceMode: false, twoFactorRequired: true, detailedLogs: false, sessionExpiration: false, ipWhitelist: false,
  };
  beforeEach(() => {
    mocks.admin.getSettings.mockResolvedValue(SETTINGS);
    mocks.admin.saveSettings.mockResolvedValue({});
  });

  it('affiche titre, sections, champs étiquetés, interrupteurs et sauvegarde traduits', async () => {
    const { container } = await renderUI(locale, <AdminSettings />);
    expect(screen.getByRole('heading', { level: 1, name: l('title') })).toBeInTheDocument();
    expect(screen.getByText(l('subtitle'))).toBeInTheDocument();
    const group = screen.getByRole('group', { name: l('sections.label') });
    for (const key of ['general', 'security', 'apiKeys', 'notifications', 'appearance', 'storage']) {
      expect(within(group).getByRole('button', { name: l(`sections.${key}`) })).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { level: 3, name: l('general.title') })).toBeInTheDocument();
    expect(screen.getByLabelText(l('general.platformName'))).toHaveValue('My platform');
    expect(screen.getByLabelText(l('general.supportUrl'))).toHaveValue('https://help.example.org');
    expect(screen.getByLabelText(l('general.metaDescription'))).toHaveValue('Desc');
    expect(screen.getByText(l('general.maintenanceHint'))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: l('security.title') })).toBeInTheDocument();
    expect(screen.getByText(l('security.weeklyBackup'))).toBeInTheDocument();
    expect(screen.getByText(l('security.lastBackup', { time: '2h' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: l('security.backupNow') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: l('reset') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: l('save') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: l('deploy') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('les options sont de vrais interrupteurs (role=switch) qui reflètent et changent leur état', async () => {
    await renderUI(locale, <AdminSettings />);
    const maintenance = screen.getByRole('switch', { name: l('general.maintenance') });
    expect(maintenance).toHaveAttribute('aria-checked', 'false');
    await click(maintenance);
    expect(maintenance).toHaveAttribute('aria-checked', 'true');

    const expected: Record<string, string> = { twoFactor: 'true', detailedLogs: 'false', sessionExpiration: 'false', ipWhitelist: 'false' };
    for (const [key, checked] of Object.entries(expected)) {
      expect(screen.getByRole('switch', { name: l(`security.${key}`) })).toHaveAttribute('aria-checked', checked);
    }
    const logs = screen.getByRole('switch', { name: l('security.detailedLogs') });
    await click(logs);
    expect(logs).toHaveAttribute('aria-checked', 'true');
  });

  it('enregistre les valeurs saisies et confirme dans la langue de l\'interface', async () => {
    await renderUI(locale, <AdminSettings />);
    await click(screen.getByRole('switch', { name: l('security.detailedLogs') }));
    fireEvent.change(screen.getByLabelText(l('general.platformName')), { target: { value: 'Renamed' } });
    await click(screen.getByRole('button', { name: l('save') }));
    expect(mocks.admin.saveSettings).toHaveBeenCalledWith({ ...SETTINGS, platformName: 'Renamed', detailedLogs: true });
    expect(mocks.toast.success).toHaveBeenCalledWith(l('saved'));
  });

  it('pendant l\'enregistrement, les deux boutons annoncent la progression traduite', async () => {
    let finish!: (v?: unknown) => void;
    mocks.admin.saveSettings.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderUI(locale, <AdminSettings />);
    await click(screen.getByRole('button', { name: l('save') }));
    expect(screen.getByRole('button', { name: l('saving') })).toBeDisabled();
    expect(screen.getByRole('button', { name: l('deploying') })).toBeDisabled();
    await act(async () => {
      finish();
    });
    expect(screen.getByRole('button', { name: l('save') })).toBeEnabled();
  });

  it('refuse un nom vide (message traduit) et signale les échecs', async () => {
    await renderUI(locale, <AdminSettings />);
    fireEvent.change(screen.getByLabelText(l('general.platformName')), { target: { value: '   ' } });
    await click(screen.getByRole('button', { name: l('save') }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('nameRequired'));
    expect(mocks.admin.saveSettings).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(l('general.platformName')), { target: { value: 'Ok' } });
    mocks.admin.saveSettings.mockRejectedValue(new Error('x'));
    await click(screen.getByRole('button', { name: l('deploy') }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('saveFailed'));
  });

  it('erreur de chargement traduite', async () => {
    mocks.admin.getSettings.mockRejectedValue(new Error('x'));
    await renderUI(locale, <AdminSettings />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
  });
});

// ═══ Analyses ════════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Analyses de la plateforme (%s)', (locale) => {
  const l = tr(locale, 'admin.analytics');
  const STATS = {
    global: { totalUsers: 100, totalProjects: 25, totalDownloads: 7 },
    recentUsers: [
      { created_at: iso(5) },
      { created_at: iso(6) },
      { created_at: iso(7) },
    ],
  };
  const PROJECTS = [
    { id: 'abcdef123456', name: 'Algebra', created: iso(6), stats: { views: 1200, likes: 120, downloads: 2 } },
  ];
  const ITEMS = [{ category: 'Maths' }, { category: 'Maths' }, {}];
  const day = (d: number) => new Date(iso(d)).toLocaleDateString(locale, { day: '2-digit', month: 'short' });

  beforeEach(() => {
    mocks.admin.getStats.mockResolvedValue(STATS);
    mocks.admin.getAllProjects.mockResolvedValue(PROJECTS);
    mocks.admin.getMarketplaceItems.mockResolvedValue(ITEMS);
  });

  it('affiche titre, badge, sous-titre, indicateurs et leurs descriptions traduits', async () => {
    const { container } = await renderUI(locale, <AnalyticsPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${l('title')} ${l('badge')}`);
    expect(screen.getByText(l('subtitle'))).toBeInTheDocument();
    for (const key of ['retention', 'creation', 'exports', 'density']) {
      expect(screen.getByText(l(`insights.${key}.title`))).toBeInTheDocument();
      expect(screen.getByText(l(`insights.${key}.desc`))).toBeInTheDocument();
    }
    expect(screen.getByText(l('insights.creation.title')).parentElement).toHaveTextContent('25.0%');
    expect(screen.getByText(l('insights.exports.title')).parentElement?.querySelector('h4')).toHaveTextContent(/^7$/);
    expect(screen.getByText(l('insights.density.title')).parentElement?.querySelector('h4')).toHaveTextContent(/^0\.03$/);
    expect(screen.getByText(l('growth.title'))).toBeInTheDocument();
    expect(screen.getByText(l('growth.legend'))).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it('le graphique est une image décrite : légende + valeurs jour par jour dans la langue de l\'interface', async () => {
    await renderUI(locale, <AnalyticsPage />);
    const points = `${day(7)} : 1 / 0 ; ${day(6)} : 1 / 1 ; ${day(5)} : 1 / 0`;
    expect(screen.getByRole('img', { name: l('growth.chartLabel', { points }) })).toBeInTheDocument();
  });

  it('sans assez de données, le graphique utilise les libellés de repli traduits', async () => {
    mocks.admin.getStats.mockResolvedValue({ ...STATS, recentUsers: [] });
    await renderUI(locale, <AnalyticsPage />);
    const points = `${l('growth.dayBefore2')} : 0 / 0 ; ${l('growth.dayBefore1')} : 0 / 0 ; ${l('growth.today')} : 0 / 0`;
    expect(screen.getByRole('img', { name: l('growth.chartLabel', { points }) })).toBeInTheDocument();
  });

  it('boutons de période nommés, avec aria-pressed qui suit la sélection', async () => {
    await renderUI(locale, <AnalyticsPage />);
    const group = screen.getByRole('group', { name: l('range.label') });
    const d7 = within(group).getByRole('button', { name: l('range.7J') });
    const d30 = within(group).getByRole('button', { name: l('range.30J') });
    const m12 = within(group).getByRole('button', { name: l('range.12M') });
    expect(d30).toHaveAttribute('aria-pressed', 'true');
    expect(d7).toHaveAttribute('aria-pressed', 'false');
    await click(d7);
    expect(d7).toHaveAttribute('aria-pressed', 'true');
    expect(d30).toHaveAttribute('aria-pressed', 'false');
    await click(m12);
    expect(m12).toHaveAttribute('aria-pressed', 'true');
  });

  it('performance des catégories : catégorie par défaut traduite, pourcentages, état vide', async () => {
    await renderUI(locale, <AnalyticsPage />);
    expect(screen.getByText(l('categories.title'))).toBeInTheDocument();
    expect(screen.getByText('Maths')).toBeInTheDocument();
    expect(screen.getByText('67%')).toBeInTheDocument();
    expect(screen.getByText(l('defaultCategory'))).toBeInTheDocument();
    expect(screen.getByText('33%')).toBeInTheDocument();
  });

  it('état vide des catégories', async () => {
    mocks.admin.getMarketplaceItems.mockResolvedValue([]);
    await renderUI(locale, <AnalyticsPage />);
    expect(screen.getByText(l('categories.empty'))).toBeInTheDocument();
  });

  it('tableau des projets : colonnes, identifiant, valeurs formatées selon la langue', async () => {
    await renderUI(locale, <AnalyticsPage />);
    expect(screen.getByText(l('table.title'))).toBeInTheDocument();
    expect(screen.getByText(l('table.subtitle'))).toBeInTheDocument();
    for (const key of ['target', 'visibility', 'engagement', 'estimatedValue']) {
      expect(screen.getByRole('columnheader', { name: l(`table.${key}`) })).toBeInTheDocument();
    }
    const row = rowOf('Algebra');
    expect(within(row).getByText(l('table.alphaId', { id: 'abcdef12' }))).toBeInTheDocument();
    expect(within(row).getByText(sameText((1200).toLocaleString(locale)))).toBeInTheDocument();
    expect(within(row).getByText('10.0%')).toBeInTheDocument();
    expect(within(row).getByText('€ 310.00')).toBeInTheDocument();
  });

  it('accès refusé et erreur de chargement', async () => {
    mocks.admin.getStats.mockRejectedValue(new Error('x'));
    await renderUI(locale, <AnalyticsPage />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('loadError'));
    mocks.toast.error.mockClear();
    mocks.auth.isAdmin = false;
    await renderUI(locale, <AnalyticsPage />);
    expect(mocks.toast.error).toHaveBeenCalledWith(l('accessDenied'));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
  });
});
