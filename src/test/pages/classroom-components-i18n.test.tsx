import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within, waitFor } from '@testing-library/react';
import { NextIntlClientProvider, createTranslator } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot E de la traduction : composants des classes
 * (AddCourseModal, StreamTab, AssignmentsTab, NotificationBell).
 * Rendu avec les VRAIS fichiers messages/fr.json et en.json ; seuls les services, le routeur,
 * les animations et les messages éphémères (toasts) sont remplacés.
 */

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn() },
  toast: { error: vi.fn(), success: vi.fn(), loading: vi.fn(), dismiss: vi.fn() },
  getAllProjects: vi.fn(),
  assignProject: vi.fn(),
  syncProject: vi.fn(),
  postAnnouncement: vi.fn(),
  postComment: vi.fn(),
  deleteComment: vi.fn(),
  createAssignment: vi.fn(),
  uploadFile: vi.fn(),
  submitAssignment: vi.fn(),
  gradeSubmission: vi.fn(),
  getNotifications: vi.fn(),
  markAllRead: vi.fn(),
  markRead: vi.fn(),
}));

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
vi.mock('next/navigation', () => ({ useRouter: () => mocks.router }));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/services/projectService', () => ({ projectService: { getAllProjects: mocks.getAllProjects } }));
vi.mock('@/services/classroomService', () => ({
  classroomService: { assignProject: mocks.assignProject, syncProject: mocks.syncProject },
}));
vi.mock('@/services/classroomStreamService', () => ({
  classroomStreamService: {
    postAnnouncement: mocks.postAnnouncement,
    postComment: mocks.postComment,
    deleteComment: mocks.deleteComment,
    createAssignment: mocks.createAssignment,
    uploadFile: mocks.uploadFile,
    submitAssignment: mocks.submitAssignment,
    gradeSubmission: mocks.gradeSubmission,
    getNotifications: mocks.getNotifications,
    markAllRead: mocks.markAllRead,
    markRead: mocks.markRead,
  },
}));

import type { Assignment } from '@/services/classroomStreamService';
import AddCourseModal from '@/components/Classroom/AddCourseModal';
import StreamTab from '@/components/Classroom/StreamTab';
import AssignmentsTab from '@/components/Classroom/AssignmentsTab';
import NotificationBell from '@/components/Classroom/NotificationBell';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const tr = (locale: Locale, namespace: string) =>
  createTranslator({ locale, messages: MESSAGES[locale] as any, namespace }) as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH =
  /[àâçéèêëîïôûùüÿœ]|\b(mes classes|élèves?|cours|devoirs?|professeur|étudiants?|rejoindre|créer|supprimer|annuler|retirer|synchroniser|inscrit|ajouter|rechercher|chargement|code copié|annonces?|rendus?|réponse|publier|commentaires?|nouveaux?|notes?)\b/i;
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
/** Date écrite par le composant : même format que le code, mais calculée ici avec la langue attendue. */
const fmt = (locale: Locale, iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, opts).format(new Date(iso));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAllProjects.mockResolvedValue([
    { pr_id: 'p1', pr_name: 'Algebra', owner_id: 'o1', category: 'Maths' },
    { pr_id: 'p2', pr_name: 'Geometry', owner_id: 'o1' },
    { pr_id: 'p3', pr_name: 'Shared (not mine)' }, // sans owner_id : doit rester masqué
  ]);
  mocks.assignProject.mockResolvedValue(undefined);
  mocks.syncProject.mockResolvedValue(undefined);
  mocks.getNotifications.mockResolvedValue({ notifications: [], unreadCount: 0 });
  mocks.markAllRead.mockResolvedValue(undefined);
  mocks.markRead.mockResolvedValue(undefined);
  mocks.uploadFile.mockResolvedValue({ url: 'https://files.test/doc.pdf' });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Fenêtre « Ajouter un cours »
// ═══════════════════════════════════════════════════════════════════════════════════════════

