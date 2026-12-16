import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot C de la traduction : page « Mon compte » (/account).
 * La page est affichée avec les VRAIS fichiers messages/fr.json et en.json.
 * On vérifie : les textes dans chaque langue (dont dates et nombres), l'absence de français
 * en mode anglais, l'accessibilité, et que les appels / règles existants n'ont pas changé.
 */

// ─── Doublures (seulement les dépendances externes) ──────────────────────────────────────────

const mocks = vi.hoisted(() => {
  const user = {
    user_id: 'u1',
    firstname: 'Awa',
    lastname: 'Dupont',
    email: 'awa@example.com',
    occupation: 'Teacher',
    org: 'Douala University',
    created_at: '2025-03-15T10:00:00Z',
    profile_picture: '',
  };
  return {
    user,
    auth: { user: user as any, isLoading: false, refreshUser: vi.fn() },
    router: { push: vi.fn(), replace: vi.fn() },
    toast: { error: vi.fn(), success: vi.fn() },
    getVault: vi.fn(),
    removeVault: vi.fn(),
    unpublish: vi.fn(),
    getCookie: vi.fn(),
    // Réponses réseau
    stats: { current: null as any },
    projects: { current: [] as any[] },
    profile: { current: null as any },
  };
});

vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, layoutId, ...p }: any) => <div {...p}>{children}</div> },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/services/vaultService', () => ({
  vaultService: { getVaultItems: mocks.getVault, removeFromVault: mocks.removeVault },
}));
vi.mock('@/services/authService', () => ({ authService: { getAuthToken: () => 'tok' } }));
vi.mock('@/services/documentService', () => ({ documentService: { unpublishDocument: mocks.unpublish } }));
vi.mock('@/lib/cookies', () => ({ getCookie: mocks.getCookie }));
vi.mock('@/lib/apiHelper', () => ({ getAuthHeaders: () => ({ Authorization: 'Bearer tok' }) }));

import AccountPage from '@/app/account/page';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const M = (locale: Locale) => MESSAGES[locale] as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH = /[àâçéèêëîïôûùüÿœ]|\b(mon|mes|vous|votre|voir|aucun|aucune|chargement|projets?|retirer|activité|coffre|membre|depuis|modifier|enregistrer|annuler)\b/i;
const expectNoFrench = (el: HTMLElement) => expect(el.textContent ?? '').not.toMatch(FRENCH);

const okJson = (body: unknown) => ({ ok: true, json: async () => body });

async function renderAccount(locale: Locale = 'fr') {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
        <AccountPage />
      </NextIntlClientProvider>,
    );
  });
  return view;
}

const activities = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    type: 'project',
    title: `Activity ${i + 1}`,
    description: `Something happened ${i + 1}`,
    timestamp: '2025-01-15T12:00:00Z',
  }));

const vaultItem = (over: Record<string, unknown> = {}) => ({
  id: 'v1',
  type: 'chapter',
  title: 'Intro chapter',
  source_doc_name: 'Algebra course',
  added_at: '2025-02-20T08:00:00Z',
  ...over,
});

