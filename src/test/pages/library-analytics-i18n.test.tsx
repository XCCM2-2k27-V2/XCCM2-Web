import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { Suspense } from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot H de la traduction : page Bibliothèque, page « Mes Analytics » et détail d'un projet.
 * Les pages sont affichées avec les VRAIS fichiers messages/fr.json et en.json ; seuls les services,
 * le routeur, le réseau et les messages éphémères (toasts) sont remplacés.
 */

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), back: vi.fn() },
  toast: { error: vi.fn(), success: vi.fn() },
  auth: { user: null as any, isAuthenticated: false, getAuthToken: () => 'tok' },
  getPublishedDocuments: vi.fn(),
  downloadDocument: vi.fn(),
  toggleLike: vi.fn(),
}));

vi.mock('next/link', () => ({ default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router, usePathname: () => '/' }));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref: vi.fn(), inView: false }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/services/authService', () => ({ authService: { getAuthToken: () => 'tok' } }));
vi.mock('@/services/documentService', () => ({
  documentService: {
    getPublishedDocuments: mocks.getPublishedDocuments,
    downloadDocument: mocks.downloadDocument,
    toggleLike: mocks.toggleLike,
  },
}));

import LibraryPage from '@/app/library/page';
import UserAnalyticsPage from '@/app/analytics/page';
import ProjectAnalyticsPage from '@/app/analytics/project/[id]/page';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Valeurs d'un espace de noms qui existent en français et diffèrent de l'anglais : elles ne doivent jamais fuiter en mode anglais. */
const leaves = (o: any): string[] => Object.values(o).flatMap((v) => (typeof v === 'object' ? leaves(v) : [String(v)]));
const frenchOnly = (ns: 'library' | 'analytics') => {
  const enValues = leaves((en as any)[ns]);
  // Les valeurs avec paramètres ICU ({count}…) sont comparées via les tests de textes exacts, pas ici.
  return leaves((fr as any)[ns]).filter((v) => !v.includes('{') && v.length > 3 && !enValues.includes(v));
};
const allText = (root: HTMLElement) => {
  const attrs = Array.from(root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')).flatMap((el) =>
    ['aria-label', 'title', 'placeholder', 'alt'].map((a) => el.getAttribute(a) ?? ''),
  );
  return [root.textContent ?? '', ...attrs].join(' | ');
};
const expectNoFrench = (root: HTMLElement, ns: 'library' | 'analytics') => {
  const text = allText(root);
  for (const word of frenchOnly(ns)) expect(text, `« ${word} » ne doit pas apparaître en anglais`).not.toContain(word);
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
const jsonResponse = (body: unknown, ok = true, status = 200) => ({ ok, status, json: () => Promise.resolve(body) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.user = null;
  mocks.auth.isAuthenticated = false;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

// ═══ Bibliothèque ════════════════════════════════════════════════════════════════════════════

const DOC_A = {
  doc_id: 'a', doc_name: 'Algebra basics', description: 'Groups and rings', author: 'Ada Lovelace',
  category: 'Informatique', level: 'Debutant', pages: 12, downloaded: 1, consult: 5, likes: 3, isLiked: false,
  published_at: '2026-03-05T12:00:00Z',
};
const DOC_B = {
  doc_id: 'b', doc_name: 'Cell biology', description: '', author: '',
  category: 'Biology', level: undefined, pages: undefined, downloaded: 0, consult: 0, likes: 0, isLiked: true,
  published_at: '2026-04-20T12:00:00Z',
};
const CREATORS = [{ id: 'c1', name: 'Grace Hopper', role: 'Teacher', stats: { views: 10, likes: 1 } }];

/** Réseau : `/api/creators/top` renvoie les créateurs ; tout autre appel (fichier source) renvoie `sourceOk`. */
function mockNetwork(sourceOk = true) {
  const fn = vi.fn(async (url: string) => {
    if (String(url).includes('/api/creators/top')) return jsonResponse({ success: true, data: CREATORS });
    return { ok: sourceOk, blob: () => Promise.resolve(new Blob(['pdf'])) };
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe.each(LOCALES)('Bibliothèque (%s)', (locale) => {
  const l = tr(locale, 'library');
  const dateOf = (iso: string) => new Date(iso).toLocaleDateString(locale);

  beforeEach(() => {
    mocks.getPublishedDocuments.mockResolvedValue({ documents: [DOC_A, DOC_B], hasMore: false });
    mockNetwork();
  });

  it('affiche les textes de la page, les catégories traduites et laisse les catégories libres telles quelles', async () => {
    const { container } = await renderUI(locale, <LibraryPage />);
    expect(screen.getByRole('heading', { level: 1, name: l('title') })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: l('searchLabel') })).toHaveAttribute('placeholder', l('searchPlaceholder'));
    const group = screen.getByRole('group', { name: l('filterCategory') });
    for (const key of ['computerScience', 'mathematics', 'physics', 'linguistics', 'history', 'economics', 'law']) {
      expect(within(group).getByRole('button', { name: l(`categories.${key}`) })).toBeInTheDocument();
    }
    expect(within(group).getByRole('button', { name: l('allCategories') })).toHaveAttribute('aria-pressed', 'true');
    // Catégorie venant des données (non prévue) : affichée telle quelle.
    expect(within(group).getByRole('button', { name: 'Biology' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: l('filterLevel') })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: l('levels.Avance') })).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container, 'library');
  });

  it('filtre par catégorie traduite : le filtre garde la valeur d\'origine et annonce l\'état avec aria-pressed', async () => {
    await renderUI(locale, <LibraryPage />);
    const group = screen.getByRole('group', { name: l('filterCategory') });
    const cs = within(group).getByRole('button', { name: l('categories.computerScience') });
    fireEvent.click(cs);
    expect(cs).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: l('allCategories') })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Algebra basics')).toBeInTheDocument();
    expect(screen.queryByText('Cell biology')).not.toBeInTheDocument();
  });

  it('cartes (grille) : boutons nommés, statistiques lisibles, valeurs de repli traduites, dates dans la langue', async () => {
    const { container } = await renderUI(locale, <LibraryPage />);
    expect(screen.getAllByRole('button', { name: l('readCourse') })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: l('download') })).toHaveLength(2);
    // Carte A non aimée → « J'aime » ; carte B déjà aimée → « Je n'aime plus », avec aria-pressed.
    const like = screen.getByRole('button', { name: l('like') });
    expect(like).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: l('unlike') })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { name: l('bookmark') })).toHaveLength(2);
    // Statistiques annoncées avec leur libellé (texte réservé aux lecteurs d'écran).
    expect(screen.getByText(l('downloadsCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(l('viewsCount', { count: 5 }))).toBeInTheDocument();
    expect(screen.getByText(l('likesCount', { count: 3 }))).toBeInTheDocument();
    expect(screen.getByText(l('pages', { count: 12 }))).toBeInTheDocument();
    expect(screen.getByText(l('pages', { count: '?' }))).toBeInTheDocument();
    // Données manquantes de la carte B.
    expect(screen.getByText(l('noDescription'))).toBeInTheDocument();
    expect(screen.getByText(l('unknownAuthor'))).toBeInTheDocument();
    expect(screen.getByText(l('levels.NA'))).toBeInTheDocument();
    // Libellés de catégorie / niveau traduits, dates selon la langue de l'interface.
    // « Débutant » apparaît deux fois : option du filtre de niveau + badge de la carte A.
    expect(screen.getAllByText(l('levels.Debutant'))).toHaveLength(2);
    expect(screen.getByText(dateOf(DOC_A.published_at))).toBeInTheDocument();
    expect(dateOf(DOC_A.published_at)).toBe(locale === 'fr' ? '05/03/2026' : '3/5/2026');
    // Les icônes décoratives ne sont pas annoncées.
    container.querySelectorAll('svg').forEach((svg) => expect(svg).toHaveAttribute('aria-hidden', 'true'));
    if (locale === 'en') expectNoFrench(container, 'library');
  });

  it('bascule grille / liste : boutons nommés avec aria-pressed, vue liste traduite', async () => {
    const { container } = await renderUI(locale, <LibraryPage />);
    const modes = screen.getByRole('group', { name: l('viewMode') });
    const grid = within(modes).getByRole('button', { name: l('viewGrid') });
    const list = within(modes).getByRole('button', { name: l('viewList') });
    expect(grid).toHaveAttribute('aria-pressed', 'true');
    expect(list).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(list);
    expect(list).toHaveAttribute('aria-pressed', 'true');
    expect(grid).toHaveAttribute('aria-pressed', 'false');
    // Vue liste : mêmes textes traduits, y compris « téléchargements » et « j'aime » qui étaient en dur.
    expect(screen.getAllByRole('button', { name: l('read') })).toHaveLength(2);
    expect(screen.getByText(l('downloadsCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(l('likesCount', { count: 3 }))).toBeInTheDocument();
    expect(screen.getByText(l('unknownAuthor'))).toBeInTheDocument();
    expect(screen.getByText(l('levels.NA'))).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container, 'library');
  });

  it('recherche : le bouton d\'effacement est nommé et vide le champ', async () => {
    await renderUI(locale, <LibraryPage />);
    const input = screen.getByRole('textbox', { name: l('searchLabel') });
    fireEvent.change(input, { target: { value: 'algebra' } });
    expect(screen.queryByText('Cell biology')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: l('clearSearch') }));
    expect(input).toHaveValue('');
    expect(screen.getByText('Cell biology')).toBeInTheDocument();
  });

  it('« J\'aime » sans être connecté : message traduit et redirection vers la connexion', async () => {
    await renderUI(locale, <LibraryPage />);
    fireEvent.click(screen.getByRole('button', { name: l('like') }));
    expect(mocks.toast.error).toHaveBeenCalledWith(l('likeLoginRequired'));
    expect(mocks.router.push).toHaveBeenCalledWith('/login');
    expect(mocks.toggleLike).not.toHaveBeenCalled();
  });

  it('« J\'aime » connecté : mise à jour immédiate puis erreur traduite si le serveur refuse', async () => {
    mocks.auth.isAuthenticated = true;
    mocks.toggleLike.mockRejectedValue(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderUI(locale, <LibraryPage />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: l('like') }));
    });
    expect(mocks.toggleLike).toHaveBeenCalledWith('a');
    expect(mocks.toast.error).toHaveBeenCalledWith(l('likeError'));
  });

  it('téléchargement réussi : message de confirmation traduit', async () => {
    mocks.downloadDocument.mockResolvedValue({ url: 'https://files.test/a.pdf', doc_name: 'a.pdf' });
    (URL as any).createObjectURL = vi.fn(() => 'blob:x');
    (URL as any).revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await renderUI(locale, <LibraryPage />);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: l('download') })[0]);
    });
    expect(mocks.toast.success).toHaveBeenCalledWith(l('downloadDone'));
  });

  it('téléchargement en échec : l\'erreur affichée est traduite (y compris le motif)', async () => {
    mocks.downloadDocument.mockResolvedValue({ url: 'https://files.test/a.pdf', doc_name: 'a.pdf' });
    mockNetwork(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderUI(locale, <LibraryPage />);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: l('download') })[0]);
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(l('downloadError', { message: l('downloadSourceFailed') }));
  });

  it('erreur de chargement : message du serveur conservé, texte de repli traduit s\'il est vide', async () => {
    mocks.getPublishedDocuments.mockRejectedValue(new Error('Serveur indisponible'));
    const first = await renderUI(locale, <LibraryPage />);
    expect(screen.getByRole('heading', { name: l('loadError') })).toBeInTheDocument();
    expect(screen.getByText('Serveur indisponible')).toBeInTheDocument();
    first.unmount();

    mocks.getPublishedDocuments.mockRejectedValue(new Error(''));
    await renderUI(locale, <LibraryPage />);
    expect(screen.getByText(l('fetchError'))).toBeInTheDocument();
  });

  it('aucun cours : état vide traduit', async () => {
    mocks.getPublishedDocuments.mockResolvedValue({ documents: [], hasMore: false });
    await renderUI(locale, <LibraryPage />);
    expect(screen.getByRole('heading', { name: l('noCourseFound') })).toBeInTheDocument();
    expect(screen.getByText(l('noCourseFoundDesc'))).toBeInTheDocument();
  });

  it('cours sans catégorie : libellé « Non classé » traduit', async () => {
    mocks.getPublishedDocuments.mockResolvedValue({ documents: [{ ...DOC_A, category: '' }], hasMore: false });
    await renderUI(locale, <LibraryPage />);
    expect(screen.getByText(l('uncategorized'))).toBeInTheDocument();
  });

  it('meilleurs créateurs : vrais liens vers le profil, statistiques lues avec leur libellé', async () => {
    await renderUI(locale, <LibraryPage />);
    const link = screen.getByRole('link', { name: new RegExp('Grace Hopper') });
    expect(link).toHaveAttribute('href', '/profile/c1');
    expect(within(link).getByText(l('viewsCount', { count: 10 }))).toBeInTheDocument();
    expect(within(link).getByText(l('likesCount', { count: 1 }))).toBeInTheDocument();
  });
});

