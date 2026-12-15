import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within, waitFor } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot D de la traduction : page « Bibliothèque de templates » (/templates).
 * La page est affichée avec les VRAIS fichiers messages/fr.json et en.json.
 * Point important : les filtres (catégorie, niveau) reposent désormais sur des identifiants stables
 * et non sur des mots français : ils doivent donner les mêmes résultats dans les deux langues.
 */

// ─── Doublures (seulement les dépendances externes) ──────────────────────────────────────────

const mocks = vi.hoisted(() => ({
  auth: { user: { user_id: 'u1' } as any, isAuthenticated: true, isLoading: false },
  router: { push: vi.fn(), replace: vi.fn() },
  toast: { error: vi.fn(), success: vi.fn() },
  createProject: vi.fn(),
  createPart: vi.fn(),
  createChapter: vi.fn(),
  createParagraph: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/services/projectService', () => ({ projectService: { createProject: mocks.createProject } }));
vi.mock('@/services/structureService', () => ({
  structureService: {
    createPart: mocks.createPart,
    createChapter: mocks.createChapter,
    createParagraph: mocks.createParagraph,
  },
}));

import TemplatesPage from '@/app/templates/page';
import { TEMPLATE_DATA, getTemplateStructure } from '@/app/templates/TemplateData';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;

const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH =
  /[àâçéèêëîïôûùüÿœ]|\b(bibliothèque|rechercher|catégories|niveau|utiliser|parties|chapitres|utilisé|par|trouvés?|aucun|créer|cours|tous|informatique|médecine|mathématiques|langues|musique|débutant|intermédiaire|avancé)\b/i;

const allText = (root: HTMLElement) => {
  const attrs = Array.from(root.querySelectorAll('[aria-label],[title],[placeholder]')).flatMap((el) =>
    ['aria-label', 'title', 'placeholder'].map((a) => el.getAttribute(a) ?? ''),
  );
  return [root.textContent ?? '', ...attrs].join(' | ');
};

async function renderPage(locale: Locale = 'fr') {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
        <TemplatesPage />
      </NextIntlClientProvider>,
    );
  });
  return view;
}

const SLUGS = ['university', 'tutorial', 'professional', 'math', 'language', 'science', 'creative', 'medicine', 'express'];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.isAuthenticated = true;
  mocks.auth.isLoading = false;
  mocks.createProject.mockImplementation(async ({ pr_name }: any) => ({ pr_id: 'new', pr_name }));
  mocks.createPart.mockResolvedValue({});
  mocks.createChapter.mockResolvedValue({});
  mocks.createParagraph.mockResolvedValue({});
});

// ─── Textes dans chaque langue ───────────────────────────────────────────────────────────────