const project = (over: Record<string, unknown> = {}) => ({
  pr_id: 'p1',
  pr_name: 'Algebra basics',
  views: 2,
  likes: 1,
  cover_image: null,
  documents: [{ doc_id: 'd1', doc_name: 'Algebra basics doc' }],
  ...over,
});

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.user = mocks.user;
  mocks.auth.isLoading = false;
  mocks.auth.refreshUser.mockResolvedValue(undefined);
  mocks.getVault.mockResolvedValue([]);
  mocks.removeVault.mockResolvedValue(undefined);
  mocks.unpublish.mockResolvedValue(undefined);
  mocks.getCookie.mockReturnValue('tok');
  mocks.stats.current = {
    totalCoursesCreated: 3,
    totalViewsOnPublishedCourses: 12345,
    totalDownloadsOnPublishedCourses: 7,
    totalLikesOnPublishedCourses: 1,
    recentActivities: [],
  };
  mocks.projects.current = [];
  mocks.profile.current = okJson({ success: true });
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith('/api/user/stats')) return okJson({ success: true, data: mocks.stats.current });
    if (url.includes('/api/users/')) return okJson({ success: true, data: { projects: mocks.projects.current } });
    if (url.endsWith('/api/user/profile')) return mocks.profile.current;
    throw new Error(`fetch inattendu : ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const longDate = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleDateString(locale, { month: 'long', year: 'numeric' });

// ─── Textes dans chaque langue ───────────────────────────────────────────────────────────────

describe('AccountPage : textes', () => {
  it.each(LOCALES)('page entièrement dans la langue demandée (%s)', async (locale) => {
    const m = M(locale).account;
    mocks.getVault.mockResolvedValue([vaultItem()]);
    mocks.stats.current.recentActivities = activities(2);
    const { container } = await renderAccount(locale);

    expect(screen.getByRole('heading', { level: 1, name: m.title })).toBeInTheDocument();
    expect(screen.getByText(m.subtitle)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.viewPublicProfile })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.tabGeneral })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(`^${m.tabPublications}`) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.edit })).toBeInTheDocument();
    for (const label of [m.fullName, m.email, m.occupation, m.organization, m.memberSince]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { name: m.recentActivity })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: m.vaultTitle })).toBeInTheDocument();
    for (const label of [m.statsTitle, m.statProjects, m.statViews, m.statDownloads, m.statLikes, m.badgeTitle, m.badgeSubtitle, m.badgeText, m.quickActions]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: m.createCourse })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.settings })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it.each(LOCALES)("« membre depuis » : date écrite dans la langue (%s)", async (locale) => {
    await renderAccount(locale);
    const expected = longDate('2025-03-15T10:00:00Z', locale);
    expect(screen.getByText(expected)).toBeInTheDocument();
    // « mars 2025 » / « March 2025 » : le mois est bien dans la langue de l'interface
    expect(expected).toMatch(locale === 'fr' ? /mars/i : /March/);
  });

  it.each(LOCALES)("« membre depuis » : la date renvoyée par l'API prime (%s)", async (locale) => {
    mocks.stats.current.createdAt = '2024-11-02T12:00:00Z';
    await renderAccount(locale);
    expect(await screen.findByText(longDate('2024-11-02T12:00:00Z', locale))).toBeInTheDocument();
  });

  it.each(LOCALES)("« membre depuis » : sans date, texte par défaut traduit (%s)", async (locale) => {
    mocks.auth.user = { ...mocks.user, created_at: undefined };
    await renderAccount(locale);
    expect(screen.getByText(M(locale).account.recently)).toBeInTheDocument();
  });

  it.each(LOCALES)('nombres écrits selon la langue (%s)', async (locale) => {
    await renderAccount(locale);
    const expected = (12345).toLocaleString(locale);
    // Testing Library remplace toute espace (dont l'espace fine insécable du français) par une espace simple
    expect(await screen.findByText(expected.replace(/\s/g, ' '))).toBeInTheDocument();
    expect(expected).toBe(locale === 'en' ? '12,345' : expected); // « 12 345 » en français, « 12,345 » en anglais
    if (locale === 'en') expect(expected).not.toMatch(/\s/);
    else expect(expected).toMatch(/^12\s345$/);
  });

  it.each(LOCALES)("écran de chargement : texte traduit et annoncé (%s)", async (locale) => {
    mocks.auth.isLoading = true;
    await renderAccount(locale);
    expect(screen.getByRole('status')).toHaveTextContent(M(locale).common.loading);
  });

  it('sans utilisateur : redirection vers la connexion, rien d\'affiché', async () => {
    mocks.auth.user = null;
    const { container } = await renderAccount('fr');
    expect(mocks.router.push).toHaveBeenCalledWith('/login');
    expect(container).toBeEmptyDOMElement();
  });
});

// ─── Activité récente ────────────────────────────────────────────────────────────────────────

describe('AccountPage : activité récente', () => {
  it.each(LOCALES)("aucune activité : message traduit (%s)", async (locale) => {
    await renderAccount(locale);
    expect(screen.getByText(M(locale).account.noActivity)).toBeInTheDocument();
  });

  it.each(LOCALES)("5 activités puis « voir plus / moins », dates dans la langue (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.stats.current.recentActivities = activities(7);
    await renderAccount(locale);

    expect(await screen.findByText('Activity 1')).toBeInTheDocument();
    expect(screen.queryByText('Activity 6')).not.toBeInTheDocument();
    expect(screen.getAllByText(new Date('2025-01-15T12:00:00Z').toLocaleDateString(locale))).toHaveLength(5);

    const more = screen.getByRole('button', { name: m.showMore });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(screen.getByText('Activity 7')).toBeInTheDocument();
    const less = screen.getByRole('button', { name: m.showLess });
    expect(less).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(less);
    expect(screen.queryByText('Activity 7')).not.toBeInTheDocument();
  });
});

// ─── Modification du profil ──────────────────────────────────────────────────────────────────

describe('AccountPage : modification du profil', () => {
  const startEditing = async (locale: Locale) => {
    await renderAccount(locale);
    fireEvent.click(screen.getByRole('button', { name: M(locale).account.edit }));
  };

  it.each(LOCALES)("formulaire : libellés reliés aux champs, saisie automatique (%s)", async (locale) => {
    const m = M(locale).account;
    await startEditing(locale);

    expect(screen.getByLabelText(m.lastName)).toHaveValue('Dupont');
    expect(screen.getByLabelText(m.lastName)).toHaveAttribute('autocomplete', 'family-name');
    expect(screen.getByLabelText(m.firstName)).toHaveValue('Awa');
    expect(screen.getByLabelText(m.firstName)).toHaveAttribute('autocomplete', 'given-name');
    expect(screen.getByLabelText(m.email)).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText(m.occupation)).toHaveAttribute('placeholder', m.occupationPlaceholder);
    expect(screen.getByLabelText(m.organization)).toHaveAttribute('placeholder', m.organizationPlaceholder);
    expect(screen.getByRole('button', { name: m.save })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: M(locale).common.cancel })).toBeInTheDocument();
  });

  it.each(LOCALES)("enregistrer : mêmes données envoyées, message de succès traduit (%s)", async (locale) => {
    const m = M(locale).account;
    await startEditing(locale);
    fireEvent.change(screen.getByLabelText(m.lastName), { target: { value: 'Martin' } });
    fireEvent.change(screen.getByLabelText(m.occupation), { target: { value: 'Trainer' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: m.save })); });

    const put = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/api/user/profile'));
    expect(put?.[1].method).toBe('PUT');
    expect(put?.[1].headers).toEqual({ Authorization: 'Bearer tok' });
    const body = put?.[1].body as FormData;
    expect(Object.fromEntries(body.entries())).toEqual({
      firstname: 'Awa',
      lastname: 'Martin',
      occupation: 'Trainer',
      org: 'Douala University',
    });
    expect(mocks.auth.refreshUser).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent(m.profileUpdated);
    // retour au mode lecture
    expect(screen.getByRole('button', { name: m.edit })).toBeInTheDocument();
  });

  it.each(LOCALES)("échec sans message de l'API : texte par défaut traduit (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.profile.current = { ok: false, json: async () => ({ success: false }) };
    await startEditing(locale);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: m.save })); });
    expect(screen.getByRole('alert')).toHaveTextContent(m.updateFailed);
    expect(mocks.auth.refreshUser).not.toHaveBeenCalled();
    // on reste en mode édition
    expect(screen.getByLabelText(m.lastName)).toBeInTheDocument();
  });

  it("échec avec un message de l'API : affiché tel quel", async () => {
    mocks.profile.current = { ok: false, json: async () => ({ success: false, message: 'Message du serveur' }) };
    await startEditing('en');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.account.save })); });
    expect(screen.getByRole('alert')).toHaveTextContent('Message du serveur');
  });

  it.each(LOCALES)("non authentifié : message traduit, aucun appel réseau d'enregistrement (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.getCookie.mockReturnValue(null);
    await startEditing(locale);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: m.save })); });
    expect(screen.getByRole('alert')).toHaveTextContent(m.notAuthenticated);
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/user/profile'))).toBe(false);
  });

  it.each(LOCALES)("annuler : retour au mode lecture sans enregistrer (%s)", async (locale) => {
    const m = M(locale).account;
    await startEditing(locale);
    fireEvent.change(screen.getByLabelText(m.lastName), { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: M(locale).common.cancel }));
    expect(screen.getByRole('button', { name: m.edit })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/user/profile'))).toBe(false);
  });

  it.each(LOCALES)("photo : champ nommé et utilisable au clavier, image > 5 Mo refusée (%s)", async (locale) => {
    const m = M(locale).account;
    await startEditing(locale);
    const input = screen.getByLabelText(m.changePhoto);
    expect(input).toHaveAttribute('type', 'file');
    expect(input).toHaveClass('sr-only');
    expect(input).not.toHaveClass('hidden');

    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grosse.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [big] } });
    expect(screen.getByRole('alert')).toHaveTextContent(m.imageTooLarge.replace('{max}', '5'));
  });

  it.each(LOCALES)("photo : aperçu avec texte alternatif traduit (%s)", async (locale) => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:photo') }));
    const m = M(locale).account;
    await startEditing(locale);
    fireEvent.change(screen.getByLabelText(m.changePhoto), { target: { files: [new File(['x'], 'moi.png', { type: 'image/png' })] } });
    expect(screen.getByRole('img', { name: m.avatarAlt })).toHaveAttribute('src', 'blob:photo');
  });
});

// ─── Publications ────────────────────────────────────────────────────────────────────────────

describe('AccountPage : publications', () => {
  const openPublications = async (locale: Locale) => {
    const view = await renderAccount(locale);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${M(locale).account.tabPublications}`) }));
    return view;
  };

  it.each(LOCALES)("onglet actif annoncé, aucun projet : texte et bouton traduits (%s)", async (locale) => {
    const m = M(locale).account;
    await openPublications(locale);
    expect(screen.getByRole('button', { name: new RegExp(`^${m.tabPublications}`) })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: m.tabGeneral })).not.toHaveAttribute('aria-current');
    expect(screen.getByText(m.managePublications)).toBeInTheDocument();
    expect(screen.getByText(m.publicationsHint)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: m.noPublished })).toBeInTheDocument();
    expect(screen.getByText(m.noPublishedHint)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: m.goToProjects }));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
  });

  it.each(LOCALES)("projet publié : boutons nommés, compteurs lus avec leur unité (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.projects.current = [project()];
    const { container } = await openPublications(locale);

    const card = (await screen.findByRole('heading', { name: 'Algebra basics' })).closest('div.group') as HTMLElement;
    // 2 vues / 2 views (pluriel), 1 like : compteurs lus avec leur unité par les lecteurs d'écran
    expect(within(card).getByText(locale === 'fr' ? '2 vues' : '2 views')).toBeInTheDocument();
    expect(within(card).getByText('1 like')).toBeInTheDocument();

    fireEvent.click(within(card).getByRole('button', { name: m.viewProject.replace('{name}', 'Algebra basics') }));
    expect(mocks.router.push).toHaveBeenCalledWith('/book-reader?docId=d1');
    expect(within(card).getByRole('button', { name: m.unpublishProject.replace('{name}', 'Algebra basics') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it("pluriel des vues : 1 vue / 2 vues, 1 view / 2 views", async () => {
    mocks.projects.current = [project({ views: 1, likes: 5 })];
    await openPublications('fr');
    expect(await screen.findByText('1 vue')).toBeInTheDocument();
    expect(screen.getByText('5 likes')).toBeInTheDocument();
  });

  it.each(LOCALES)("dépublier : fenêtre de confirmation traduite, appel du service, toast (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.projects.current = [project()];
    await openPublications(locale);
    await screen.findByRole('heading', { name: 'Algebra basics' });

    fireEvent.click(screen.getByRole('button', { name: m.unpublishProject.replace('{name}', 'Algebra basics') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(m.unpublishTitle)).toBeInTheDocument();
    expect(within(dialog).getByText(m.unpublishMessage.replace('{name}', 'Algebra basics doc'))).toBeInTheDocument();
    // « Annuler / Cancel » et « Fermer / Close » viennent du composant partagé
    expect(within(dialog).getByRole('button', { name: M(locale).common.cancel })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: M(locale).common.close })).toBeInTheDocument();

    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: m.unpublish })); });
    expect(mocks.unpublish).toHaveBeenCalledWith('d1');
    expect(mocks.toast.success).toHaveBeenCalledWith(m.unpublished);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it.each(LOCALES)("dépublier : échec sans message, texte par défaut traduit (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.unpublish.mockRejectedValue(new Error(''));
    mocks.projects.current = [project()];
    await openPublications(locale);
    await screen.findByRole('heading', { name: 'Algebra basics' });
    fireEvent.click(screen.getByRole('button', { name: m.unpublishProject.replace('{name}', 'Algebra basics') }));
    const dialog = await screen.findByRole('dialog');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: m.unpublish })); });
    expect(mocks.toast.error).toHaveBeenCalledWith(m.unpublishFailed);
  });
});

