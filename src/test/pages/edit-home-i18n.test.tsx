import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within, waitFor } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot D de la traduction : tableau de bord (/edit-home).
 * La page est affichée avec les VRAIS fichiers messages/fr.json et en.json.
 * On vérifie : les textes dans chaque langue (dates, pluriels, noms accessibles), l'absence de
 * français en mode anglais, les fenêtres modales (rôle, Échap, focus) et que les appels aux
 * services (création, renommage, suppression, invitations, modèles) n'ont pas changé.
 */

// ─── Doublures (seulement les dépendances externes) ──────────────────────────────────────────

const mocks = vi.hoisted(() => {
  const user = { user_id: 'u1', firstname: 'Jean', lastname: 'Dupont', email: 'j@d.com', role: 'user' };
  return {
    user,
    auth: { user: user as any },
    router: { push: vi.fn(), replace: vi.fn() },
    toast: { error: vi.fn(), success: vi.fn() },
    autoStartTour: vi.fn(),
    getAllProjects: vi.fn(),
    createProject: vi.fn(),
    updateProject: vi.fn(),
    deleteProject: vi.fn(),
    createPart: vi.fn(),
    createChapter: vi.fn(),
    createParagraph: vi.fn(),
    createNotion: vi.fn(),
    acceptInvitation: vi.fn(),
    declineInvitation: vi.fn(),
    showToast: vi.fn(),
    showApiError: vi.fn(),
    exportAndDownload: vi.fn(),
  };
});

vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }));
vi.mock('next/link', () => ({
  default: ({ children, href }: any) => <a href={href}>{children}</a>,
}));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/context/OnboardingContext', () => ({
  useOnboarding: () => ({ autoStartTour: mocks.autoStartTour }),
}));
vi.mock('@/services/projectService', () => ({
  projectService: {
    getAllProjects: mocks.getAllProjects,
    createProject: mocks.createProject,
    updateProject: mocks.updateProject,
    deleteProject: mocks.deleteProject,
  },
}));
vi.mock('@/services/structureService', () => ({
  structureService: {
    createPart: mocks.createPart,
    createChapter: mocks.createChapter,
    createParagraph: mocks.createParagraph,
    createNotion: mocks.createNotion,
  },
}));
vi.mock('@/services/invitationService', () => ({
  invitationService: { acceptInvitation: mocks.acceptInvitation, declineInvitation: mocks.declineInvitation },
}));

vi.mock('@/components/UI/CustomToast', () => ({ showToast: mocks.showToast }));
vi.mock('@/components/UI/ErrorToast', () => ({ showApiError: mocks.showApiError }));
vi.mock('@/services/exportService', () => ({
  exportService: { exportAndDownload: mocks.exportAndDownload },
}));

import EditHomePage from '@/app/edit-home/page';
import { TEMPLATE_DATA } from '@/app/templates/TemplateData';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;

/** Traducteur réel : donne le texte EXACT attendu dans la langue (espaces, pluriels, guillemets). */
const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH =
  /[àâçéèêëîïôûùüÿœ]|\b(bienvenue|créer|voir|projets?|partagés?|tous|rechercher|chargement|annuler|supprimer|renommer|accepter|refuser|modification|création|invitation en attente|utiliser|parties|chapitres)\b/i;

/** Texte visible + noms accessibles (aria-label, title, placeholder) de tout un élément. */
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
        <EditHomePage />
      </NextIntlClientProvider>,
    );
  });
  return view;
}

const project = (over: Record<string, unknown> = {}) => ({
  pr_id: 'p1',
  pr_name: 'Algebra',
  owner_id: 'u1',
  created_at: '2025-03-15T12:00:00Z',
  updated_at: '2025-04-02T12:00:00Z',
  invitation_status: null,
  ...over,
});

