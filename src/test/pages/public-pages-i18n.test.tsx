import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot F de la traduction : pages publiques (marketplace + visionneuse, communauté, créateurs, démo, profil public).
 * Les pages sont affichées avec les VRAIS fichiers messages/fr.json et en.json ; seuls les services, le routeur,
 * les animations, le réseau et les messages éphémères (toasts) sont remplacés.
 */

const mocks = vi.hoisted(() => ({
  router: { back: vi.fn(), push: vi.fn() },
  params: { userId: 'u1' } as Record<string, string>,
  toast: { error: vi.fn(), success: vi.fn() },
  autoStartTour: vi.fn(),
  getItems: vi.fn(),
  recordDownload: vi.fn(),
  addToVault: vi.fn(),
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
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router, useParams: () => mocks.params }));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/context/OnboardingContext', () => ({ useOnboarding: () => ({ autoStartTour: mocks.autoStartTour }) }));
vi.mock('@/data/tours/marketplace.tour', () => ({ marketplaceTour: { flowId: 'marketplace', steps: [] } }));
vi.mock('@/services/marketplaceService', () => ({
  marketplaceService: { getItems: mocks.getItems, recordDownload: mocks.recordDownload },
}));
vi.mock('@/services/vaultService', () => ({ vaultService: { addToVault: mocks.addToVault } }));

import MarketplacePage from '@/app/marketplace/page';
import { MarketplaceViewer } from '@/components/Marketplace/MarketplaceViewer';
import CommunityPage from '@/app/community/page';
import CreatorsPage from '@/app/creators/page';
import DemoPage from '@/app/demo/page';
import PublicProfilePage from '@/app/profile/[userId]/page';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH =
  /[àâçéèêëîïôûùüÿœ]|\b(marketplace des|rechercher|chargement|créateurs?|suivre|voir|fermer|télécharger|partie|chapitre|paragraphes?|auteur|nouveau|vues?|projets?|cours|tendance|nouveautés|suivis|démo|retour|profil|membre|publiés?|mis à jour)\b/i;
