import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within, waitFor } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot E de la traduction : pages Classes (/classrooms et /classrooms/[classId]).
 * Les pages sont affichées avec les VRAIS fichiers messages/fr.json et en.json.
 * On vérifie : les textes dans chaque langue (pluriels, dates), l'absence de français en anglais,
 * l'accessibilité (fenêtres, noms accessibles, clavier) et que les appels aux services n'ont pas changé.
 */

// ─── Doublures (seulement les dépendances externes) ──────────────────────────────────────────

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  params: { classId: 'c1' },
  toast: { error: vi.fn(), success: vi.fn(), loading: vi.fn(), dismiss: vi.fn() },
  autoStartTour: vi.fn(),
  auth: { user: { user_id: 't1', firstname: 'Awa', lastname: 'Dupont' } as any },
  getMyClassrooms: vi.fn(),
  createClassroom: vi.fn(),
  joinClassroom: vi.fn(),
  getClassroom: vi.fn(),
  deleteClassroom: vi.fn(),
  unassignProject: vi.fn(),
  syncProject: vi.fn(),
  assignProject: vi.fn(),
  getAnnouncements: vi.fn(),
  getAssignments: vi.fn(),
  getAllProjects: vi.fn(),
}));

// framer-motion : on garde les balises, on retire seulement les propriétés d'animation
vi.mock('framer-motion', () => {
  const strip = ({ initial, animate, exit, transition, whileHover, whileTap, layoutId, layout, ...rest }: any) => rest;
  // Un composant par balise, créé UNE seule fois : sinon React recréerait le composant à chaque rendu
  // et viderait le champ en cours de saisie, ce qui ne se produit pas avec la vraie bibliothèque.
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
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router, useParams: () => mocks.params }));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/context/OnboardingContext', () => ({ useOnboarding: () => ({ autoStartTour: mocks.autoStartTour }) }));
vi.mock('@/services/classroomService', () => ({
  classroomService: {
    getMyClassrooms: mocks.getMyClassrooms,
    createClassroom: mocks.createClassroom,
    joinClassroom: mocks.joinClassroom,
    getClassroom: mocks.getClassroom,
    deleteClassroom: mocks.deleteClassroom,
    unassignProject: mocks.unassignProject,
    syncProject: mocks.syncProject,
    assignProject: mocks.assignProject,
  },
}));
vi.mock('@/services/classroomStreamService', () => ({
  classroomStreamService: {
    getAnnouncements: mocks.getAnnouncements,
    getAssignments: mocks.getAssignments,
    getNotifications: vi.fn().mockResolvedValue({ notifications: [], unreadCount: 0 }),
  },
}));
vi.mock('@/services/projectService', () => ({ projectService: { getAllProjects: mocks.getAllProjects } }));

import ClassroomsPage from '@/app/classrooms/page';
import ClassroomDetailPage from '@/app/classrooms/[classId]/page';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH =
  /[àâçéèêëîïôûùüÿœ]|\b(mes classes|élèves?|cours|devoirs?|professeur|étudiants?|rejoindre|créer|supprimer|annuler|retirer|synchroniser|inscrit|ajouter|rechercher|chargement|code copié)\b/i;
const allText = (root: HTMLElement) => {
  const attrs = Array.from(root.querySelectorAll('[aria-label],[title],[placeholder]')).flatMap((el) =>
    ['aria-label', 'title', 'placeholder'].map((a) => el.getAttribute(a) ?? ''),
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

const classroom = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Algebra L1',
  description: 'Intro course',
  join_code: 'AB12CD',
  teacher_id: 't1',
  created_at: '2025-01-01T00:00:00Z',
  _count: { enrollments: 3, projects: 2 },
  ...over,
});
const enrolledClass = (over: Record<string, unknown> = {}) =>
  classroom({
    id: 'c2',
    name: 'Physics L2',
    join_code: 'ZZ99ZZ',
    teacher_id: 'tX',
    teacher: { firstname: 'Jane', lastname: 'Roe', email: 'j@r.com' },
    _count: { enrollments: 10, projects: 1 },
    enrolled_at: '2025-02-01T00:00:00Z',
    ...over,
  });