const owned = project();
const shared = project({
  pr_id: 'p2',
  pr_name: 'Geometry',
  owner_id: 'u2',
  invitation_status: 'Accepted',
  owner: { user_id: 'u2', firstname: 'Jane', lastname: 'Roe' },
});
const pending = project({
  pr_id: 'p3',
  pr_name: 'Physics',
  owner_id: 'u3',
  invitation_status: 'Pending',
  invitation_token: 'tok-3',
});
const declined = project({ pr_id: 'p4', pr_name: 'Chemistry', owner_id: 'u4', invitation_status: 'Declined' });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.user = mocks.user;
  mocks.getAllProjects.mockResolvedValue([]);
  mocks.createProject.mockImplementation(async ({ pr_name }: any) => project({ pr_id: 'new', pr_name }));
  mocks.updateProject.mockResolvedValue({});
  mocks.deleteProject.mockResolvedValue(undefined);
  mocks.createPart.mockResolvedValue({});
  mocks.createChapter.mockResolvedValue({});
  mocks.createParagraph.mockImplementation(async (_p: string, _pt: string, _c: string, d: any) => ({ para_name: d.para_name }));
  mocks.createNotion.mockResolvedValue({});
  mocks.acceptInvitation.mockResolvedValue(undefined);
  mocks.declineInvitation.mockResolvedValue(undefined);
});

// ─── Textes dans chaque langue ───────────────────────────────────────────────────────────────