describe.each(LOCALES)('Page Templates — textes (%s)', (locale) => {
  const t = tr(locale, 'templatesPage');
  const catalog = tr(locale, 'templateCatalog');

  it('affiche le titre, l’introduction et la recherche avec un nom accessible', async () => {
    await renderPage(locale);
    expect(screen.getByRole('heading', { level: 1, name: t('heroTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('heroSubtitle'))).toBeInTheDocument();
    const search = screen.getByRole('textbox', { name: t('searchLabel') });
    expect(search).toHaveAttribute('placeholder', t('searchPlaceholder'));
  });

  it('affiche les 9 modèles avec leur nom, description, niveau et catégorie dans la langue', async () => {
    await renderPage(locale);
    for (const slug of SLUGS) {
      expect(screen.getByRole('heading', { level: 3, name: catalog(`items.${slug}.name`) })).toBeInTheDocument();
      expect(screen.getByText(catalog(`items.${slug}.description`))).toBeInTheDocument();
    }
    expect(screen.getAllByText(catalog('difficulty.beginner'))).not.toHaveLength(0);
    expect(screen.getAllByText(t('statParts'))).toHaveLength(9);
    expect(screen.getAllByText(t('statChapters'))).toHaveLength(9);
    expect(screen.getAllByText(t('statUsed'))).toHaveLength(9);
    expect(screen.getAllByText(t('by', { author: 'XCCM2 Team' }))).toHaveLength(9);
  });

  it('annonce le nombre de résultats avec le pluriel de la langue', async () => {
    await renderPage(locale);
    expect(screen.getByRole('status')).toHaveTextContent(`9 ${t('resultCount', { count: 9 })}`);
  });

  it('donne un nom accessible à chaque bouton « Utiliser » et « Aperçu »', async () => {
    await renderPage(locale);
    for (const slug of SLUGS) {
      const name = catalog(`items.${slug}.name`);
      expect(screen.getByRole('button', { name: t('useTemplate', { name }) })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: t('preview', { name }) })).toBeInTheDocument();
    }
  });

  it('annonce la note de chaque modèle aux lecteurs d’écran', async () => {
    await renderPage(locale);
    // deux modèles ont la note 4.8 (université, langues)
    expect(screen.getAllByText(t('ratingLabel', { rating: 4.8 }))).toHaveLength(2);
  });

  it('affiche le bandeau d’appel à l’action et mène à la création libre', async () => {
    await renderPage(locale);
    expect(screen.getByRole('heading', { level: 3, name: t('ctaTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('ctaText'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('ctaButton') }));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
  });

  it('ne laisse aucun texte de l’autre langue (aucun français en anglais)', async () => {
    const { container } = await renderPage(locale);
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    else expect(text).toMatch(/Bibliothèque de Templates/);
  });

  it('toutes les icônes décoratives sont masquées aux lecteurs d’écran', async () => {
    const { container } = await renderPage(locale);
    const svgs = Array.from(container.querySelectorAll('svg'));
    expect(svgs.length).toBeGreaterThan(20);
    for (const svg of svgs) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});

// ─── Filtres ─────────────────────────────────────────────────────────────────────────────────

describe.each(LOCALES)('Page Templates — filtres (%s)', (locale) => {
  const t = tr(locale, 'templatesPage');
  const catalog = tr(locale, 'templateCatalog');

  const category = (slug: string) =>
    within(screen.getByRole('group', { name: t('categoriesLabel') })).getByRole('button', { name: catalog(`category.${slug}`) });
  const level = (slug: string) =>
    within(screen.getByRole('group', { name: t('difficultyLabel') })).getByRole('button', {
      name: slug === 'all' ? catalog('category.all') : catalog(`difficulty.${slug}`),
    });
  const shownNames = () =>
    SLUGS.filter((s) => screen.queryByRole('heading', { level: 3, name: catalog(`items.${s}.name`) }));

  it('expose les catégories et niveaux comme groupes de boutons à bascule (aria-pressed)', async () => {
    await renderPage(locale);
    const cats = within(screen.getByRole('group', { name: t('categoriesLabel') })).getAllByRole('button');
    expect(cats).toHaveLength(9);
    expect(category('all')).toHaveAttribute('aria-pressed', 'true');
    expect(category('math')).toHaveAttribute('aria-pressed', 'false');
    expect(within(screen.getByRole('group', { name: t('difficultyLabel') })).getAllByRole('button')).toHaveLength(4);

    fireEvent.click(category('math'));
    expect(category('math')).toHaveAttribute('aria-pressed', 'true');
    expect(category('all')).toHaveAttribute('aria-pressed', 'false');
  });

  it('filtrer par catégorie garde les bons modèles (identique dans les deux langues)', async () => {
    await renderPage(locale);
    fireEvent.click(category('computing'));
    expect(shownNames()).toEqual(['university', 'tutorial', 'express']);
    expect(screen.getByRole('status')).toHaveTextContent(`3 ${t('resultCount', { count: 3 })}`);

    fireEvent.click(category('medicine'));
    expect(shownNames()).toEqual(['medicine']);
    expect(screen.getByRole('status')).toHaveTextContent(`1 ${t('resultCount', { count: 1 })}`);
  });

  it('filtrer par niveau garde les bons modèles (identique dans les deux langues)', async () => {
    await renderPage(locale);
    fireEvent.click(level('advanced'));
    expect(shownNames()).toEqual(['math', 'medicine']);
    fireEvent.click(level('beginner'));
    expect(shownNames()).toEqual(['tutorial', 'language', 'creative', 'express']);
    fireEvent.click(level('all'));
    expect(shownNames()).toEqual(SLUGS);
  });

  it('combine catégorie et niveau', async () => {
    await renderPage(locale);
    fireEvent.click(category('computing'));
    fireEvent.click(level('beginner'));
    expect(shownNames()).toEqual(['tutorial', 'express']);
  });

  it('la recherche porte sur le nom ET la description affichés (sans tenir compte des majuscules)', async () => {
    await renderPage(locale);
    const search = screen.getByRole('textbox', { name: t('searchLabel') });
    const word = locale === 'fr' ? 'TUTORIEL' : 'TUTORIAL';
    fireEvent.change(search, { target: { value: word } });
    expect(shownNames()).toEqual(['tutorial']);

    // un mot qui n'apparaît que dans une description
    fireEvent.change(search, { target: { value: locale === 'fr' ? 'anatomie' : 'anatomy' } });
    expect(shownNames()).toEqual(['medicine']);
  });

  it('un mot de l’autre langue ne trouve rien (la recherche suit la langue affichée)', async () => {
    await renderPage(locale);
    fireEvent.change(screen.getByRole('textbox', { name: t('searchLabel') }), {
      target: { value: locale === 'fr' ? 'university' : 'universitaire' },
    });
    expect(shownNames()).toEqual([]);
  });

  it('affiche « aucun template » et un compte à zéro quand rien ne correspond', async () => {
    await renderPage(locale);
    fireEvent.change(screen.getByRole('textbox', { name: t('searchLabel') }), { target: { value: 'zzzz' } });
    expect(screen.getByRole('heading', { level: 3, name: t('noResultsTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('noResultsHint'))).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(`0 ${t('resultCount', { count: 0 })}`);
    expect(screen.queryAllByRole('button', { name: /./ }).filter((b) => b.hasAttribute('aria-busy'))).toHaveLength(0);
  });
});

// ─── Création à partir d'un modèle ───────────────────────────────────────────────────────────

describe.each(LOCALES)('Page Templates — utiliser un modèle (%s)', (locale) => {
  const t = tr(locale, 'templatesPage');
  const catalog = tr(locale, 'templateCatalog');

  const use = async (slug: string) => {
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('useTemplate', { name: catalog(`items.${slug}.name`) }) }));
    });
  };

  it('crée le projet avec le nom du modèle dans la langue puis construit sa structure', async () => {
    await use('university');
    const name = catalog('items.university.name');
    expect(mocks.createProject).toHaveBeenCalledWith({ pr_name: expect.stringMatching(new RegExp(`^${name} \\d+$`)) });
    expect(mocks.createPart).toHaveBeenCalledTimes(TEMPLATE_DATA[1].parts.length);
    expect(mocks.toast.success).toHaveBeenCalledWith(t('created'));
    expect(mocks.router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/edit\?projectName=/));
  });

  it('conserve l’identifiant d’origine de chaque modèle (le choix de la structure n’a pas changé)', async () => {
    // « Apprentissage des langues » porte l'identifiant 5, qui pointe vers TEMPLATE_DATA[5].
    // NB : TEMPLATE_DATA[5] est en réalité le « Guide utilisateur XCCM2 » (écart déjà présent avant ce lot,
    // signalé dans la PR) ; ce test vérifie seulement que la traduction n'a rien changé à ce choix.
    await use('language');
    expect(mocks.createProject).toHaveBeenCalledWith({
      pr_name: expect.stringMatching(new RegExp(`^${catalog('items.language.name')} \\d+$`)),
    });
    expect(mocks.createPart).toHaveBeenCalledTimes(TEMPLATE_DATA[5].parts.length);
    expect(mocks.createPart).toHaveBeenCalledWith(
      expect.any(String),
      // Le projet reçoit la structure dans la langue de l'utilisateur.
      expect.objectContaining({ part_title: getTemplateStructure(5, locale).parts[0].title }),
    );
  });

  it('un échec affiche le message de la langue avec le détail', async () => {
    mocks.createProject.mockRejectedValue(new Error('boom'));
    await use('university');
    expect(mocks.toast.error).toHaveBeenCalledWith(t('failed', { message: 'boom' }));
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it('un échec sans détail affiche « erreur inconnue » dans la langue', async () => {
    mocks.createProject.mockRejectedValue({});
    await use('university');
    expect(mocks.toast.error).toHaveBeenCalledWith(t('failed', { message: t('unknownError') }));
  });

  it('pendant la création, le bouton est occupé (nom « Création… ») et les autres sont désactivés', async () => {
    let resolve!: (v: any) => void;
    mocks.createProject.mockReturnValue(new Promise((r) => (resolve = r)));
    await use('university');

    const busy = screen.getByRole('button', { name: t('creating') });
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy).toBeDisabled();
    const others = screen.getAllByRole('button', { name: /./ }).filter((b) => b.hasAttribute('aria-busy') && b !== busy);
    expect(others).toHaveLength(8);
    for (const other of others) expect(other).toBeDisabled();

    await act(async () => resolve({ pr_name: 'x' }));
    await waitFor(() => expect(mocks.router.push).toHaveBeenCalled());
  });
});

// ─── Accès ───────────────────────────────────────────────────────────────────────────────────

describe('Page Templates — accès', () => {
  it('redirige vers la connexion quand l’utilisateur n’est pas authentifié', async () => {
    mocks.auth.isAuthenticated = false;
    await renderPage('fr');
    expect(mocks.router.push).toHaveBeenCalledWith('/login');
  });

  it('ne redirige pas pendant le chargement de la session', async () => {
    mocks.auth.isAuthenticated = false;
    mocks.auth.isLoading = true;
    await renderPage('fr');
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it.each(LOCALES)('pendant le chargement, un état « chargement » est annoncé (%s)', async (locale) => {
    mocks.auth.isLoading = true;
    await renderPage(locale);
    expect(screen.getByRole('status')).toHaveTextContent(tr(locale, 'common')('loading'));
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
});