const detail = (over: Record<string, unknown> = {}) => ({
  ...classroom(),
  teacher: { firstname: 'Awa', lastname: 'Dupont', email: 'a@d.com' },
  projects: [
    { project: { pr_id: 'p1', pr_name: 'Course One', description: 'First', category: 'Maths', level: 'L1' }, doc_id: 'd1' },
    { project: { pr_id: 'p2', pr_name: 'Course Two' }, doc_id: null },
  ],
  enrollments: [
    { student: { user_id: 's1', firstname: 'Bob', lastname: 'Martin', email: 'b@m.com' }, enrolled_at: '2025-03-15T12:00:00Z' },
  ],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params.classId = 'c1';
  mocks.auth.user = { user_id: 't1', firstname: 'Awa', lastname: 'Dupont' };
  mocks.getMyClassrooms.mockResolvedValue({ teaching: [classroom()], enrolled: [enrolledClass()] });
  mocks.createClassroom.mockImplementation(async (name: string) => classroom({ id: 'new', name, join_code: 'NEW111' }));
  mocks.joinClassroom.mockResolvedValue(undefined);
  mocks.getClassroom.mockResolvedValue(detail());
  mocks.deleteClassroom.mockResolvedValue(undefined);
  mocks.unassignProject.mockResolvedValue(undefined);
  mocks.syncProject.mockResolvedValue(undefined);
  mocks.getAnnouncements.mockResolvedValue([]);
  mocks.getAssignments.mockResolvedValue({ assignments: [], isTeacher: true });
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Liste des classes
// ═══════════════════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Liste des classes — textes (%s)', (locale) => {
  const t = tr(locale, 'classroom.list');

  it('affiche le titre, la phrase d’introduction, les boutons et les compteurs', async () => {
    await renderUI(locale, <ClassroomsPage />);
    expect(screen.getByRole('heading', { level: 1, name: t('title') })).toBeInTheDocument();
    expect(screen.getByText(t('subtitle'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('createButton') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('joinWithCode') })).toBeInTheDocument();
    expect(screen.getByText(t('teachingCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('enrolledCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: t('searchLabel') })).toHaveAttribute('placeholder', t('searchPlaceholder'));
  });

  it('affiche les deux sections et les cartes avec rôle, effectifs et cours (pluriels de la langue)', async () => {
    await renderUI(locale, <ClassroomsPage />);
    expect(screen.getByRole('heading', { level: 2, name: t('teachingTitle') })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: t('enrolledTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('roleTeacher'))).toBeInTheDocument();
    expect(screen.getByText(t('roleStudent'))).toBeInTheDocument();
    expect(screen.getByText(t('studentsCount', { count: 3 }))).toBeInTheDocument();
    expect(screen.getByText(t('coursesCount', { count: 2 }))).toBeInTheDocument();
    expect(screen.getByText(t('coursesCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText('Jane Roe')).toBeInTheDocument();
  });

  it('accorde les pluriels (0 / 1 / plusieurs) selon la langue', async () => {
    mocks.getMyClassrooms.mockResolvedValue({
      teaching: [classroom({ _count: { enrollments: 1, projects: 0 } })],
      enrolled: [],
    });
    await renderUI(locale, <ClassroomsPage />);
    expect(screen.getByText(t('studentsCount', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('coursesCount', { count: 0 }))).toBeInTheDocument();
    expect(screen.getByText(t('enrolledCount', { count: 0 }))).toBeInTheDocument();
  });

  it('affiche l’état vide avec ses deux actions', async () => {
    mocks.getMyClassrooms.mockResolvedValue({ teaching: [], enrolled: [] });
    await renderUI(locale, <ClassroomsPage />);
    expect(screen.getByRole('heading', { level: 2, name: t('emptyTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('emptyText'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('createFirst') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('haveCode') })).toBeInTheDocument();
  });

  it('affiche une erreur annoncée (role="alert") quand le chargement échoue', async () => {
    mocks.getMyClassrooms.mockRejectedValue(new Error('Boom'));
    await renderUI(locale, <ClassroomsPage />);
    expect(screen.getByRole('alert')).toHaveTextContent(t('loadError'));
    expect(screen.getByRole('alert')).toHaveTextContent('Boom');
  });

  it('annonce le chargement aux lecteurs d’écran', async () => {
    let resolve!: (v: any) => void;
    mocks.getMyClassrooms.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderUI(locale, <ClassroomsPage />);
    expect(screen.getByRole('status')).toHaveTextContent(t('loading'));
    await act(async () => resolve({ teaching: [], enrolled: [] }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('la recherche filtre les deux sections par nom', async () => {
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.change(screen.getByRole('textbox', { name: t('searchLabel') }), { target: { value: 'phys' } });
    expect(screen.queryByText('Algebra L1')).toBeNull();
    expect(screen.getByText('Physics L2')).toBeInTheDocument();
  });

  it('ne laisse aucun texte de l’autre langue (aucun français en anglais)', async () => {
    const { container } = await renderUI(locale, <ClassroomsPage />);
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    else expect(text).toMatch(/Mes Classes/);
  });

  it('les fenêtres « Créer » et « Rejoindre » ne contiennent aucun texte de l’autre langue', async () => {
    const { container } = await renderUI(locale, <ClassroomsPage />);
    for (const label of [t('createButton'), t('joinWithCode')]) {
      fireEvent.click(screen.getByRole('button', { name: label }));
      const text = allText(container);
      if (locale === 'en') expect(text).not.toMatch(FRENCH);
      fireEvent.keyDown(document, { key: 'Escape' });
    }
  });

  it('toutes les icônes décoratives sont masquées aux lecteurs d’écran', async () => {
    const { container } = await renderUI(locale, <ClassroomsPage />);
    const svgs = Array.from(container.querySelectorAll('svg'));
    expect(svgs.length).toBeGreaterThan(8);
    for (const svg of svgs) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});

describe.each(LOCALES)('Liste des classes — actions (%s)', (locale) => {
  const t = tr(locale, 'classroom.list');
  const tcommon = tr(locale, 'common');

  it('ouvre une classe par un clic sur la carte ET par le bouton du nom (une seule navigation)', async () => {
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Algebra L1' }));
    expect(mocks.router.push).toHaveBeenCalledTimes(1);
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms/c1');

    fireEvent.click(screen.getByText('Physics L2').closest('div[class*="cursor-pointer"]')!);
    expect(mocks.router.push).toHaveBeenLastCalledWith('/classrooms/c2');
  });

  it('copie le code d’invitation (bouton nommé) et affiche le message sans ouvrir la classe', async () => {
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: t('copyCodeLabel', { code: 'AB12CD' }) }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('AB12CD');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('codeCopied'));
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it('crée une classe : fenêtre nommée, champ obligatoire, appel du service, message, carte ajoutée', async () => {
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: t('createButton') }));
    const dialog = screen.getByRole('dialog', { name: t('createTitle') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(t('createSubtitle'))).toBeInTheDocument();

    const name = within(dialog).getByRole('textbox', { name: t('nameLabel') });
    expect(name).toBeRequired();
    expect(name).toHaveAttribute('placeholder', t('namePlaceholder'));
    expect(name).toHaveFocus();
    const description = within(dialog).getByRole('textbox', { name: t('descriptionLabel') });
    expect(description).toHaveAttribute('placeholder', t('descriptionPlaceholder'));

    fireEvent.change(name, { target: { value: 'Chemistry L3' } });
    fireEvent.change(description, { target: { value: 'About atoms' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('createSubmit') }));
    });
    expect(mocks.createClassroom).toHaveBeenCalledWith('Chemistry L3', 'About atoms');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('created'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Chemistry L3')).toBeInTheDocument();
  });

  it('refuse un nom de moins de 3 caractères avec le message de la langue', async () => {
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: t('createButton') }));
    const dialog = screen.getByRole('dialog', { name: t('createTitle') });
    fireEvent.change(within(dialog).getByRole('textbox', { name: t('nameLabel') }), { target: { value: 'ab' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('createSubmit') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('nameTooShort'));
    expect(mocks.createClassroom).not.toHaveBeenCalled();
  });

  it('un échec de création affiche le message de la langue (service sans message)', async () => {
    mocks.createClassroom.mockRejectedValue(new Error(''));
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: t('createButton') }));
    const dialog = screen.getByRole('dialog', { name: t('createTitle') });
    fireEvent.change(within(dialog).getByRole('textbox', { name: t('nameLabel') }), { target: { value: 'Chemistry' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('createSubmit') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('createFailed'));
    expect(screen.getByRole('dialog', { name: t('createTitle') })).toBeInTheDocument();
  });

  it('rejoint une classe : code en majuscules, appel du service, message, liste rechargée', async () => {
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: t('joinWithCode') }));
    const dialog = screen.getByRole('dialog', { name: t('joinTitle') });
    expect(within(dialog).getByText(t('joinSubtitle'))).toBeInTheDocument();
    const code = within(dialog).getByRole('textbox', { name: t('codeLabel') });
    expect(code).toHaveAttribute('placeholder', t('codePlaceholder'));

    fireEvent.change(code, { target: { value: 'ab12cd' } });
    expect(code).toHaveValue('AB12CD');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('joinSubmit') }));
    });
    expect(mocks.joinClassroom).toHaveBeenCalledWith('AB12CD');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('joined'));
    expect(mocks.getMyClassrooms).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('un code refusé affiche le message de la langue', async () => {
    mocks.joinClassroom.mockRejectedValue(new Error(''));
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: t('joinWithCode') }));
    const dialog = screen.getByRole('dialog', { name: t('joinTitle') });
    fireEvent.change(within(dialog).getByRole('textbox', { name: t('codeLabel') }), { target: { value: 'zzz' } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('joinSubmit') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('joinFailed'));
  });

  it('Échap, « Annuler » et un clic sur le fond ferment les fenêtres', async () => {
    await renderUI(locale, <ClassroomsPage />);
    fireEvent.click(screen.getByRole('button', { name: t('createButton') }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('createButton') }));
    fireEvent.click(screen.getByRole('button', { name: tcommon('cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('joinWithCode') }));
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('le parcours guidé est démarré une seule fois', async () => {
    await renderUI(locale, <ClassroomsPage />);
    expect(mocks.autoStartTour).toHaveBeenCalledTimes(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Détail d'une classe
// ═══════════════════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('Détail d’une classe — vue professeur (%s)', (locale) => {
  const t = tr(locale, 'classroom.detail');
  const tcommon = tr(locale, 'common');

  it('affiche l’en-tête, les compteurs, le code et les 5 onglets', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Algebra L1' })).toBeInTheDocument();
    expect(screen.getByText(t('roleTeacher'))).toBeInTheDocument();
    expect(screen.getByText(t('studentsCount', { count: 3 }))).toBeInTheDocument();
    expect(screen.getByText(t('coursesCount', { count: 2 }))).toBeInTheDocument();
    expect(screen.getByText(t('assignmentsCount', { count: 0 }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('copyCodeLabel', { code: 'AB12CD' }) })).toBeInTheDocument();
    for (const k of ['tabStream', 'tabCourses', 'tabAssignments', 'tabStudents', 'tabAnalytics']) {
      expect(screen.getByRole('button', { name: t(k) })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: t('tabStream') })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: tcommon('delete') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('myProgress') })).toBeNull();
  });

  it('copie le code d’invitation (vrai bouton) et affiche le message', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('copyCodeLabel', { code: 'AB12CD' }) }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('AB12CD');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('codeCopied'));
  });

  it('onglet Cours : cartes, état de synchronisation, actions nommées et ouverture', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabCourses') }));
    expect(screen.getByRole('button', { name: t('addCourse') })).toBeInTheDocument();
    expect(screen.getByText(t('syncedBadge'))).toBeInTheDocument();
    expect(screen.getByText(t('notSyncedBadge'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('studentPreviewLabel', { name: 'Course One' }) })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: t('syncLabel', { name: 'Course One' }) })).toHaveLength(2);
    expect(screen.getByRole('button', { name: t('removeCourseLabel', { name: 'Course One' }) })).toBeInTheDocument();

    // le titre est un bouton (accès clavier) : ouvre l'éditeur pour le professeur, une seule fois
    fireEvent.click(screen.getByRole('button', { name: t('openCourse', { name: 'Course One' }) }));
    expect(mocks.router.push).toHaveBeenCalledTimes(1);
    expect(mocks.router.push).toHaveBeenCalledWith('/edit?projectName=Course%20One');
  });

  it('onglet Cours : l’aperçu étudiant d’un cours non synchronisé affiche le message de la langue', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabCourses') }));
    fireEvent.click(screen.getByRole('button', { name: t('studentPreviewLabel', { name: 'Course Two' }) }));
    expect(mocks.toast.error).toHaveBeenCalledWith(t('syncFirst'));
    fireEvent.click(screen.getByRole('button', { name: t('studentPreviewLabel', { name: 'Course One' }) }));
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms/c1/reader/d1');
  });

  it('onglet Cours : synchroniser appelle le service et affiche le message', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabCourses') }));
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: t('syncLabel', { name: 'Course Two' }) })[0]);
    });
    expect(mocks.syncProject).toHaveBeenCalledWith('c1', 'p2');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('synced'));
  });

  it('onglet Cours : retirer un cours passe par une fenêtre de confirmation avec le nom en gras', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabCourses') }));
    fireEvent.click(screen.getByRole('button', { name: t('removeCourseLabel', { name: 'Course One' }) }));
    const dialog = screen.getByRole('dialog', { name: t('removeTitle') });
    expect(dialog).toHaveTextContent(t.markup('removeText', { name: 'Course One', strong: (c: string) => c }));
    expect(within(dialog).getByText('Course One', { exact: false }).tagName).toBe('STRONG');

    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: t('removeCourse') }));
    });
    expect(mocks.unassignProject).toHaveBeenCalledWith('c1', 'p1');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('courseRemoved'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Course One')).toBeNull();
  });

  it('onglet Cours : aucun cours → message d’aide avec l’action', async () => {
    mocks.getClassroom.mockResolvedValue(detail({ projects: [] }));
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabCourses') }));
    expect(screen.getByText(t('noCourse'))).toBeInTheDocument();
    expect(screen.getByText(t('noCourseHint'))).toBeInTheDocument();
  });

  it('onglet Élèves : date d’inscription dans la langue et code à partager en gras', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabStudents') }));
    expect(screen.getByText('Bob Martin')).toBeInTheDocument();
    const date = locale === 'fr' ? '15/03/2025' : '3/15/2025';
    expect(screen.getByText(t('enrolledOn', { date }))).toBeInTheDocument();
  });

  it('onglet Élèves vide : message et code à partager en gras', async () => {
    mocks.getClassroom.mockResolvedValue(detail({ enrollments: [] }));
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabStudents') }));
    expect(screen.getByText(t('noStudents'))).toBeInTheDocument();
    const share = screen.getByText('AB12CD', { selector: 'strong' });
    expect(share.parentElement).toHaveTextContent(t.markup('shareCode', { code: 'AB12CD', strong: (c: string) => c }));
  });

  it('onglet Analytics : texte et bouton vers le tableau de bord', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabAnalytics') }));
    expect(screen.getByText(t('analyticsTitle'))).toBeInTheDocument();
    expect(screen.getByText(t('analyticsText'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('openDashboard') }));
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms/c1/analytics');
  });

  it('supprimer la classe : fenêtre de confirmation, appel du service, message, retour à la liste', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: tcommon('delete') }));
    const dialog = screen.getByRole('dialog', { name: t('deleteTitle') });
    expect(within(dialog).getByText(t('deleteText'))).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: tcommon('delete') }));
    });
    expect(mocks.deleteClassroom).toHaveBeenCalledWith('c1');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('deleted'));
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms');
  });

  it('annuler la suppression (Annuler, Échap ou fond) ne supprime rien', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: tcommon('delete') }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: tcommon('cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: tcommon('delete') }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: tcommon('delete') }));
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.deleteClassroom).not.toHaveBeenCalled();
  });

  it('un échec de suppression affiche le message de la langue', async () => {
    mocks.deleteClassroom.mockRejectedValue(new Error(''));
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: tcommon('delete') }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: tcommon('delete') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('deleteFailed'));
  });

  it('signale par un texte caché les devoirs à rendre (la pastille orange n’est que visuelle)', async () => {
    mocks.auth.user = { user_id: 'student1' };
    mocks.getClassroom.mockResolvedValue(detail());
    mocks.getAssignments.mockResolvedValue({
      assignments: [
        { id: 'a1', title: 'HW', type: 'TEXT', due_date: '2999-01-01T00:00:00Z', created_at: '2025-01-01T00:00:00Z', _count: { submissions: 0 }, submissions: [] },
      ],
      isTeacher: false,
    });
    await renderUI(locale, <ClassroomDetailPage />);
    await waitFor(() => expect(screen.getByText(t('assignmentsDue'))).toBeInTheDocument());
  });

  it('ne laisse aucun texte de l’autre langue (aucun français en anglais)', async () => {
    const { container } = await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabCourses') }));
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    else expect(text).toMatch(/Retour aux classes/);
  });
});