describe.each(LOCALES)('Tableau de bord — textes (%s)', (locale) => {
  const t = tr(locale, 'editHome');
  const catalog = tr(locale, 'templateCatalog');

  it('affiche le titre d’accueil avec le prénom et la phrase d’introduction', async () => {
    await renderPage(locale);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${t('welcomeNamed', { name: 'Jean' })} XCCM2`);
    expect(screen.getByText(t('heroSubtitle'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('createNew') })).toBeInTheDocument();
  });

  it('affiche le titre d’accueil sans prénom quand l’utilisateur n’en a pas', async () => {
    mocks.auth.user = { ...mocks.user, firstname: '' };
    await renderPage(locale);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${t('welcome')} XCCM2`);
  });

  it('affiche les 5 modèles avec nom, description, niveau et pluriels de la langue', async () => {
    await renderPage(locale);
    expect(screen.getByRole('heading', { level: 2, name: t('templatesTitle') })).toBeInTheDocument();
    for (const slug of ['university', 'tutorial', 'professional', 'math', 'userGuide']) {
      expect(screen.getByRole('heading', { level: 3, name: catalog(`items.${slug}.name`) })).toBeInTheDocument();
      expect(screen.getByText(catalog(`items.${slug}.description`))).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button', { name: t('useTemplate') })).toHaveLength(5);
    // 5 parties / 12 chapitres (modèle « university »)
    expect(screen.getByText(t('partsCount', { count: 5 }))).toBeInTheDocument();
    expect(screen.getByText(t('chaptersCount', { count: 12 }))).toBeInTheDocument();
    // niveaux
    expect(screen.getAllByText(catalog('difficulty.beginner')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(catalog('difficulty.intermediate')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(catalog('difficulty.advanced')).length).toBeGreaterThan(0);
  });

  it('annonce la note de chaque modèle aux lecteurs d’écran', async () => {
    await renderPage(locale);
    expect(screen.getByText(t('ratingLabel', { rating: 4.8 }))).toBeInTheDocument();
  });

  it('affiche le tableau avec ses en-têtes, ses états et ses dates dans la langue', async () => {
    mocks.getAllProjects.mockResolvedValue([owned, shared, pending, declined]);
    await renderPage(locale);

    expect(screen.getByRole('heading', { level: 2, name: t('allProjects') })).toBeInTheDocument();
    for (const col of ['colName', 'colStatus', 'colCollaborators', 'colUpdated', 'colCreated', 'colActions']) {
      expect(screen.getByRole('columnheader', { name: t(col) })).toHaveAttribute('scope', 'col');
    }
    expect(screen.getByText(t('statusPending'))).toBeInTheDocument();
    expect(screen.getByText(t('statusAccepted'))).toBeInTheDocument();
    expect(screen.getByText(t('statusDeclined'))).toBeInTheDocument();
    expect(screen.getByText(t('sharedBy', { name: 'Jane Roe' }))).toBeInTheDocument();

    // 2025-03-15 (création) et 2025-04-02 (modification) : jour/mois ou mois/jour selon la langue
    const created = locale === 'fr' ? '15/03/2025' : '03/15/2025';
    const updated = locale === 'fr' ? '02/04/2025' : '04/02/2025';
    expect(screen.getAllByText(created)).toHaveLength(4);
    expect(screen.getAllByText(updated)).toHaveLength(4);
  });

  it('affiche « aucun projet » quand la liste est vide, et un état de chargement annoncé', async () => {
    let resolve!: (v: any[]) => void;
    mocks.getAllProjects.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderPage(locale);
    expect(screen.getByRole('status')).toHaveTextContent(t('loading'));

    await act(async () => resolve([]));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText(t('noProject'))).toBeInTheDocument();
  });

  it('donne un nom accessible à la recherche et à chaque action du tableau', async () => {
    mocks.getAllProjects.mockResolvedValue([owned, pending]);
    await renderPage(locale);

    const search = screen.getByRole('textbox', { name: t('searchLabel') });
    expect(search).toHaveAttribute('placeholder', t('searchPlaceholder'));

    expect(screen.getByRole('button', { name: t('openProject', { name: 'Algebra' }) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('renameProject', { name: 'Algebra' }) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('downloadProject', { name: 'Algebra' }) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('deleteProject', { name: 'Algebra' }) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('acceptInvitation', { name: 'Physics' }) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('declineInvitation', { name: 'Physics' }) })).toBeInTheDocument();
  });

  it('ne laisse aucun texte de l’autre langue (aucun français en anglais)', async () => {
    mocks.getAllProjects.mockResolvedValue([owned, shared, pending, declined]);
    const { container } = await renderPage(locale);
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    else expect(text).toMatch(/Bienvenue/);
  });
});

// ─── Filtres et recherche ────────────────────────────────────────────────────────────────────

describe.each(LOCALES)('Tableau de bord — filtres (%s)', (locale) => {
  const t = tr(locale, 'editHome');

  beforeEach(() => {
    mocks.getAllProjects.mockResolvedValue([owned, shared, pending, declined]);
  });

  it('expose les filtres comme un groupe de boutons à bascule (aria-pressed), sans faux « tablist »', async () => {
    const { container } = await renderPage(locale);
    const group = screen.getByRole('group', { name: t('filterLabel') });
    expect(container.querySelector('[role="tablist"]')).toBeNull();

    const all = within(group).getByRole('button', { name: t('filterAll') });
    const mine = within(group).getByRole('button', { name: t('filterOwned') });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(mine).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(mine);
    expect(mine).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveAttribute('aria-pressed', 'false');
  });

  it('« Mes projets » ne garde que les projets dont on est propriétaire', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('filterOwned') }));
    expect(screen.getByText('Algebra')).toBeInTheDocument();
    expect(screen.queryByText('Geometry')).toBeNull();
    expect(screen.queryByText('Physics')).toBeNull();
  });

  it('« Partagés » ne garde que les invitations acceptées', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('filterShared') }));
    expect(screen.getByText('Geometry')).toBeInTheDocument();
    expect(screen.queryByText('Algebra')).toBeNull();
  });

  it('le bouton « En attente » inclut le nombre d’invitations dans son nom accessible', async () => {
    await renderPage(locale);
    const label = `${t('filterPending')} (${t('pendingCount', { count: 1 })})`;
    const button = screen.getByRole('button', { name: label });
    fireEvent.click(button);
    expect(screen.getByText('Physics')).toBeInTheDocument();
    expect(screen.queryByText('Algebra')).toBeNull();
  });

  it('sans invitation en attente, le bouton garde son simple libellé', async () => {
    mocks.getAllProjects.mockResolvedValue([owned]);
    await renderPage(locale);
    expect(screen.getByRole('button', { name: t('filterPending') })).toBeInTheDocument();
  });

  it('la recherche filtre par nom (sans tenir compte des majuscules)', async () => {
    await renderPage(locale);
    fireEvent.change(screen.getByRole('textbox', { name: t('searchLabel') }), { target: { value: 'GEOM' } });
    expect(screen.getByText('Geometry')).toBeInTheDocument();
    expect(screen.queryByText('Algebra')).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: t('searchLabel') }), { target: { value: 'zzz' } });
    expect(screen.getByText(t('noProject'))).toBeInTheDocument();
  });
});