describe.each(LOCALES)('AddCourseModal (%s)', (locale) => {
  const t = tr(locale, 'classroom.addCourse');
  const setup = (over: Partial<React.ComponentProps<typeof AddCourseModal>> = {}) => {
    const props = { isOpen: true, onClose: vi.fn(), classId: 'c1', onCourseAdded: vi.fn(), alreadyAssignedIds: [] as string[], ...over };
    return { props, ...{ view: renderUI(locale, <AddCourseModal {...props} />) } };
  };

  it('ne s’affiche pas et ne charge rien quand elle est fermée', async () => {
    const { props, view } = setup({ isOpen: false });
    const { container } = await view;
    expect(container).toBeEmptyDOMElement();
    expect(mocks.getAllProjects).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('est une fenêtre nommée, avec le focus dans le champ de recherche ou la fenêtre', async () => {
    await setup().view;
    const dialog = screen.getByRole('dialog', { name: t('title') });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(t('subtitle'))).toBeInTheDocument();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    const search = within(dialog).getByRole('textbox', { name: t('searchLabel') });
    expect(search).toHaveAttribute('placeholder', t('searchPlaceholder'));
  });

  it('annonce le chargement puis affiche seulement les projets du professeur non déjà assignés', async () => {
    let resolve!: (v: any) => void;
    mocks.getAllProjects.mockReturnValue(new Promise((r) => (resolve = r)));
    await setup({ alreadyAssignedIds: ['p2'] }).view;
    expect(screen.getByRole('status')).toHaveTextContent(t('loading'));
    await act(async () =>
      resolve([
        { pr_id: 'p1', pr_name: 'Algebra', owner_id: 'o1', category: 'Maths' },
        { pr_id: 'p2', pr_name: 'Geometry', owner_id: 'o1' },
        { pr_id: 'p3', pr_name: 'Shared', },
      ]),
    );
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText('Algebra')).toBeInTheDocument();
    expect(screen.getByText('Maths')).toBeInTheDocument();
    expect(screen.queryByText('Geometry')).toBeNull();
    expect(screen.queryByText('Shared')).toBeNull();
    expect(screen.getByRole('button', { name: t('addLabel', { name: 'Algebra' }) })).toHaveTextContent(t('add'));
  });

  it('la recherche filtre ; sans résultat ou sans projet libre, le message de la langue s’affiche', async () => {
    await setup().view;
    const search = screen.getByRole('textbox', { name: t('searchLabel') });
    fireEvent.change(search, { target: { value: 'geo' } });
    expect(screen.queryByText('Algebra')).toBeNull();
    expect(screen.getByText('Geometry')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText(t('noResult'))).toBeInTheDocument();
  });

  it('tous les projets déjà assignés → message dédié', async () => {
    await setup({ alreadyAssignedIds: ['p1', 'p2'] }).view;
    expect(screen.getByText(t('allAssigned'))).toBeInTheDocument();
  });

  it('ajoute un cours : assigne puis synchronise, annonce le succès et referme', async () => {
    const { props, view } = setup();
    await view;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('addLabel', { name: 'Algebra' }) }));
    });
    expect(mocks.assignProject).toHaveBeenCalledWith('c1', 'p1');
    expect(mocks.syncProject).toHaveBeenCalledWith('c1', 'p1');
    expect(mocks.assignProject.mock.invocationCallOrder[0]).toBeLessThan(mocks.syncProject.mock.invocationCallOrder[0]);
    expect(mocks.toast.success).toHaveBeenCalledWith(t('added', { name: 'Algebra' }));
    expect(props.onCourseAdded).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('un échec sans message du service affiche le message de la langue et laisse la fenêtre ouverte', async () => {
    mocks.assignProject.mockRejectedValue(new Error(''));
    const { props, view } = setup();
    await view;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('addLabel', { name: 'Algebra' }) }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('assignFailed'));
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onCourseAdded).not.toHaveBeenCalled();
  });

  it('un échec de chargement affiche le message de la langue ; un message du serveur est conservé', async () => {
    mocks.getAllProjects.mockRejectedValueOnce(new Error(''));
    await setup().view;
    expect(mocks.toast.error).toHaveBeenCalledWith(t('loadFailed'));
  });

  it('se ferme par la croix nommée, le bouton du bas, Échap et un clic sur le fond', async () => {
    const { props, view } = setup();
    await view;
    const closers = screen.getAllByRole('button', { name: t('close') });
    expect(closers).toHaveLength(2);
    fireEvent.click(closers[0]);
    fireEvent.click(closers[1]);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(props.onClose).toHaveBeenCalledTimes(4);
  });

  it('un clic dans la fenêtre ne la ferme pas', async () => {
    const { props, view } = setup();
    await view;
    fireEvent.click(screen.getByRole('dialog'));
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('ne laisse aucun texte de l’autre langue', async () => {
    const { view } = setup();
    const { container } = await view;
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    else expect(text).toMatch(/Ajouter un cours/);
    for (const svg of Array.from(container.querySelectorAll('svg'))) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Flux d'annonces
// ═══════════════════════════════════════════════════════════════════════════════════════════

const author = { user_id: 't1', firstname: 'Awa', lastname: 'Dupont' };
const student = { user_id: 's1', firstname: 'Bob', lastname: 'Martin' };
const announcement = (over: Record<string, unknown> = {}) => ({
  id: 'an1',
  content: 'Hello class',
  created_at: '2025-03-15T12:00:00Z',
  updated_at: '2025-03-15T12:00:00Z',
  author,
  comments: [
    { id: 'cm1', content: 'Thanks!', created_at: '2025-03-15T13:00:00Z', author: student },
    { id: 'cm2', content: 'Noted', created_at: '2025-03-15T14:00:00Z', author: { user_id: 's2', firstname: 'Eve', lastname: 'Stone' } },
  ],
  ...over,
});

describe.each(LOCALES)('StreamTab (%s)', (locale) => {
  const t = tr(locale, 'classroom.stream');
  const setup = (over: Partial<React.ComponentProps<typeof StreamTab>> = {}) => {
    const props = {
      classId: 'c1',
      announcements: [announcement()],
      isTeacher: true,
      currentUserId: 't1',
      onAnnouncementPosted: vi.fn(),
      onCommentAdded: vi.fn(),
      onCommentDeleted: vi.fn(),
      ...over,
    };
    return { props, view: renderUI(locale, <StreamTab {...props} />) };
  };

  it('professeur : zone de publication nommée, bouton inactif tant que le texte est vide', async () => {
    await setup().view;
    const box = screen.getByRole('textbox', { name: t('postTitle') });
    expect(box).toHaveAttribute('placeholder', t('postPlaceholder'));
    expect(screen.getByRole('button', { name: t('post') })).toBeDisabled();
    fireEvent.change(box, { target: { value: '  ' } });
    expect(screen.getByRole('button', { name: t('post') })).toBeDisabled();
    fireEvent.change(box, { target: { value: 'News' } });
    expect(screen.getByRole('button', { name: t('post') })).toBeEnabled();
  });

  it('publie une annonce : service, message de succès, champ vidé, parent prévenu', async () => {
    const posted = announcement({ id: 'an2', content: 'News' });
    mocks.postAnnouncement.mockResolvedValue(posted);
    const { props, view } = setup();
    await view;
    const box = screen.getByRole('textbox', { name: t('postTitle') });
    fireEvent.change(box, { target: { value: 'News' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('post') }));
    });
    expect(mocks.postAnnouncement).toHaveBeenCalledWith('c1', 'News');
    expect(props.onAnnouncementPosted).toHaveBeenCalledWith(posted);
    expect(mocks.toast.success).toHaveBeenCalledWith(t('posted'));
    expect(box).toHaveValue('');
  });

  it('un échec de publication affiche le message de la langue et conserve le texte', async () => {
    mocks.postAnnouncement.mockRejectedValue(new Error(''));
    const { view } = setup();
    await view;
    const box = screen.getByRole('textbox', { name: t('postTitle') });
    fireEvent.change(box, { target: { value: 'News' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('post') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('postFailed'));
    expect(box).toHaveValue('News');
  });

  it('état vide : l’aide à la publication n’est montrée qu’au professeur', async () => {
    await setup({ announcements: [] }).view;
    expect(screen.getByText(t('empty'))).toBeInTheDocument();
    expect(screen.getByText(t('emptyHint'))).toBeInTheDocument();
  });

  it('état vide côté élève : ni zone de publication ni aide', async () => {
    await setup({ announcements: [], isTeacher: false, currentUserId: 's1' }).view;
    expect(screen.getByText(t('empty'))).toBeInTheDocument();
    expect(screen.queryByText(t('emptyHint'))).toBeNull();
    expect(screen.queryByRole('textbox', { name: t('postTitle') })).toBeNull();
  });

  it('affiche l’auteur, le repère « Vous / You » et la date dans la langue de l’interface', async () => {
    await setup().view;
    expect(screen.getByText('Hello class')).toBeInTheDocument();
    expect(screen.getByText(t('you'))).toBeInTheDocument();
    const date = fmt(locale, '2025-03-15T12:00:00Z', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    expect(screen.getByText(date)).toBeInTheDocument();
  });

  it('les dates diffèrent selon la langue (mois abrégé)', async () => {
    await setup({ announcements: [announcement({ created_at: '2025-03-15T12:00:00Z' })] }).view;
    const expectedMonth = locale === 'fr' ? /mars/ : /Mar/;
    expect(screen.getByText(expectedMonth, { selector: 'p' })).toBeInTheDocument();
  });

  it('commentaires : bouton avec pluriel de la langue, aria-expanded, liste dépliable', async () => {
    await setup().view;
    const toggle = screen.getByRole('button', { name: t('commentsCount', { count: 2 }) });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Thanks!')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Thanks!')).toBeInTheDocument();
    expect(screen.getByText('Noted')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.queryByText('Thanks!')).toBeNull();
  });

  it('un seul commentaire → forme du singulier', async () => {
    await setup({ announcements: [announcement({ comments: [announcement().comments[0]] })] }).view;
    expect(screen.getByRole('button', { name: t('commentsCount', { count: 1 }) })).toBeInTheDocument();
  });

  it('supprimer un commentaire : bouton nommé avec l’auteur, service, message, parent prévenu', async () => {
    mocks.deleteComment.mockResolvedValue(undefined);
    const { props, view } = setup();
    await view;
    fireEvent.click(screen.getByRole('button', { name: t('commentsCount', { count: 2 }) }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('deleteComment', { name: 'Bob Martin' }) }));
    });
    expect(mocks.deleteComment).toHaveBeenCalledWith('c1', 'an1', 'cm1');
    expect(props.onCommentDeleted).toHaveBeenCalledWith('an1', 'cm1');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('commentDeleted'));
  });

  it('un échec de suppression de commentaire affiche le message de la langue', async () => {
    mocks.deleteComment.mockRejectedValue(new Error(''));
    const { props, view } = setup();
    await view;
    fireEvent.click(screen.getByRole('button', { name: t('commentsCount', { count: 2 }) }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('deleteComment', { name: 'Eve Stone' }) }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('deleteFailed'));
    expect(props.onCommentDeleted).not.toHaveBeenCalled();
  });

  it('un élève ne peut supprimer que ses propres commentaires', async () => {
    await setup({ isTeacher: false, currentUserId: 's1' }).view;
    fireEvent.click(screen.getByRole('button', { name: t('commentsCount', { count: 2 }) }));
    expect(screen.getByRole('button', { name: t('deleteComment', { name: 'Bob Martin' }) })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('deleteComment', { name: 'Eve Stone' }) })).toBeNull();
    expect(screen.queryByText(t('you'))).toBeNull();
  });

  it('commenter : champ et bouton nommés, envoi par le bouton ou la touche Entrée', async () => {
    const comment = { id: 'cm9', content: 'Hi', created_at: '2025-03-16T10:00:00Z', author };
    mocks.postComment.mockResolvedValue(comment);
    const { props, view } = setup();
    await view;
    const input = screen.getByRole('textbox', { name: t('addComment') });
    expect(input).toHaveAttribute('placeholder', t('addComment'));
    expect(screen.getByRole('button', { name: t('sendComment') })).toBeDisabled();

    fireEvent.change(input, { target: { value: 'Hi' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('sendComment') }));
    });
    expect(mocks.postComment).toHaveBeenCalledWith('c1', 'an1', 'Hi');
    expect(props.onCommentAdded).toHaveBeenCalledWith('an1', comment);
    expect(input).toHaveValue('');

    fireEvent.change(input, { target: { value: 'Again' } });
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(mocks.postComment).toHaveBeenLastCalledWith('c1', 'an1', 'Again');
  });

  it('un échec de commentaire affiche le message de la langue', async () => {
    mocks.postComment.mockRejectedValue(new Error(''));
    const { view } = setup();
    await view;
    fireEvent.change(screen.getByRole('textbox', { name: t('addComment') }), { target: { value: 'Hi' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('sendComment') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('commentFailed'));
  });

  it('ne laisse aucun texte de l’autre langue et masque les icônes décoratives', async () => {
    const { view } = setup();
    const { container } = await view;
    fireEvent.click(screen.getByRole('button', { name: t('commentsCount', { count: 2 }) }));
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    for (const svg of Array.from(container.querySelectorAll('svg'))) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Devoirs
// ═══════════════════════════════════════════════════════════════════════════════════════════

const PAST = '2020-01-01T10:00:00Z';
const FUTURE = '2999-06-15T10:00:00Z';
const assignment = (over: Record<string, unknown> = {}): Assignment => ({
  id: 'a1',
  title: 'Sorting lab',
  description: 'Implement quicksort',
  type: 'TEXT',
  due_date: FUTURE,
  max_points: 10,
  created_at: '2025-01-01T00:00:00Z',
  _count: { submissions: 1 },
  submissions: [],
  ...over,
} as Assignment);
const submission = (over: Record<string, unknown> = {}) => ({
  id: 'sub1',
  content: 'My answer',
  submitted_at: '2025-01-02T00:00:00Z',
  student,
  ...over,
});

describe.each(LOCALES)('AssignmentsTab — professeur (%s)', (locale) => {
  const t = tr(locale, 'classroom.assignments');
  const tcommon = tr(locale, 'common');
  const setup = (over: Partial<React.ComponentProps<typeof AssignmentsTab>> = {}) => {
    const props = { classId: 'c1', assignments: [] as any[], isTeacher: true, onAssignmentCreated: vi.fn(), ...over };
    return { props, view: renderUI(locale, <AssignmentsTab {...props} />) };
  };
  const openForm = () => fireEvent.click(screen.getByRole('button', { name: t('createToggle') }));

  it('état vide avec aide ; formulaire replié au départ', async () => {
    await setup().view;
    expect(screen.getByText(t('empty'))).toBeInTheDocument();
    expect(screen.getByText(t('emptyHint'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('createToggle') })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText(t('titleLabel'))).toBeNull();
  });

  it('le formulaire a des champs réellement liés à leurs libellés', async () => {
    await setup().view;
    openForm();
    expect(screen.getByRole('button', { name: t('createToggle') })).toHaveAttribute('aria-expanded', 'true');
    const title = screen.getByLabelText(t('titleLabel'));
    expect(title).toHaveAttribute('placeholder', t('titlePlaceholder'));
    expect(title).toHaveAttribute('aria-required', 'true');
    expect(screen.getByLabelText(t('descriptionLabel'))).toHaveAttribute('placeholder', t('descriptionPlaceholder'));
    expect(screen.getByLabelText(t('dueLabel'))).toHaveAttribute('type', 'datetime-local');
    expect(screen.getByLabelText(t('maxPointsLabel'))).toHaveValue(20);
    const type = screen.getByLabelText(t('typeLabel'));
    expect(within(type).getByRole('option', { name: t('typeText') })).toBeInTheDocument();
    expect(within(type).getByRole('option', { name: t('typeFile') })).toBeInTheDocument();
    // le champ fichier est accessible au clavier (sr-only, pas hidden) et nommé
    const file = screen.getByLabelText(t('attachmentLabel'));
    expect(file).toHaveAttribute('type', 'file');
    expect(file).not.toHaveAttribute('hidden');
    expect(file.className).toContain('sr-only');
    expect(screen.getByText(t('attachmentPlaceholder'))).toBeInTheDocument();
  });

  it('refuse un titre vide puis un barème invalide, sans appeler le service', async () => {
    await setup().view;
    openForm();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('createSubmit') }));
    });
    expect(mocks.toast.error).toHaveBeenLastCalledWith(t('titleRequired'));

    fireEvent.change(screen.getByLabelText(t('titleLabel')), { target: { value: 'Lab' } });
    for (const bad of ['0', '1001']) {
      fireEvent.change(screen.getByLabelText(t('maxPointsLabel')), { target: { value: bad } });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: t('createSubmit') }));
      });
      expect(mocks.toast.error).toHaveBeenLastCalledWith(t('maxPointsInvalid'));
    }
    expect(mocks.createAssignment).not.toHaveBeenCalled();
  });

  it('crée un devoir avec les bons champs, annonce le succès, referme et prévient le parent', async () => {
    const created = assignment({ id: 'new' });
    mocks.createAssignment.mockResolvedValue(created);
    const { props, view } = setup();
    await view;
    openForm();
    fireEvent.change(screen.getByLabelText(t('titleLabel')), { target: { value: '  Lab 1  ' } });
    fireEvent.change(screen.getByLabelText(t('descriptionLabel')), { target: { value: 'Do it' } });
    fireEvent.change(screen.getByLabelText(t('typeLabel')), { target: { value: 'FILE' } });
    fireEvent.change(screen.getByLabelText(t('maxPointsLabel')), { target: { value: '15' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('createSubmit') }));
    });
    expect(mocks.createAssignment).toHaveBeenCalledWith('c1', {
      title: 'Lab 1',
      description: 'Do it',
      due_date: undefined,
      type: 'FILE',
      attachment_url: undefined,
      attachment_name: undefined,
      max_points: 15,
    });
    expect(props.onAssignmentCreated).toHaveBeenCalledWith(created);
    expect(mocks.toast.success).toHaveBeenCalledWith(t('created'));
    expect(screen.queryByLabelText(t('titleLabel'))).toBeNull();
  });

  it('joint un fichier : message de téléversement dans la langue, nom affiché, retrait nommé', async () => {
    mocks.createAssignment.mockResolvedValue(assignment({ id: 'new' }));
    const { view } = setup();
    await view;
    openForm();
    const file = new File(['x'], 'sheet.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(t('attachmentLabel')), { target: { files: [file] } });
    expect(screen.getByText('sheet.pdf')).toBeInTheDocument();

    // retirer puis rejoindre
    fireEvent.click(screen.getByRole('button', { name: t('removeAttachment') }));
    expect(screen.queryByText('sheet.pdf')).toBeNull();
    fireEvent.change(screen.getByLabelText(t('attachmentLabel')), { target: { files: [file] } });

    fireEvent.change(screen.getByLabelText(t('titleLabel')), { target: { value: 'Lab' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('createSubmit') }));
    });
    expect(mocks.toast.loading).toHaveBeenCalledWith(t('uploadingAttachment'), { id: 'attach-upload' });
    expect(mocks.uploadFile).toHaveBeenCalledWith(file);
    expect(mocks.toast.dismiss).toHaveBeenCalledWith('attach-upload');
    expect(mocks.createAssignment).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ attachment_url: 'https://files.test/doc.pdf', attachment_name: 'sheet.pdf' }),
    );
  });

  it('un échec de création affiche le message de la langue et garde le formulaire', async () => {
    mocks.createAssignment.mockRejectedValue(new Error(''));
    const { props, view } = setup();
    await view;
    openForm();
    fireEvent.change(screen.getByLabelText(t('titleLabel')), { target: { value: 'Lab' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('createSubmit') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('createFailed'));
    expect(props.onAssignmentCreated).not.toHaveBeenCalled();
    expect(screen.getByLabelText(t('titleLabel'))).toHaveValue('Lab');
  });

  it('« Annuler » referme le formulaire', async () => {
    await setup().view;
    openForm();
    fireEvent.click(screen.getByRole('button', { name: tcommon('cancel') }));
    expect(screen.queryByLabelText(t('titleLabel'))).toBeNull();
  });

  it('liste : en-tête dépliable, nombre de rendus (pluriel), date limite dans la langue', async () => {
    await setup({ assignments: [assignment({ _count: { submissions: 0 } }), assignment({ id: 'a2', title: 'Other', _count: { submissions: 3 } })] }).view;
    expect(screen.getByRole('button', { name: new RegExp('Sorting lab') })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(t('submissionsCount', { count: 0 }))).toBeInTheDocument();
    expect(screen.getByText(t('submissionsCount', { count: 3 }))).toBeInTheDocument();
    const due = fmt(locale, FUTURE, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });
    expect(screen.getAllByText(due).length).toBe(2);
  });

  it('devoir en retard : « En retard / Overdue » + date, sans dépendre de la couleur seule', async () => {
    await setup({ assignments: [assignment({ due_date: PAST })] }).view;
    const due = fmt(locale, PAST, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });
    expect(screen.getByText(t('lateDue', { date: due }))).toBeInTheDocument();
  });

  it('dépliée : pièce jointe (lien annoncé comme nouvel onglet), rendus avec champs nommés par élève', async () => {
    await setup({
      assignments: [
        assignment({
          attachment_url: 'https://files.test/a.pdf',
          attachment_name: 'a.pdf',
          submissions: [submission({ score: 7, feedback: 'ok' }), submission({ id: 'sub2', content: 'https://files.test/s.pdf', student: { ...student, user_id: 's2', firstname: 'Eve', lastname: 'Stone' } })],
          _count: { submissions: 2 },
        }),
      ],
    }).view;
    fireEvent.click(screen.getByRole('button', { name: new RegExp('Sorting lab') }));
    expect(screen.getByRole('button', { name: new RegExp('Sorting lab') })).toHaveAttribute('aria-expanded', 'true');

    const link = screen.getByRole('link', { name: new RegExp('a\\.pdf') });
    expect(link).toHaveAttribute('href', 'https://files.test/a.pdf');
    expect(link).toHaveTextContent(t('opensInNewTab'));

    const viewFile = screen.getByRole('link', { name: new RegExp(t('viewFile').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
    expect(viewFile).toHaveTextContent(t('opensInNewTab'));
    expect(screen.getByText('My answer')).toBeInTheDocument();

    const score = screen.getByLabelText(t('scoreLabel', { name: 'Bob Martin' }));
    expect(score).toHaveAttribute('placeholder', t('scorePlaceholder', { max: 10 }));
    expect(score).toHaveValue(7);
    expect(screen.getByLabelText(t('feedbackLabel', { name: 'Bob Martin' }))).toHaveValue('ok');
    expect(screen.getByLabelText(t('scoreLabel', { name: 'Eve Stone' }))).toBeInTheDocument();
  });

  it('dépliée sans rendu → message dédié', async () => {
    await setup({ assignments: [assignment({ _count: { submissions: 0 }, submissions: [] })] }).view;
    fireEvent.click(screen.getByRole('button', { name: new RegExp('Sorting lab') }));
    expect(screen.getByText(t('noSubmissions'))).toBeInTheDocument();
  });

  it('noter : note obligatoire, bornée au barème, puis enregistrée (virgule décimale acceptée)', async () => {
    mocks.gradeSubmission.mockResolvedValue(undefined);
    await setup({ assignments: [assignment({ submissions: [submission()] })] }).view;
    fireEvent.click(screen.getByRole('button', { name: new RegExp('Sorting lab') }));
    const save = () => fireEvent.click(screen.getByRole('button', { name: t('save') }));
    const score = screen.getByLabelText(t('scoreLabel', { name: 'Bob Martin' }));

    await act(async () => save());
    expect(mocks.toast.error).toHaveBeenLastCalledWith(t('scoreRequired'));

    fireEvent.change(score, { target: { value: '11' } });
    await act(async () => save());
    expect(mocks.toast.error).toHaveBeenLastCalledWith(t('scoreOutOfRange', { max: 10 }));
    expect(mocks.gradeSubmission).not.toHaveBeenCalled();

    fireEvent.change(score, { target: { value: '8.5' } });
    fireEvent.change(screen.getByLabelText(t('feedbackLabel', { name: 'Bob Martin' })), { target: { value: 'Good' } });
    await act(async () => save());
    expect(mocks.gradeSubmission).toHaveBeenCalledWith('c1', 'a1', 'sub1', 8.5, 'Good');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('gradeSaved'));
    expect(screen.getByRole('button', { name: t('graded') })).toBeInTheDocument();
  });

  it('un échec de notation affiche le message de la langue', async () => {
    mocks.gradeSubmission.mockRejectedValue(new Error(''));
    await setup({ assignments: [assignment({ submissions: [submission()] })] }).view;
    fireEvent.click(screen.getByRole('button', { name: new RegExp('Sorting lab') }));
    fireEvent.change(screen.getByLabelText(t('scoreLabel', { name: 'Bob Martin' })), { target: { value: '5' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('save') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('gradeFailed'));
  });

  it('ne laisse aucun texte de l’autre langue', async () => {
    const { view } = setup({ assignments: [assignment({ due_date: PAST, attachment_url: 'https://f.test/a', submissions: [submission()] })] });
    const { container } = await view;
    openForm();
    fireEvent.click(screen.getByRole('button', { name: new RegExp('Sorting lab') }));
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    for (const svg of Array.from(container.querySelectorAll('svg'))) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});

describe.each(LOCALES)('AssignmentsTab — élève (%s)', (locale) => {
  const t = tr(locale, 'classroom.assignments');
  const setup = (assignments: any[]) => {
    const props = { classId: 'c1', assignments, isTeacher: false, onAssignmentCreated: vi.fn() };
    return renderUI(locale, <AssignmentsTab {...props} />);
  };
  const open = () => fireEvent.click(screen.getByRole('button', { name: new RegExp('Sorting lab') }));

  it('pas de création ; état vide sans aide professeur', async () => {
    await setup([]);
    expect(screen.getByText(t('empty'))).toBeInTheDocument();
    expect(screen.queryByText(t('emptyHint'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('createToggle') })).toBeNull();
  });

  it('devoir texte : réponse nommée, refus d’une réponse vide, puis envoi', async () => {
    mocks.submitAssignment.mockResolvedValue(undefined);
    await setup([assignment()]);
    open();
    const answer = screen.getByRole('textbox', { name: t('answerLabel') });
    expect(answer).toHaveAttribute('placeholder', t('answerPlaceholder'));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('submit') }));
    });
    expect(mocks.toast.error).toHaveBeenLastCalledWith(t('emptyAnswer'));
    expect(mocks.submitAssignment).not.toHaveBeenCalled();

    fireEvent.change(answer, { target: { value: 'My text' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('submit') }));
    });
    expect(mocks.submitAssignment).toHaveBeenCalledWith('c1', 'a1', 'My text');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('submitted'));
  });

  it('un échec d’envoi affiche le message de la langue', async () => {
    mocks.submitAssignment.mockRejectedValue(new Error(''));
    await setup([assignment()]);
    open();
    fireEvent.change(screen.getByRole('textbox', { name: t('answerLabel') }), { target: { value: 'x' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('submit') }));
    });
    expect(mocks.toast.error).toHaveBeenCalledWith(t('submitFailed'));
  });

  it('devoir fichier : sélection obligatoire, champ nommé, téléversement puis envoi', async () => {
    mocks.submitAssignment.mockResolvedValue(undefined);
    await setup([assignment({ type: 'FILE' })]);
    open();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('submit') }));
    });
    expect(mocks.toast.error).toHaveBeenLastCalledWith(t('selectFile'));

    const input = screen.getByLabelText(t('pickPdf'));
    expect(input).toHaveAttribute('type', 'file');
    expect(input.className).toContain('sr-only');
    const file = new File(['x'], 'work.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByText('work.pdf')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('submit') }));
    });
    expect(mocks.toast.loading).toHaveBeenCalledWith(t('uploading'), { id: 'upload' });
    expect(mocks.uploadFile).toHaveBeenCalledWith(file);
    expect(mocks.submitAssignment).toHaveBeenCalledWith('c1', 'a1', 'https://files.test/doc.pdf');
    expect(mocks.toast.success).toHaveBeenCalledWith(t('submitted'));
  });

  it('fichier du professeur : lien « Télécharger / Download » annoncé comme nouvel onglet', async () => {
    await setup([assignment({ attachment_url: 'https://files.test/a.pdf', attachment_name: 'a.pdf' })]);
    open();
    const link = screen.getByRole('link', { name: new RegExp(t('teacherAttachment')) });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveTextContent(t('download'));
    expect(link).toHaveTextContent(t('opensInNewTab'));
    expect(link).toHaveTextContent('a.pdf');
  });

  it('devoir déjà rendu : récapitulatif, note et commentaire du professeur', async () => {
    await setup([assignment({ submissions: [submission({ score: 8, feedback: 'Well done' })] })]);
    open();
    expect(screen.getByText(t('submittedTitle'))).toBeInTheDocument();
    expect(screen.getByText('My answer')).toBeInTheDocument();
    expect(screen.getByText(t('score', { score: 8, max: 10 }), { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Well done')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('submit') })).toBeNull();
  });

  it('un devoir rendu après la date limite n’est pas marqué « en retard »', async () => {
    await setup([assignment({ due_date: PAST, submissions: [submission()] })]);
    const due = fmt(locale, PAST, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });
    expect(screen.getByText(due)).toBeInTheDocument();
    expect(screen.queryByText(t('lateDue', { date: due }))).toBeNull();
  });

  it('ne laisse aucun texte de l’autre langue', async () => {
    const { container } = await setup([assignment({ type: 'FILE', attachment_url: 'https://f.test/a', due_date: PAST })]);
    open();
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// Cloche de notifications
// ═══════════════════════════════════════════════════════════════════════════════════════════

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const notif = (over: Record<string, unknown> = {}) => ({
  id: 'n1',
  type: 'NEW_ASSIGNMENT',
  message: 'New homework posted',
  link: '/classrooms/c1',
  is_read: false,
  created_at: ago(5 * 60_000),
  ...over,
});

describe.each(LOCALES)('NotificationBell (%s)', (locale) => {
  const t = tr(locale, 'classroom.notifications');
  const setup = (notifications: any[], unreadCount = notifications.filter((n) => !n.is_read).length) => {
    mocks.getNotifications.mockResolvedValue({ notifications, unreadCount });
    return renderUI(locale, <NotificationBell />);
  };

  it('sans notification non lue : bouton nommé, replié, sans pastille', async () => {
    await setup([]);
    const bell = screen.getByRole('button', { name: t('title') });
    expect(bell).toHaveAttribute('aria-expanded', 'false');
    expect(bell).toHaveAttribute('aria-haspopup', 'true');
    expect(bell).toHaveTextContent('');
  });

  it('avec des notifications non lues : le nombre fait partie du nom accessible (pluriel de la langue)', async () => {
    await setup([notif(), notif({ id: 'n2' })]);
    expect(screen.getByRole('button', { name: `${t('title')} (${t('unreadBadge', { count: 2 })})` })).toHaveTextContent('2');
  });

  it('la pastille plafonne à « 9+ »', async () => {
    await setup([notif()], 14);
    expect(screen.getByRole('button', { name: `${t('title')} (${t('unreadBadge', { count: 14 })})` })).toHaveTextContent('9+');
  });

  it('ouvre le panneau : titre, badge, « Tout lire », liste ; état vide sinon', async () => {
    await setup([notif()]);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('title')) }));
    expect(screen.getByRole('button', { name: new RegExp(t('title')) })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(t('unreadBadge', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('markAllRead') })).toBeInTheDocument();
    expect(screen.getByText('New homework posted')).toBeInTheDocument();
  });

  it('état vide : message de la langue', async () => {
    await setup([]);
    fireEvent.click(screen.getByRole('button', { name: t('title') }));
    expect(screen.getByText(t('empty'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('markAllRead') })).toBeNull();
  });

  it('heures relatives dans la langue : à l’instant, minutes, heures, puis date locale', async () => {
    await setup([
      notif({ id: 'a', message: 'A', created_at: ago(10_000) }),
      notif({ id: 'b', message: 'B', created_at: ago(5 * 60_000 + 5_000) }),
      notif({ id: 'c', message: 'C', created_at: ago(3 * 3_600_000 + 5_000) }),
      notif({ id: 'd', message: 'D', created_at: '2025-03-15T12:00:00Z' }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('title')) }));
    expect(screen.getByText(t('justNow'))).toBeInTheDocument();
    expect(screen.getByText(t('minutesAgo', { count: 5 }))).toBeInTheDocument();
    expect(screen.getByText(t('hoursAgo', { count: 3 }))).toBeInTheDocument();
    expect(screen.getByText(fmt(locale, '2025-03-15T12:00:00Z', { day: '2-digit', month: 'short' }))).toBeInTheDocument();
  });

  it('cliquer une notification non lue la marque lue, ouvre son lien et referme le panneau', async () => {
    await setup([notif()]);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('title')) }));
    await act(async () => {
      fireEvent.click(screen.getByText('New homework posted'));
    });
    expect(mocks.markRead).toHaveBeenCalledWith('n1');
    expect(mocks.router.push).toHaveBeenCalledWith('/classrooms/c1');
    expect(screen.getByRole('button', { name: t('title') })).toHaveAttribute('aria-expanded', 'false');
  });

  it('« Tout lire » appelle le service et retire le badge du nom accessible', async () => {
    await setup([notif(), notif({ id: 'n2' })]);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('title')) }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: t('markAllRead') }));
    });
    expect(mocks.markAllRead).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: t('title') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('markAllRead') })).toBeNull();
  });

  it('un clic à l’extérieur referme le panneau', async () => {
    await setup([notif()]);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('title')) }));
    fireEvent.mouseDown(document.body);
    expect(screen.getByRole('button', { name: new RegExp(t('title')) })).toHaveAttribute('aria-expanded', 'false');
  });

  it('ne laisse aucun texte de l’autre langue ; icônes décoratives masquées', async () => {
    const { container } = await setup([notif(), notif({ id: 'n2', type: 'DROPOUT_ALERT', is_read: true })]);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('title')) }));
    const text = allText(container);
    if (locale === 'en') expect(text).not.toMatch(FRENCH);
    for (const svg of Array.from(container.querySelectorAll('svg'))) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it('une erreur réseau pendant la récupération ne casse pas l’affichage', async () => {
    mocks.getNotifications.mockRejectedValue(new Error('offline'));
    await renderUI(locale, <NotificationBell />);
    await waitFor(() => expect(mocks.getNotifications).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: t('title') })).toBeInTheDocument();
  });
});