// ─── Coffre-fort ─────────────────────────────────────────────────────────────────────────────

describe('AccountPage : coffre-fort', () => {
  it.each(LOCALES)("vide : texte et lien vers la bibliothèque traduits (%s)", async (locale) => {
    const m = M(locale).account;
    await renderAccount(locale);
    expect(await screen.findByText(m.vaultEmpty)).toBeInTheDocument();
    expect(screen.getByText(m.vaultEmptyHint)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: m.goToLibrary }));
    expect(mocks.router.push).toHaveBeenCalledWith('/library');
  });

  it.each(LOCALES)("élément : source, date, type en toutes lettres (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.getVault.mockResolvedValue([vaultItem(), vaultItem({ id: 'v2', title: 'No source', source_doc_name: '', type: 'notion' })]);
    await renderAccount(locale);

    expect(await screen.findByText(m.vaultFrom.replace('{source}', 'Algebra course'))).toBeInTheDocument();
    expect(screen.getByText(m.vaultFrom.replace('{source}', m.vaultUnknownSource))).toBeInTheDocument();
    const added = m.vaultAddedOn.replace('{date}', new Date('2025-02-20T08:00:00Z').toLocaleDateString(locale));
    expect(screen.getAllByText(added)).toHaveLength(2);
    // l'abréviation « CH » est cachée aux lecteurs d'écran, le type complet est lu
    expect(screen.getByText(m.typeChapter)).toBeInTheDocument();
    expect(screen.getByText(m.typeNotion)).toBeInTheDocument();
  });

  it.each(LOCALES)("retirer : bouton nommé, toast traduit, élément supprimé (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.getVault.mockResolvedValue([vaultItem()]);
    await renderAccount(locale);
    const button = await screen.findByRole('button', { name: m.vaultRemoveItem.replace('{title}', 'Intro chapter') });
    // visible au focus clavier (sans cela il restait invisible tant qu'on ne survolait pas la carte)
    expect(button.className).toContain('focus:opacity-100');
    expect(button).toHaveAttribute('title', m.vaultRemove);

    await act(async () => { fireEvent.click(button); });
    expect(mocks.removeVault).toHaveBeenCalledWith('v1');
    expect(mocks.toast.success).toHaveBeenCalledWith(m.vaultRemoved);
    expect(screen.queryByText('Intro chapter')).not.toBeInTheDocument();
  });

  it.each(LOCALES)("retirer : échec sans message, texte par défaut traduit (%s)", async (locale) => {
    const m = M(locale).account;
    mocks.removeVault.mockRejectedValue(new Error(''));
    mocks.getVault.mockResolvedValue([vaultItem()]);
    await renderAccount(locale);
    const button = await screen.findByRole('button', { name: m.vaultRemoveItem.replace('{title}', 'Intro chapter') });
    await act(async () => { fireEvent.click(button); });
    expect(mocks.toast.error).toHaveBeenCalledWith(m.vaultRemoveFailed);
    expect(screen.getByText('Intro chapter')).toBeInTheDocument();
  });
});

// ─── Accessibilité générale ──────────────────────────────────────────────────────────────────

describe('AccountPage : accessibilité', () => {
  it("les icônes décoratives sont cachées aux lecteurs d'écran", async () => {
    const { container } = await renderAccount('fr');
    const icons = Array.from(container.querySelectorAll('svg'));
    expect(icons.length).toBeGreaterThan(5);
    const exposed = icons.filter((svg) => svg.getAttribute('aria-hidden') !== 'true');
    expect(exposed).toHaveLength(0);
  });
});