// ─── Ouverture d'un projet ───────────────────────────────────────────────────────────────────

describe('Tableau de bord — ouverture d’un projet', () => {
  beforeEach(() => {
    mocks.getAllProjects.mockResolvedValue([owned, pending]);
  });

  it('un clic sur la ligne ouvre l’éditeur (comportement d’origine conservé)', async () => {
    await renderPage('fr');
    fireEvent.click(screen.getByText('Algebra').closest('tr')!);
    expect(mocks.router.push).toHaveBeenCalledWith('/edit?projectName=Algebra');
  });

  it('le bouton du nom ouvre l’éditeur UNE seule fois (accès au clavier, sans double navigation)', async () => {
    await renderPage('fr');
    fireEvent.click(screen.getByRole('button', { name: tr('fr', 'editHome')('openProject', { name: 'Algebra' }) }));
    expect(mocks.router.push).toHaveBeenCalledTimes(1);
    expect(mocks.router.push).toHaveBeenCalledWith('/edit?projectName=Algebra');
  });

  it('encode le nom du projet dans l’adresse', async () => {
    mocks.getAllProjects.mockResolvedValue([project({ pr_name: 'Cours & TD 1' })]);
    await renderPage('fr');
    fireEvent.click(screen.getByText('Cours & TD 1').closest('tr')!);
    expect(mocks.router.push).toHaveBeenCalledWith('/edit?projectName=Cours%20%26%20TD%201');
  });

  it('une invitation en attente ne s’ouvre pas et son nom n’est pas un bouton', async () => {
    await renderPage('fr');
    fireEvent.click(screen.getByText('Physics').closest('tr')!);
    expect(mocks.router.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: tr('fr', 'editHome')('openProject', { name: 'Physics' }) })).toBeNull();
  });
});

// ─── Invitations ─────────────────────────────────────────────────────────────────────────────

describe.each(LOCALES)('Tableau de bord — invitations (%s)', (locale) => {
  const t = tr(locale, 'editHome');

  beforeEach(() => {
    mocks.getAllProjects.mockResolvedValue([pending]);
  });

  it('accepter appelle le service avec le jeton, affiche le message et recharge la liste', async () => {
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('acceptInvitation', { name: 'Physics' }) }));
    });
    expect(mocks.acceptInvitation).toHaveBeenCalledWith('tok-3');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('invitationAccepted'));
    expect(mocks.getAllProjects).toHaveBeenCalledTimes(2);
  });

  it('refuser appelle le service avec le jeton et affiche le message', async () => {
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('declineInvitation', { name: 'Physics' }) }));
    });
    expect(mocks.declineInvitation).toHaveBeenCalledWith('tok-3');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('invitationDeclined'));
  });

  it('affiche un message d’erreur de la langue quand le service échoue sans message', async () => {
    mocks.acceptInvitation.mockRejectedValue(new Error(''));
    mocks.declineInvitation.mockRejectedValue({});
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('acceptInvitation', { name: 'Physics' }) }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('acceptFailed'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('declineInvitation', { name: 'Physics' }) }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('declineFailed'));
  });
});

// ─── Création d'un projet ────────────────────────────────────────────────────────────────────