const allText = (root: HTMLElement) => {
  const attrs = Array.from(root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')).flatMap((el) =>
    ['aria-label', 'title', 'placeholder', 'alt'].map((a) => el.getAttribute(a) ?? ''),
  );
  return [root.textContent ?? '', ...attrs].join(' | ');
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
const jsonResponse = (body: unknown) => ({ json: () => Promise.resolve(body) });
const mockFetch = (body: unknown) => {
  const fn = vi.fn().mockResolvedValue(jsonResponse(body));
  vi.stubGlobal('fetch', fn);
  return fn;
};
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const allSvgHidden = (root: HTMLElement) => {
  const svgs = Array.from(root.querySelectorAll('svg'));
  expect(svgs.length).toBeGreaterThan(0);
  for (const svg of svgs) expect(svg).toHaveAttribute('aria-hidden', 'true');
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params.userId = 'u1';
});
afterEach(() => {
  vi.unstubAllGlobals();
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Marketplace
// ═══════════════════════════════════════════════════════════════════════════════════════════

const seller = { user_id: 's1', firstname: 'Awa', lastname: 'Dupont' };
const item = (over: Record<string, unknown> = {}) => ({
  id: 'i1',
  type: 'part',
  title: 'Algebra basics',
  description: 'Intro to algebra',
  content: '<p>Hello <b>world</b></p>',
  price: 0,
  tags: ['maths', 'l1', 'algebra', 'hidden-tag'],
  downloads: 3,
  rating: 4.5,
  published_at: '2025-01-01T00:00:00Z',
  seller_id: 's1',
  seller,
  ...over,
});
const ITEMS = [
  item(),
  item({ id: 'i2', type: 'notion', title: 'Prime numbers', description: undefined, rating: undefined, tags: [], seller: { ...seller, firstname: 'Bob', lastname: 'Martin' } }),
  item({ id: 'i3', type: 'chapter', title: 'Geometry', description: 'Shapes', rating: 3, tags: ['geo'] }),
];

describe.each(LOCALES)('Marketplace (%s)', (locale) => {
  const t = tr(locale, 'marketplace');
  beforeEach(() => {
    mocks.getItems.mockResolvedValue(ITEMS);
    mocks.recordDownload.mockResolvedValue(undefined);
    mocks.addToVault.mockResolvedValue(undefined);
  });

  it('affiche titre, présentation, recherche nommée et compteur', async () => {
    await renderUI(locale, <MarketplacePage />);
    expect(screen.getByRole('heading', { level: 1, name: `${t('heroTitleBefore')} ${t('heroTitleAccent')}` })).toBeInTheDocument();
    expect(screen.getByText(t('badge'))).toBeInTheDocument();
    expect(screen.getByText(t('heroSubtitle'))).toBeInTheDocument();
    const search = screen.getByRole('textbox', { name: t('searchLabel') });
    expect(search).toHaveAttribute('placeholder', t('searchPlaceholder'));
    expect(screen.getByText(t('sharedGranules'))).toBeInTheDocument();
    expect(mocks.autoStartTour).toHaveBeenCalledTimes(1);
  });

  it('les cartes montrent le type traduit, la note ou « Nouveau », la description ou son texte de remplacement', async () => {
    await renderUI(locale, <MarketplacePage />);
    expect(screen.getByText('Algebra basics')).toBeInTheDocument();
    expect(screen.getByText(t('typePart'))).toBeInTheDocument();
    expect(screen.getByText(t('typeNotion'))).toBeInTheDocument();
    expect(screen.getByText(t('typeChapter'))).toBeInTheDocument();
    expect(screen.getByText(t('ratingNew'))).toBeInTheDocument();
    expect(screen.getByText('4.5').parentElement).toHaveTextContent(`${t('ratingLabel')} 4.5`);
    expect(screen.getByText(t('noDescription'))).toBeInTheDocument();
    expect(screen.getByText('Bob Martin')).toBeInTheDocument();
    // 3 étiquettes au maximum
    expect(screen.getByText('algebra')).toBeInTheDocument();
    expect(screen.queryByText('hidden-tag')).toBeNull();
  });

  it('un type inconnu est affiché tel quel (sans clé de traduction manquante)', async () => {
    mocks.getItems.mockResolvedValue([item({ id: 'x', type: 'weird-type', title: 'Odd one' })]);
    await renderUI(locale, <MarketplacePage />);
    expect(screen.getByText('weird-type')).toBeInTheDocument();
  });

  it('filtres de type : groupe nommé, état annoncé (aria-pressed), liste filtrée', async () => {
    await renderUI(locale, <MarketplacePage />);
    const group = screen.getByRole('group', { name: t('filtersLabel') });
    const all = within(group).getByRole('button', { name: t('filterAll') });
    const parts = within(group).getByRole('button', { name: t('filterPart') });
    for (const k of ['filterChapter', 'filterParagraph', 'filterNotion']) {
      expect(within(group).getByRole('button', { name: t(k) })).toHaveAttribute('aria-pressed', 'false');
    }
    expect(all).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(parts);
    expect(parts).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Algebra basics')).toBeInTheDocument();
    expect(screen.queryByText('Prime numbers')).toBeNull();
  });

  it('la recherche filtre, et l’état vide s’affiche dans la langue', async () => {
    await renderUI(locale, <MarketplacePage />);
    fireEvent.change(screen.getByRole('textbox', { name: t('searchLabel') }), { target: { value: 'geo' } });
    expect(screen.getByText('Geometry')).toBeInTheDocument();
    expect(screen.queryByText('Algebra basics')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: t('searchLabel') }), { target: { value: 'zzz' } });
    expect(screen.getByRole('heading', { level: 3, name: t('emptyTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('emptyText'))).toBeInTheDocument();
  });

  it('le menu « Trier par » est relié à son libellé', async () => {
    await renderUI(locale, <MarketplacePage />);
    const select = screen.getByLabelText(t('sortLabel'));
    for (const k of ['sortPopular', 'sortTop', 'sortNew']) {
      expect(within(select).getByRole('option', { name: t(k) })).toBeInTheDocument();
    }
  });

  it('annonce le chargement aux lecteurs d’écran', async () => {
    let resolve!: (v: any) => void;
    mocks.getItems.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderUI(locale, <MarketplacePage />);
    expect(screen.getByRole('status')).toHaveTextContent(t('loading'));
    await act(async () => resolve([]));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('erreur : message du serveur conservé, sinon texte de la langue ; message éphémère ; « Réessayer » recharge', async () => {
    mocks.getItems.mockRejectedValueOnce(new Error('Server says no'));
    await renderUI(locale, <MarketplacePage />);
    expect(screen.getByRole('alert')).toHaveTextContent(t('errorTitle'));
    expect(screen.getByRole('alert')).toHaveTextContent('Server says no');
    expect(mocks.toast.error).toHaveBeenCalledWith(t('loadFailed'));

    mocks.getItems.mockResolvedValueOnce(ITEMS);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('retry') }));
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Algebra basics')).toBeInTheDocument();
    expect(mocks.getItems).toHaveBeenCalledTimes(2);
  });

  it('erreur sans message du serveur → texte de remplacement dans la langue', async () => {
    mocks.getItems.mockRejectedValueOnce(new Error(''));
    await renderUI(locale, <MarketplacePage />);
    expect(screen.getByRole('alert')).toHaveTextContent(t('errorFallback'));
  });

  it('ajout au coffre-fort : bouton nommé, enregistrement du téléchargement puis ajout, message de succès', async () => {
    await renderUI(locale, <MarketplacePage />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('addToVault', { title: 'Algebra basics' }) }));
    });
    expect(mocks.recordDownload).toHaveBeenCalledWith('i1');
    expect(mocks.addToVault).toHaveBeenCalledWith({
      type: 'part',
      title: 'Algebra basics',
      original_id: 'i1',
      content: '<p>Hello <b>world</b></p>',
      source_doc_name: 'Marketplace - Awa Dupont',
    });
    expect(mocks.toast.success).toHaveBeenCalledWith(t('added'));
  });

  it('un échec de téléchargement affiche le message de la langue', async () => {
    mocks.recordDownload.mockRejectedValue(new Error('boom'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderUI(locale, <MarketplacePage />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('addToVault', { title: 'Geometry' }) }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('downloadFailed'));
    expect(mocks.addToVault).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('« Voir » ouvre une fenêtre nommée par le titre, avec le contenu, l’auteur et un type traduit', async () => {
    await renderUI(locale, <MarketplacePage />);
    fireEvent.click(screen.getByRole('button', { name: t('viewLabel', { title: 'Algebra basics' }) }));
    const dialog = screen.getByRole('dialog', { name: 'Algebra basics' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('world')).toBeInTheDocument();
    expect(within(dialog).getByText(t('author'))).toBeInTheDocument();
    expect(within(dialog).getByText('Awa Dupont')).toBeInTheDocument();
    expect(within(dialog).getByText(t('typePart'))).toBeInTheDocument();
  });

  it('la fenêtre se ferme par la croix nommée, « Fermer », Échap et un clic sur le fond', async () => {
    await renderUI(locale, <MarketplacePage />);
    const open = () => fireEvent.click(screen.getByRole('button', { name: t('viewLabel', { title: 'Algebra basics' }) }));

    open();
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: t('close') })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: t('close') })[1]);
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(screen.queryByRole('dialog')).toBeNull();

    open();
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('« Télécharger » de la fenêtre ajoute au coffre-fort', async () => {
    await renderUI(locale, <MarketplacePage />);
    fireEvent.click(screen.getByRole('button', { name: t('viewLabel', { title: 'Geometry' }) }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('download') }));
    });
    expect(mocks.addToVault).toHaveBeenCalledWith(expect.objectContaining({ original_id: 'i3' }));
    expect(mocks.toast.success).toHaveBeenCalledWith(t('added'));
  });

  it('ne laisse aucun texte de l’autre langue (page et fenêtre) et masque les icônes décoratives', async () => {
    const { container } = await renderUI(locale, <MarketplacePage />);
    fireEvent.click(screen.getByRole('button', { name: t('viewLabel', { title: 'Geometry' }) }));
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    else expect(text).toMatch(/Le Marketplace des/);
    allSvgHidden(container);
  });
});