// ═══ Mes Analytics ═══════════════════════════════════════════════════════════════════════════

const PROJECTS = [
  { id: 'p1', name: 'Intro to Rust', category: '', stats: { documents: 2, views: 1200, downloads: 30, likes: 7, comments: 4, uniqueViews: 800 } },
  { id: 'p2', name: 'Graph theory', category: 'Maths', stats: { documents: 1, views: 10, downloads: 0, likes: 0, comments: 0, uniqueViews: 9 } },
];

describe.each(LOCALES)('Mes Analytics (%s)', (locale) => {
  const a = tr(locale, 'analytics');

  beforeEach(() => {
    mocks.auth.user = { id: 'u1' };
  });

  it('affiche titre, cartes de synthèse et tableau traduits, nombres formatés dans la langue', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ data: { projects: PROJECTS } })));
    const { container } = await renderUI(locale, <UserAnalyticsPage />);
    expect(screen.getByRole('heading', { level: 1, name: a('title') })).toBeInTheDocument();
    expect(screen.getByText(a('subtitle'))).toBeInTheDocument();
    for (const key of ['totalProjects', 'publishedDocuments', 'totalViews', 'downloads', 'likes', 'engagement']) {
      // Certains libellés (« Téléchargements », « J'aime ») sont aussi des en-têtes de colonne du tableau.
      expect(screen.getAllByText(a(`stats.${key}`)).length).toBeGreaterThan(0);
    }
    for (const key of ['project', 'views', 'downloads', 'likes', 'documents', 'actions']) {
      expect(screen.getByRole('columnheader', { name: a(`table.${key}`) })).toBeInTheDocument();
    }
    // 1210 vues au total : séparateur de milliers de la langue de l'interface.
    expect(screen.getAllByText(sameText((1210).toLocaleString(locale))).length).toBeGreaterThan(0);
    expect(screen.getByText(a('table.noCategory'))).toBeInTheDocument();
    expect(screen.getByText('Maths')).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container, 'analytics');
  });

  it('lien « Détails » : nom accessible complet avec le projet', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ data: { projects: PROJECTS } })));
    await renderUI(locale, <UserAnalyticsPage />);
    const link = screen.getByRole('link', { name: `${a('table.details')} ${a('table.detailsFor', { name: 'Intro to Rust' })}` });
    expect(link).toHaveAttribute('href', '/analytics/project/p1');
  });

  it('carte thermique : cases atteignables au clavier, nommées, détail affiché au focus', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ data: { projects: PROJECTS } })));
    const { container } = await renderUI(locale, <UserAnalyticsPage />);
    expect(screen.getByRole('heading', { name: a('heatmap.title') })).toBeInTheDocument();
    expect(screen.getByText(a('heatmap.formula'))).toBeInTheDocument();
    // score = vues + téléchargements × 2 + j'aime × 3
    const score = 1200 + 30 * 2 + 7 * 3;
    const cell = screen.getByRole('img', { name: a('heatmap.cellLabel', { name: 'Intro to Rust', score }) });
    expect(cell).toHaveAttribute('tabindex', '0');
    expect(screen.queryByText(a('counts.views', { count: 1200 }))).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.focus(cell);
    });
    expect(screen.getByText(containing(a('counts.views', { count: 1200 })))).toBeInTheDocument();
    expect(screen.getByText(containing(a('counts.downloads', { count: 30 })))).toBeInTheDocument();
    await act(async () => {
      fireEvent.blur(cell);
    });
    expect(screen.queryByText(containing(a('counts.downloads', { count: 30 })))).not.toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container, 'analytics');
  });

  it('aucun projet : message vide traduit et pas de carte thermique', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ data: { projects: [] } })));
    await renderUI(locale, <UserAnalyticsPage />);
    expect(screen.getByText(a('table.empty'))).toBeInTheDocument();
    expect(screen.queryByText(a('heatmap.title'))).not.toBeInTheDocument();
  });

  it('erreur réseau : message traduit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 500)));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderUI(locale, <UserAnalyticsPage />);
    expect(mocks.toast.error).toHaveBeenCalledWith(a('loadError'));
  });

  it('visiteur non connecté : redirigé vers la connexion', async () => {
    mocks.auth.user = null;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ data: { projects: [] } })));
    await renderUI(locale, <UserAnalyticsPage />);
    expect(mocks.router.push).toHaveBeenCalledWith('/login');
  });
});