describe.each(LOCALES)('Tableau de bord — création (%s)', (locale) => {
  const t = tr(locale, 'editHome');
  const tcommon = tr(locale, 'common');

  const openCreate = async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('createNew') }));
    return screen.getByRole('dialog', { name: t('newProjectTitle') });
  };

  it('ouvre une vraie fenêtre de dialogue, nommée, avec un champ nommé et décrit', async () => {
    const dialog = await openCreate();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const input = within(dialog).getByRole('textbox', { name: t('colName') });
    expect(input).toHaveAttribute('placeholder', t('newProjectPlaceholder'));
    expect(input).toHaveAccessibleDescription(t('nameHint'));
    expect(input).toHaveFocus(); // autoFocus d'origine conservé
    expect(within(dialog).getByRole('button', { name: t('close') })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: tcommon('cancel') })).toBeInTheDocument();
  });

  it('Échap, « Fermer » et « Annuler » ferment la fenêtre', async () => {
    await openCreate();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('createNew') }));
    fireEvent.click(screen.getByRole('button', { name: t('close') }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('createNew') }));
    fireEvent.click(screen.getByRole('button', { name: tcommon('cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('« Créer » reste inactif tant que le nom a moins de 3 caractères', async () => {
    const dialog = await openCreate();
    const create = within(dialog).getByRole('button', { name: t('create') });
    const input = within(dialog).getByRole('textbox', { name: t('colName') });
    expect(create).toBeDisabled();
    fireEvent.change(input, { target: { value: 'ab' } });
    expect(create).toBeDisabled();
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(create).toBeEnabled();
  });

  it('crée le projet (sans écrasement) puis ouvre l’éditeur', async () => {
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByRole('textbox', { name: t('colName') }), { target: { value: 'Algebra 2' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('create') }));
    });
    expect(mocks.createProject).toHaveBeenCalledWith({ pr_name: 'Algebra 2', overwrite: false });
    expect(mocks.router.push).toHaveBeenCalledWith('/edit?projectName=Algebra%202');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('affiche le message d’erreur de la langue quand la création échoue sans message', async () => {
    mocks.createProject.mockRejectedValue(new Error(''));
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByRole('textbox', { name: t('colName') }), { target: { value: 'Algebra 2' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('create') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('createFailed'));
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it.each(['409 Conflict', 'Le projet existe déjà'])(
    'un conflit (« %s ») ouvre la fenêtre d’écrasement avec le nom en gras',
    async (apiMessage) => {
      mocks.createProject.mockRejectedValueOnce(new Error(apiMessage));
      const dialog = await openCreate();
      fireEvent.change(within(dialog).getByRole('textbox', { name: t('colName') }), { target: { value: 'Algebra' } });
      await act(async () => {
        fireEvent.click(within(dialog).getByRole('button', { name: t('create') }));
      });

      const overwrite = screen.getByRole('dialog', { name: t('overwriteTitle') });
      // texte exact de la langue (les balises <strong> du message deviennent un <span> en gras)
      expect(overwrite).toHaveTextContent(t.markup('overwriteMessage', { name: 'Algebra', strong: (c: string) => c }));
      const bold = within(overwrite).getByText('Algebra', { exact: false });
      expect(bold.tagName).toBe('SPAN');
      expect(bold).toHaveClass('font-semibold');
      expect(mocks.toast.error).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.click(within(overwrite).getByRole('button', { name: t('replace') }));
      });
      expect(mocks.createProject).toHaveBeenLastCalledWith({ pr_name: 'Algebra', overwrite: true });
      expect(mocks.router.push).toHaveBeenCalledWith('/edit?projectName=Algebra');
    },
  );

  it('annuler la fenêtre d’écrasement (bouton ou Échap) revient à la fenêtre de création', async () => {
    mocks.createProject.mockRejectedValueOnce(new Error('409'));
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByRole('textbox', { name: t('colName') }), { target: { value: 'Algebra' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('create') }));
    });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: t('newProjectTitle') })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: t('overwriteTitle') })).toBeNull();
  });
});

// ─── Renommage et suppression ────────────────────────────────────────────────────────────────