describe.each(LOCALES)('Visionneuse du marketplace (%s)', (locale) => {
  const t = tr(locale, 'marketplace.viewer');
  const show = (type: any, content: any) => renderUI(locale, <MarketplaceViewer type={type} content={content} />);

  it('partie : titre, introduction et nombre de paragraphes accordé (1 / plusieurs / 0)', async () => {
    await show('part', {
      part_title: 'Intro',
      part_intro: 'About',
      chapters: [
        { chapter_title: 'One', paragraphs: [{}] },
        { chapter_title: 'Two', paragraphs: [{}, {}] },
        { chapter_title: 'Three' },
      ],
    });
    expect(screen.getByRole('heading', { level: 3, name: t('part', { title: 'Intro' }) })).toBeInTheDocument();
    expect(screen.getByText('About')).toBeInTheDocument();
    expect(screen.getByText(t('paragraphsCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('paragraphsCount', { count: 2 }))).toBeInTheDocument();
    expect(screen.getByText(t('paragraphsCount', { count: 0 }))).toBeInTheDocument();
  });

  it('chapitre, paragraphe et notion : titre traduit et contenu', async () => {
    const { unmount } = await show('chapter', { chapter_title: 'Ch', paragraphs: [{ para_name: 'P1', notions: [{ notion_name: 'N1' }] }] });
    expect(screen.getByRole('heading', { name: t('chapter', { title: 'Ch' }) })).toBeInTheDocument();
    expect(screen.getByText('P1')).toBeInTheDocument();
    expect(screen.getByText('N1')).toBeInTheDocument();
    unmount();

    const second = await show('paragraph', { para_name: 'Para', notions: [{ notion_name: 'N2', notion_content: '<i>text</i>' }] });
    expect(screen.getByRole('heading', { name: t('paragraph', { title: 'Para' }) })).toBeInTheDocument();
    expect(screen.getByText('text')).toBeInTheDocument();
    second.unmount();

    await show('notion', { notion_name: 'Nn', notion_content: '<p>Body</p>' });
    expect(screen.getByRole('heading', { name: t('notion', { title: 'Nn' }) })).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
  });

  it('sans titre → libellé « Sans titre / Untitled » ; contenu JSON en chaîne analysé ; contenu vide signalé', async () => {
    const first = await show('notion', JSON.stringify({ notion_content: '<p>x</p>' }));
    expect(screen.getByRole('heading', { name: t('notion', { title: t('untitled') }) })).toBeInTheDocument();
    first.unmount();

    await show('chapter', null);
    expect(screen.getByText(t('empty'))).toBeInTheDocument();
  });

  it('du HTML brut est affiché tel quel ; aucun texte de l’autre langue ; icônes masquées', async () => {
    const first = await show('part', '<p>Raw html</p>');
    expect(screen.getByText('Raw html')).toBeInTheDocument();
    first.unmount();

    const { container } = await show('part', { part_title: 'T', chapters: [{ chapter_title: 'C', paragraphs: [] }] });
    if (locale === 'en') expect(allText(container)).not.toMatch(FRENCH);
    allSvgHidden(container);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Communauté
// ═══════════════════════════════════════════════════════════════════════════════════════════

const post = (over: Record<string, unknown> = {}) => ({
  id: 1,
  title: 'Contract law notes',
  description: 'Short description',
  image: '/img/1.png',
  category: 'Law',
  author: 'Jane Roe',
  authorRole: 'Teacher',
  likes: 5,
  comments: 2,
  views: 1,
  updated_at: ago(5 * 60_000 + 5_000),
  ...over,
});

describe.each(LOCALES)('Communauté (%s)', (locale) => {
  const t = tr(locale, 'community');

  it('en-tête, onglets (groupe nommé, aria-pressed) et recherche nommée', async () => {
    mockFetch({ success: true, data: [] });
    await renderUI(locale, <CommunityPage />);
    expect(screen.getByRole('heading', { level: 1, name: t('title') })).toBeInTheDocument();
    expect(screen.getByText(t('subtitle'))).toBeInTheDocument();
    const group = screen.getByRole('group', { name: t('tabsLabel') });
    const trending = within(group).getByRole('button', { name: t('tabTrending') });
    const recent = within(group).getByRole('button', { name: t('tabRecent') });
    expect(trending).toHaveAttribute('aria-pressed', 'true');
    expect(recent).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(recent);
    expect(recent).toHaveAttribute('aria-pressed', 'true');
    expect(trending).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('textbox', { name: t('searchTitle') })).toHaveAttribute('placeholder', t('searchPlaceholder'));
    expect(screen.getByRole('button', { name: t('loadMore') })).toBeInTheDocument();
  });

  it('colonne latérale : sujets du moment traduits, créateurs, lien et boutons « Suivre »', async () => {
    mockFetch({ success: true, data: [] });
    await renderUI(locale, <CommunityPage />);
    for (const k of ['topicAi', 'topicLaw', 'topicMedicine', 'topicDesign', 'topicCode', 'topicMarketing']) {
      expect(screen.getByText(t(k))).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { level: 3, name: t('topicsTitle') })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('seeAll') })).toHaveAttribute('href', '/creators');
    expect(screen.getAllByRole('button', { name: t('follow') })).toHaveLength(3);
  });

  it('publications : boutons nommés (j’aime, commentaires, partage), vues annoncées avec pluriel, image décrite', async () => {
    mockFetch({ success: true, data: [post(), post({ id: 2, title: 'Second', views: 12, likes: 8 })] });
    await renderUI(locale, <CommunityPage />);
    expect(screen.getByRole('button', { name: t('likes', { count: 5 }) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('likes', { count: 8 }) })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: t('comments', { count: 2 }) })).toHaveLength(2);
    expect(screen.getByRole('button', { name: t('share', { title: 'Contract law notes' }) })).toBeInTheDocument();
    expect(screen.getByText(t('views', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('views', { count: 12 }))).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Contract law notes' })).toHaveAttribute('src', '/img/1.png');
    expect(screen.getAllByText('Jane Roe')).toHaveLength(2);
  });

  it('âge d’une publication : à l’instant, minutes, heures, jours, puis date dans la langue', async () => {
    mockFetch({
      success: true,
      data: [
        post({ id: 1, title: 'A', updated_at: ago(10_000) }),
        post({ id: 2, title: 'B', updated_at: ago(7 * 60_000 + 5_000) }),
        post({ id: 3, title: 'C', updated_at: ago(3 * 3_600_000 + 5_000) }),
        post({ id: 4, title: 'D', updated_at: ago(2 * 86_400_000 + 5_000) }),
        post({ id: 5, title: 'E', updated_at: '2025-03-15T12:00:00Z' }),
      ],
    });
    await renderUI(locale, <CommunityPage />);
    const text = document.body.textContent ?? '';
    for (const expected of [
      t('justNow'),
      t('minutes', { count: 7 }),
      t('hours', { count: 3 }),
      t('days', { count: 2 }),
      new Date('2025-03-15T12:00:00Z').toLocaleDateString(locale),
    ]) {
      expect(text).toContain(`Teacher • ${expected}`);
    }
  });

  it('la date ancienne suit la langue (mois/jour en anglais, jour/mois en français)', async () => {
    mockFetch({ success: true, data: [post({ updated_at: '2025-03-15T12:00:00Z' })] });
    await renderUI(locale, <CommunityPage />);
    expect(document.body.textContent).toContain(locale === 'fr' ? '15/03/2025' : '3/15/2025');
  });

  it('un échec réseau laisse la page affichée (sans publication) et ne la casse pas', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderUI(locale, <CommunityPage />);
    expect(screen.getByRole('heading', { level: 1, name: t('title') })).toBeInTheDocument();
    spy.mockRestore();
  });

  it('ne laisse aucun texte de l’autre langue ; icônes masquées', async () => {
    mockFetch({ success: true, data: [post()] });
    const { container } = await renderUI(locale, <CommunityPage />);
    if (locale === 'en') expect(allText(container)).not.toMatch(FRENCH);
    allSvgHidden(container);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Créateurs
// ═══════════════════════════════════════════════════════════════════════════════════════════

const creator = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Awa Dupont',
  role: 'Professor',
  stats: { likes: 10, projects: 4, views: 99 },
  ...over,
});

describe.each(LOCALES)('Créateurs (%s)', (locale) => {
  const t = tr(locale, 'creators');

  it('annonce la recherche en cours (role="status")', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})));
    await renderUI(locale, <CreatorsPage />);
    expect(screen.getByRole('status')).toHaveTextContent(t('loading'));
  });

  it('présentation, cartes classées avec rang annoncé, statistiques et bouton « Suivre » nommé', async () => {
    mockFetch({ success: true, data: [creator(), creator({ id: 'c2', name: 'Bob Martin', profile_picture: '/p.png', stats: undefined })] });
    await renderUI(locale, <CreatorsPage />);
    expect(screen.getByRole('heading', { level: 1, name: t('title') })).toBeInTheDocument();
    expect(screen.getByText(t('subtitle'))).toBeInTheDocument();
    expect(screen.getByText(t('rank', { rank: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('rank', { rank: 2 }))).toBeInTheDocument();
    expect(screen.getAllByText(t('bio'))).toHaveLength(2);
    expect(screen.getAllByText(t('badge'))).toHaveLength(2);
    expect(screen.getAllByText(t('likes'))).toHaveLength(2);
    expect(screen.getAllByText(t('projects'))).toHaveLength(2);
    expect(screen.getAllByText(t('views'))).toHaveLength(2);
    expect(screen.getByText('99')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('followLabel', { name: 'Awa Dupont' }) })).toHaveTextContent(t('follow'));
    expect(screen.getByRole('img', { name: 'Bob Martin' })).toBeInTheDocument();
  });

  it('un échec réseau affiche la page sans créateur (pas de plantage)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderUI(locale, <CreatorsPage />);
    expect(screen.getByRole('heading', { level: 1, name: t('title') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('follow') })).toBeNull();
    spy.mockRestore();
  });

  it('ne laisse aucun texte de l’autre langue ; icônes masquées', async () => {
    mockFetch({ success: true, data: [creator()] });
    const { container } = await renderUI(locale, <CreatorsPage />);
    if (locale === 'en') expect(allText(container)).not.toMatch(FRENCH);
    allSvgHidden(container);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Démo
// ═══════════════════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Démo (%s)', (locale) => {
  const t = tr(locale, 'demo');

  it('en-tête, titre en trois parties, liens et sous-titre', async () => {
    await renderUI(locale, <DemoPage />);
    expect(screen.getByText(t('brand'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('back') })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: t('cta') })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('heading', { level: 1, name: `${t('heroBefore')} ${t('heroAccent')} ${t('heroAfter')}` })).toBeInTheDocument();
    expect(screen.getByText(t('subtitle'))).toBeInTheDocument();
  });

  it('étapes : vrais boutons (clavier), état annoncé, aperçu décrit et mis à jour au clic', async () => {
    await renderUI(locale, <DemoPage />);
    const group = screen.getByRole('group', { name: t('stepsLabel') });
    const steps = within(group).getAllByRole('button');
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveTextContent(t('step1Title'));
    expect(steps[0]).toHaveTextContent(t('step1Desc'));
    expect(steps[0]).toHaveAttribute('aria-pressed', 'true');
    expect(steps[1]).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('img', { name: t('previewAlt', { step: 1, title: t('step1Title') }) })).toBeInTheDocument();

    fireEvent.click(steps[2]);
    expect(steps[2]).toHaveAttribute('aria-pressed', 'true');
    expect(steps[0]).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('img', { name: t('previewAlt', { step: 3, title: t('step3Title') }) })).toBeInTheDocument();
  });

  it('bouton de lecture nommé, appareils traduits, bulle décorative masquée', async () => {
    const { container } = await renderUI(locale, <DemoPage />);
    expect(screen.getByRole('button', { name: t('play') })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: t('availableTitle') })).toBeInTheDocument();
    for (const k of ['deviceDesktop', 'deviceLaptop', 'deviceTablet', 'deviceMobile']) {
      expect(screen.getByText(t(k))).toBeInTheDocument();
    }
    const bubble = screen.getByText(t('exportDone')).closest('[aria-hidden="true"]');
    expect(bubble).not.toBeNull();
    allSvgHidden(container);
  });

  it('ne laisse aucun texte de l’autre langue', async () => {
    const { container } = await renderUI(locale, <DemoPage />);
    if (locale === 'en') expect(allText(container)).not.toMatch(FRENCH);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Profil public
// ═══════════════════════════════════════════════════════════════════════════════════════════

const profile = (over: Record<string, unknown> = {}) => ({
  success: true,
  data: {
    user: { firstname: 'Awa', lastname: 'Dupont', occupation: 'Teacher', org: 'University X', memberSince: '2025-03-15T12:00:00Z' },
    stats: { totalProjects: 2, totalViews: 30, totalLikes: 7 },
    projects: [
      { pr_id: 'p1', pr_name: 'Algebra', category: 'Maths', description: 'Intro', is_published: true, views: 1, likes: 5, updated_at: '2025-04-20T12:00:00Z', documents: [{ doc_id: 'd1' }] },
      { pr_id: 'p2', pr_name: 'Geometry', is_published: false, views: 12, likes: 1, updated_at: '2025-04-21T12:00:00Z' },
    ],
    ...over,
  },
});

describe.each(LOCALES)('Profil public (%s)', (locale) => {
  const t = tr(locale, 'publicProfile');
  const tcommon = tr(locale, 'common');
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale);

  it('interroge l’API avec l’identifiant et annonce le chargement', async () => {
    const fetchFn = vi.fn().mockReturnValue(new Promise(() => {}));
    vi.stubGlobal('fetch', fetchFn);
    await renderUI(locale, <PublicProfilePage />);
    expect(screen.getByRole('status')).toHaveTextContent(t('loading'));
    expect(fetchFn.mock.calls[0][0]).toMatch(/\/api\/users\/u1$/);
  });

  it('affiche l’identité, « membre depuis » (date dans la langue), l’organisation et les statistiques', async () => {
    mockFetch(profile());
    await renderUI(locale, <PublicProfilePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Awa Dupont' })).toBeInTheDocument();
    expect(screen.getByText('Teacher')).toBeInTheDocument();
    expect(screen.getByText(t('memberSince', { date: fmtDate('2025-03-15T12:00:00Z') }))).toBeInTheDocument();
    expect(screen.getByRole('img', { name: t('organization', { org: 'University X' }) })).toBeInTheDocument();
    expect(screen.getByText('30').nextElementSibling).toHaveTextContent(t('statViews'));
    expect(screen.getByText('2').nextElementSibling).toHaveTextContent(t('statProjects'));
    expect(screen.getByText('7').nextElementSibling).toHaveTextContent(t('statLikes'));
  });

  it('la date « membre depuis » suit la langue', async () => {
    mockFetch(profile());
    await renderUI(locale, <PublicProfilePage />);
    expect(document.body.textContent).toContain(locale === 'fr' ? '15/03/2025' : '3/15/2025');
  });

  it('cours publiés : catégorie par défaut, description de remplacement, badge « publié », vues/j’aime annoncés, date de mise à jour', async () => {
    mockFetch(profile());
    await renderUI(locale, <PublicProfilePage />);
    expect(screen.getByRole('heading', { level: 2, name: t('publishedTitle') })).toBeInTheDocument();
    expect(screen.getByText('Maths')).toBeInTheDocument();
    expect(screen.getByText(t('general'))).toBeInTheDocument();
    expect(screen.getByText('Intro')).toBeInTheDocument();
    expect(screen.getByText(t('noDescription'))).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: t('published') })).toHaveLength(1);
    expect(screen.getByText(t('views', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('views', { count: 12 }))).toBeInTheDocument();
    expect(screen.getByText(t('likes', { count: 5 }))).toBeInTheDocument();
    expect(screen.getByText(t('likes', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('updatedOn', { date: fmtDate('2025-04-20T12:00:00Z') }))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Algebra' })).toHaveAttribute('href', '/book-reader?docId=d1');
  });

  it('aucun cours publié → message dédié', async () => {
    mockFetch(profile({ projects: [] }));
    await renderUI(locale, <PublicProfilePage />);
    expect(screen.getByText(t('noCourses'))).toBeInTheDocument();
  });

  it('profil introuvable (serveur sans message) : texte de la langue et bouton « Retour » qui revient en arrière', async () => {
    mockFetch({ success: false });
    await renderUI(locale, <PublicProfilePage />);
    expect(screen.getByRole('heading', { level: 1, name: t('notFoundTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('loadFailed'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: tcommon('back') }));
    expect(mocks.router.back).toHaveBeenCalledTimes(1);
  });

  it('le message du serveur est conservé quand il existe', async () => {
    mockFetch({ success: false, message: 'Profile is private' });
    await renderUI(locale, <PublicProfilePage />);
    expect(screen.getByText('Profile is private')).toBeInTheDocument();
  });

  it('un échec réseau affiche le message d’erreur de la langue', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await renderUI(locale, <PublicProfilePage />);
    expect(screen.getByText(t('loadError'))).toBeInTheDocument();
    spy.mockRestore();
  });

  it('ne laisse aucun texte de l’autre langue ; icônes masquées', async () => {
    mockFetch(profile());
    const { container } = await renderUI(locale, <PublicProfilePage />);
    if (locale === 'en') expect(allText(container)).not.toMatch(FRENCH);
    allSvgHidden(container);
  });
});