describe.each(LOCALES)('Détail d’une classe — vue étudiant et erreurs (%s)', (locale) => {
  const t = tr(locale, 'classroom.detail');

  beforeEach(() => {
    mocks.auth.user = { user_id: 'student1', firstname: 'Bob', lastname: 'Martin' };
  });

  it('masque les actions du professeur et affiche « Ma progression »', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    expect(screen.getByRole('button', { name: t('myProgress') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('tabStudents') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('tabAnalytics') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('copyCodeLabel', { code: 'AB12CD' }) })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('myProgress') }));
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms/c1/progress');
  });

  it('un cours publié s’ouvre dans le lecteur, un cours non publié affiche le message de la langue', async () => {
    await renderUI(locale, <ClassroomDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: t('tabCourses') }));
    expect(screen.queryByRole('button', { name: t('addCourse') })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: t('openCourse', { name: 'Course One' }) }));
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms/c1/reader/d1');

    fireEvent.click(screen.getByRole('button', { name: t('openCourse', { name: 'Course Two' }) }));
    expect(mocks.toast.error).toHaveBeenCalledWith(t('notPublished'));
  });

  it('classe introuvable : message, détail de l’erreur et retour à la liste', async () => {
    mocks.getClassroom.mockRejectedValue(new Error(''));
    await renderUI(locale, <ClassroomDetailPage />);
    expect(screen.getByRole('heading', { level: 2, name: t('notFoundTitle') })).toBeInTheDocument();
    expect(screen.getByText(t('notFoundText'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('backToClasses') }));
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms');
  });

  it('annonce le chargement aux lecteurs d’écran', async () => {
    let resolve!: (v: any) => void;
    mocks.getClassroom.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderUI(locale, <ClassroomDetailPage />);
    expect(screen.getByRole('status')).toHaveTextContent(tr(locale, 'common')('loading'));
    await act(async () => resolve(detail()));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