describe.each(LOCALES)('Tableau de bord — renommer et supprimer (%s)', (locale) => {
  const t = tr(locale, 'editHome');
  const tcommon = tr(locale, 'common');

  beforeEach(() => {
    mocks.getAllProjects.mockResolvedValue([owned, shared]);
  });

  it('renomme : fenêtre nommée, champ prérempli, appel du service et message', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('renameProject', { name: 'Algebra' }) }));
    const dialog = screen.getByRole('dialog', { name: t('renameTitle') });
    const input = within(dialog).getByRole('textbox', { name: t('colName') });
    expect(input).toHaveValue('Algebra');
    expect(input).toHaveAccessibleDescription(t('renameHint'));
    expect(within(dialog).getByText(t('renameIntro'))).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Algebra II' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('save') }));
    });
    expect(mocks.updateProject).toHaveBeenCalledWith('Algebra', { pr_name: 'Algebra II' });
    expect(mocks.toast.success).toHaveBeenCalledWith(t('renamed'));
    expect(screen.getByText('Algebra II')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renommer avec moins de 3 caractères est impossible (bouton inactif, aucun appel)', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('renameProject', { name: 'Algebra' }) }));
    const dialog = screen.getByRole('dialog', { name: t('renameTitle') });
    fireEvent.change(within(dialog).getByRole('textbox', { name: t('colName') }), { target: { value: 'ab' } });
    const save = within(dialog).getByRole('button', { name: t('save') });
    expect(save).toBeDisabled();
    expect(mocks.updateProject).not.toHaveBeenCalled();
  });

  it('un échec de renommage affiche le message de la langue et garde la fenêtre ouverte', async () => {
    mocks.updateProject.mockRejectedValue(new Error(''));
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('renameProject', { name: 'Algebra' }) }));
    const dialog = screen.getByRole('dialog', { name: t('renameTitle') });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('save') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('renameFailed'));
    expect(screen.getByRole('dialog', { name: t('renameTitle') })).toBeInTheDocument();
  });

  it('supprime : confirmation avec le nom en gras, appel du service, ligne retirée, message', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('deleteProject', { name: 'Algebra' }) }));
    const dialog = screen.getByRole('dialog', { name: t('deleteTitle') });
    expect(dialog).toHaveTextContent(t.markup('deleteMessage', { name: 'Algebra', strong: (c: string) => c }));
    expect(dialog).toHaveTextContent(t('deleteWarning'));
    const name = within(dialog).getByText('Algebra', { exact: false });
    expect(name.tagName).toBe('SPAN');
    expect(name).toHaveClass('font-semibold');

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await act(async () => {
        fireEvent.click(within(dialog).getByRole('button', { name: tcommon('delete') }));
      });
      // La ligne disparaît tout de suite, avec un message traduit et un bouton « Annuler » traduit
      expect(screen.queryByText('Algebra')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(mocks.showToast).toHaveBeenCalledWith(
        t('deletedNamed', { name: 'Algebra' }), 'success',
        expect.objectContaining({ label: t('undo') }), expect.any(Number),
      );
      // La suppression réelle n'est envoyée qu'après le délai d'annulation
      expect(mocks.deleteProject).not.toHaveBeenCalled();
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(mocks.deleteProject).toHaveBeenCalledWith('Algebra');
    } finally {
      vi.useRealTimers();
    }
  });

  it('« Annuler » dans le message remet le projet et n’appelle pas le serveur', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('deleteProject', { name: 'Algebra' }) }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await act(async () => {
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: tcommon('delete') }));
      });
      const action = mocks.showToast.mock.calls[0][2];
      await act(async () => { action.onClick(); });
      expect(screen.getByText('Algebra')).toBeInTheDocument();
      expect(mocks.showToast).toHaveBeenCalledWith(t('deleteUndone'), 'info');
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(mocks.deleteProject).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('annuler la suppression (bouton ou Échap) ne supprime rien', async () => {
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('deleteProject', { name: 'Algebra' }) }));
    fireEvent.click(screen.getByRole('button', { name: tcommon('cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('deleteProject', { name: 'Algebra' }) }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.deleteProject).not.toHaveBeenCalled();
  });

  it('un échec de suppression affiche le titre d’erreur de la langue', async () => {
    const err = new Error('');
    mocks.deleteProject.mockRejectedValue(err);
    await renderPage(locale);
    fireEvent.click(screen.getByRole('button', { name: t('deleteProject', { name: 'Algebra' }) }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await act(async () => {
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: tcommon('delete') }));
      });
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(mocks.showApiError).toHaveBeenCalledWith(err, { title: t('deleteFailedTitle') });
    } finally {
      vi.useRealTimers();
    }
  });

  it('le téléchargement PDF passe par exportService et confirme dans la langue', async () => {
    mocks.exportAndDownload.mockResolvedValue(undefined);
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('downloadProject', { name: 'Algebra' }) }));
    });
    expect(mocks.exportAndDownload).toHaveBeenCalledWith('Algebra', 'pdf');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('exported'));
  });

  it('un échec du téléchargement affiche le titre d’erreur de la langue', async () => {
    const err = new Error('boom');
    mocks.exportAndDownload.mockRejectedValue(err);
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('downloadProject', { name: 'Algebra' }) }));
    });
    expect(mocks.showApiError).toHaveBeenCalledWith(err, { title: t('exportFailedTitle') });
  });
});