// ═══ Détail d'un projet ══════════════════════════════════════════════════════════════════════

const ANALYTICS = {
  project: { id: 'p1', name: 'Intro to Rust', created_at: '2026-03-05T12:00:00Z', updated_at: '2026-03-06T12:00:00Z', is_published: true, category: 'Maths', description: 'Basics' },
  stats: { documents: 3, parts: 2, chapters: 9, comments: 4, views: 1200, downloads: 30, likes: 7, uniqueViews: 800 },
  topDocuments: [{ id: 'd1', name: 'Ownership', views: 1000, downloads: 20, likes: 5 }],
};

async function renderProject(locale: Locale) {
  return renderUI(locale, (
    <Suspense fallback={null}>
      <ProjectAnalyticsPage params={Promise.resolve({ id: 'p1' })} />
    </Suspense>
  ));
}

describe.each(LOCALES)('Détail d\'un projet (%s)', (locale) => {
  const a = tr(locale, 'analytics');

  beforeEach(() => {
    mocks.auth.user = { id: 'u1' };
  });

  it('affiche statut, date de création, statistiques et documents populaires traduits', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ data: ANALYTICS })));
    const { container } = await renderProject(locale);
    expect(screen.getByRole('heading', { level: 1, name: 'Intro to Rust' })).toBeInTheDocument();
    expect(screen.getByText(a('project.published'))).toBeInTheDocument();
    expect(screen.getByText(a('project.createdOn', { date: new Date(ANALYTICS.project.created_at).toLocaleDateString(locale) }))).toBeInTheDocument();
    for (const key of ['views', 'downloads', 'likes', 'comments', 'parts', 'chapters']) {
      expect(screen.getAllByText(a(`project.stats.${key}`)).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(sameText(a('project.uniqueViews', { count: 800 })))).toBeInTheDocument();
    expect(screen.getByText(sameText((1200).toLocaleString(locale)))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: a('project.back') })).toHaveAttribute('href', '/analytics');
    expect(screen.getByRole('heading', { name: a('project.topDocuments') })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: a('project.table.document') })).toBeInTheDocument();
    expect(screen.getByText('Ownership')).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container, 'analytics');
  });

  it('projet en brouillon sans document populaire : libellés traduits', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      data: { ...ANALYTICS, project: { ...ANALYTICS.project, is_published: false }, topDocuments: [] },
    })));
    await renderProject(locale);
    expect(screen.getByText(a('project.draft'))).toBeInTheDocument();
    expect(screen.getByText(a('project.noDocuments'))).toBeInTheDocument();
  });

  it('projet introuvable (404) : message traduit puis retour à la liste', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 404)));
    await renderProject(locale);
    expect(mocks.toast.error).toHaveBeenCalledWith(a('project.notFound'));
    expect(mocks.router.push).toHaveBeenCalledWith('/analytics');
    expect(screen.getByText(a('project.notFound'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: a('project.backShort') })).toHaveAttribute('href', '/analytics');
  });

  it('erreur serveur : message traduit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 500)));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderProject(locale);
    expect(mocks.toast.error).toHaveBeenCalledWith(a('loadError'));
  });
});