// ─── Création à partir d'un modèle ───────────────────────────────────────────────────────────

describe.each(LOCALES)('Tableau de bord — modèles (%s)', (locale) => {
  const t = tr(locale, 'editHome');
  const catalog = tr(locale, 'templateCatalog');

  const useFirstTemplate = async () => {
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: t('useTemplate') })[0]);
    });
  };

  it('crée le projet avec le nom du modèle DANS LA LANGUE, construit la structure et ouvre l’éditeur', async () => {
    await useFirstTemplate();
    const name = catalog('items.university.name');
    expect(mocks.createProject).toHaveBeenCalledWith({ pr_name: expect.stringMatching(new RegExp(`^${name} \\d+$`)) });

    // La structure vient de TEMPLATE_DATA[1] (inchangée) : une partie créée par partie du modèle
    expect(mocks.createPart).toHaveBeenCalledTimes(TEMPLATE_DATA[1].parts.length);
    expect(mocks.toast.success).toHaveBeenCalledWith(t('templateCreated'));
    expect(mocks.router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/edit\?projectName=/));
  });

  it('un échec affiche le message d’erreur de la langue avec le détail', async () => {
    mocks.createProject.mockRejectedValue(new Error('boom'));
    await useFirstTemplate();
    expect(mocks.toast.error).toHaveBeenCalledWith(t('templateFailed', { message: 'boom' }));
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it('un échec sans détail affiche « erreur inconnue » dans la langue', async () => {
    mocks.createProject.mockRejectedValue({});
    await useFirstTemplate();
    expect(mocks.toast.error).toHaveBeenCalledWith(t('templateFailed', { message: t('unknownError') }));
  });

  it('pendant la création, le bouton est occupé et les autres modèles sont désactivés', async () => {
    let resolve!: (v: any) => void;
    mocks.createProject.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderPage(locale);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: t('useTemplate') })[0]);
    });
    const busy = screen.getByRole('button', { name: t('creating') });
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy).toBeDisabled();
    for (const other of screen.getAllByRole('button', { name: t('useTemplate') })) expect(other).toBeDisabled();
    await act(async () => resolve(project({ pr_name: 'x' })));
    await waitFor(() => expect(mocks.router.push).toHaveBeenCalled());
  });
});

// ─── Accessibilité générale ──────────────────────────────────────────────────────────────────

describe('Tableau de bord — accessibilité', () => {
  it('toutes les icônes décoratives sont masquées aux lecteurs d’écran', async () => {
    mocks.getAllProjects.mockResolvedValue([owned, shared, pending]);
    const { container } = await renderPage('fr');
    const svgs = Array.from(container.querySelectorAll('svg'));
    expect(svgs.length).toBeGreaterThan(10);
    for (const svg of svgs) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it('chaque bouton du tableau de bord a un nom accessible', async () => {
    mocks.getAllProjects.mockResolvedValue([owned, shared, pending]);
    await renderPage('fr');
    for (const button of screen.getAllByRole('button')) {
      expect(button).toHaveAccessibleName();
    }
  });

  it('le parcours guidé reste démarré une seule fois au chargement', async () => {
    await renderPage('fr');
    expect(mocks.autoStartTour).toHaveBeenCalledTimes(1);
  });
});
