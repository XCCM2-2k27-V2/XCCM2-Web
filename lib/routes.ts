/**
 * @fileoverview Fichier de routage du front : toutes les adresses du projet.
 *
 * Aucune route ne doit être écrite en dur dans un autre fichier. On importe ce
 * fichier et on utilise la variable correspondante :
 *
 *   import { PAGES, API_ROUTES, apiUrl } from '@/lib/routes';
 *   router.push(PAGES.classroom(classId));                       // au lieu de `/classrooms/${classId}`
 *   fetch(apiUrl(API_ROUTES.classrooms.analytics(classId)), …);  // au lieu de `${API_BASE_URL}/api/classrooms/${classId}/analytics`
 *
 * - PAGES : pages du front (dossier app/), pour les liens et les redirections.
 * - API_ROUTES : routes de l'API (dépôt XCCM2-api, dossier src/app/api/).
 * - Une route qui contient un paramètre est une fonction. On lui passe la valeur
 *   brute : elle est encodée ici (encodeURIComponent). Ne pas l'encoder avant.
 * - Les paramètres de requête (?tab=…, ?type=…) restent ajoutés par l'appelant,
 *   sauf quand une fonction les prend en argument.
 *
 * Ajouter une page ou une route d'API : l'ajouter ici d'abord, puis l'utiliser.
 * Le test src/test/lib/routes.test.ts vérifie que chaque page déclarée existe.
 */

/** Encode un segment d'adresse (nom de projet, titre de partie, identifiant…). */
const seg = (value: string | number): string => encodeURIComponent(String(value));

/** Ajoute une chaîne de requête si elle n'est pas vide (accepte « a=1 » ou « ?a=1 »). */
/**
 * Adresse de retour sûre (paramètre ?redirect=) : seulement un chemin interne au site.
 * Refuse « //site », « /\site » et les adresses absolues (redirection ouverte sinon).
 */
export const safeRedirectPath = (value: string | null | undefined): string | null => {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
    if (/[\u0000-\u001f\\]/.test(value)) return null;
    return value;
};

export const withQuery = (path: string, query?: string | URLSearchParams | null): string => {
    const q = query ? String(query).replace(/^\?/, '') : '';
    return q ? `${path}?${q}` : path;
};

/** Adresse de l'API (sans « / » final), lue à chaque appel. Surchargeable avec NEXT_PUBLIC_API_URL. */
export const getApiBaseUrl = (): string =>
    (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim().replace(/\/$/, '');

/** Adresse de l'API au chargement du module (pour les images servies par l'API). */
export const API_BASE_URL = getApiBaseUrl();

/** Adresse complète d'une route de l'API : apiUrl(API_ROUTES.auth.login). */
export const apiUrl = (path: string): string => `${getApiBaseUrl()}${path}`;

/**
 * Adresse affichable d'un fichier enregistré par l'API (photo de profil, couverture).
 * Les fichiers sont désormais dans MinIO et l'API renvoie une adresse complète
 * (http://localhost:9000/xccm-uploads/…), de même que les photos Google ou GitHub :
 * elle est rendue telle quelle. Une adresse relative (« /uploads/… », ancien stockage
 * sur le disque de l'API) est complétée par l'adresse de l'API.
 */
export const mediaUrl = (path: string | null | undefined): string | undefined => {
    if (!path) return undefined;
    if (/^(https?:|data:|blob:)/i.test(path)) return path;
    return path.startsWith('/') ? apiUrl(path) : path;
};

// =============================================================================
// Pages du front
// =============================================================================
export const PAGES = {
    home: '/',
    about: '/about',
    accessibility: '/accessibilite',
    terms: '/conditions',
    privacy: '/confidentialite',
    help: '/help',
    demo: '/demo',
    community: '/community',
    creators: '/creators',
    marketplace: '/marketplace',
    templates: '/templates',
    library: '/library',
    profile: (userId: string) => `/profile/${seg(userId)}`,

    // Authentification et compte
    login: '/login',
    register: '/register',
    forgotPassword: '/forgot-password',
    resetPassword: '/reset-password',
    authCallback: '/auth/callback',
    account: '/account',
    settings: '/settings',
    invitation: (id: string) => `/invitations/${seg(id)}`,
    /** Module 9 : liaison d'un compte existant à une plateforme d'apprentissage (Moodle, Canvas…). */
    lmsLink: '/lms-link',

    // Édition et lecture
    editHome: '/edit-home',
    edit: '/edit',
    preview: '/preview',
    bookReader: '/book-reader',
    embedEditor: '/embed/editor',
    /** Module 9 : lecteur intégré dans un LMS (étudiants en lecture seule). */
    embedReader: '/embed/reader',
    sandboxPlugin: '/sandbox/plugin',

    // Analyses de l'auteur
    analytics: '/analytics',
    projectAnalytics: (projectId: string) => `/analytics/project/${seg(projectId)}`,

    // Classes
    classrooms: '/classrooms',
    classroom: (classId: string) => `/classrooms/${seg(classId)}`,
    classroomAnalytics: (classId: string) => `/classrooms/${seg(classId)}/analytics`,
    classroomStudent: (classId: string, studentId: string) =>
        `/classrooms/${seg(classId)}/analytics/${seg(studentId)}`,
    classroomProgress: (classId: string) => `/classrooms/${seg(classId)}/progress`,
    /** Correction des copies de la classe (P6) : même nom que FRONT_PAGES.classroomSubmissions de l'API. */
    classroomSubmissions: (classId: string) => `/classrooms/${seg(classId)}/submissions`,
    classroomReader: (classId: string, docId: string) => `/classrooms/${seg(classId)}/reader/${seg(docId)}`,

    // Administration
    admin: '/admin',
    adminAnalytics: '/admin/analytics',
    adminMarketplace: '/admin/marketplace',
    adminProjects: '/admin/projects',
    adminPublished: '/admin/published',
    adminSettings: '/admin/settings',
    adminTemplates: '/admin/templates',
    adminUsers: '/admin/users',
} as const;

/**
 * Débuts d'adresse qui couvrent plusieurs pages (tests pathname.startsWith(...)),
 * par exemple pour masquer l'en-tête dans les pages intégrées (/embed/...).
 */
export const PAGE_PREFIXES = {
    auth: '/auth',
    embed: '/embed',
    sandbox: '/sandbox',
    invitations: '/invitations',
    admin: '/admin',
    classrooms: '/classrooms',
} as const;

// =============================================================================
// Routes de l'API
// =============================================================================
const project = (prName: string) => `/api/projects/${seg(prName)}`;
const part = (prName: string, partTitle: string) => `${project(prName)}/parts/${seg(partTitle)}`;
const chapter = (prName: string, partTitle: string, chapterTitle: string) =>
    `${part(prName, partTitle)}/chapters/${seg(chapterTitle)}`;
const paragraph = (prName: string, partTitle: string, chapterTitle: string, paraName: string) =>
    `${chapter(prName, partTitle, chapterTitle)}/paragraphs/${seg(paraName)}`;
const notion = (prName: string, partTitle: string, chapterTitle: string, paraName: string, notionName: string) =>
    `${paragraph(prName, partTitle, chapterTitle, paraName)}/notions/${seg(notionName)}`;
const classroom = (classId: string) => `/api/classrooms/${seg(classId)}`;
const doc = (id: string) => `/api/documents/${seg(id)}`;
const invitation = (token: string) => `/api/invitations/${seg(token)}`;

export const API_ROUTES = {
    health: '/api/health',
    docs: '/api/docs',
    contact: '/api/contact',
    newsletterSubscribe: '/api/newsletter/subscribe',
    communityFeed: '/api/community/feed',
    creatorsTop: '/api/creators/top',
    enrollments: '/api/enrollments',
    notifications: '/api/notifications',
    submissions: '/api/submissions',
    upload: '/api/upload',
    realtimeAuth: '/api/realtime/auth',
    /** Module 9 : liaison d'un compte existant à une plateforme d'apprentissage. */
    lmsLink: '/api/lms/link',

    auth: {
        login: '/api/auth/login',
        logout: '/api/auth/logout',
        register: '/api/auth/register',
        me: '/api/auth/me',
        refresh: '/api/auth/refresh',
        forgotPassword: '/api/auth/forgot-password',
        resetPassword: '/api/auth/reset-password',
        sessionToken: '/api/auth/session-token',
        bridge: '/api/auth/bridge',
        external: '/api/auth/external',
        /** Connexion par un fournisseur externe (NextAuth) : google, azure-ad, github… */
        signIn: (provider: string, callbackUrl?: string) =>
            withQuery(`/api/auth/signin/${seg(provider)}`, callbackUrl ? `callbackUrl=${seg(callbackUrl)}` : ''),
    },

    ai: {
        agent: '/api/ai/agent',
        analyzePedagogical: '/api/ai/analyze-pedagogical',
        audit: '/api/ai/audit',
        editor: '/api/ai/editor',
        socratic: '/api/ai/socratic',
    },

    admin: {
        projects: '/api/admin/projects',
        settings: '/api/admin/settings',
        stats: '/api/admin/stats',
    },

    user: {
        account: '/api/user/account',
        password: '/api/user/password',
        profile: '/api/user/profile',
        settings: '/api/user/settings',
        stats: '/api/user/stats',
        projects: '/api/user/projects',
        projectAnalytics: (projectId: string) => `/api/user/projects/${seg(projectId)}/analytics`,
    },

    users: {
        list: '/api/users',
        detail: (userId: string) => `/api/users/${seg(userId)}`,
    },

    vault: {
        list: '/api/vault',
        item: (vaultItemId: string) => `/api/vault/${seg(vaultItemId)}`,
    },

    templates: {
        list: '/api/templates',
        detail: (templateId: string) => `/api/templates/${seg(templateId)}`,
        createProject: (templateId: string) => `/api/templates/${seg(templateId)}/create-project`,
    },

    marketplace: {
        list: '/api/marketplace',
        item: (itemId: string) => `/api/marketplace/${seg(itemId)}`,
    },

    exercises: {
        list: '/api/exercises',
        detail: (exerciseId: string) => `/api/exercises/${seg(exerciseId)}`,
    },

    documents: {
        list: '/api/documents',
        /** Documents publiés par l'utilisateur connecté */
        me: '/api/documents/me',
        detail: doc,
        download: (id: string) => `${doc(id)}/download`,
        like: (id: string) => `${doc(id)}/like`,
        view: (id: string) => `${doc(id)}/view`,
    },

    invitations: {
        detail: invitation,
        accept: (token: string) => `${invitation(token)}/accept`,
        decline: (token: string) => `${invitation(token)}/decline`,
        revoke: (token: string) => `${invitation(token)}/revoke`,
    },

    classrooms: {
        list: '/api/classrooms',
        detail: classroom,
        activity: (classId: string) => `${classroom(classId)}/activity`,
        analytics: (classId: string) => `${classroom(classId)}/analytics`,
        analyticsAlerts: (classId: string) => `${classroom(classId)}/analytics/alerts`,
        analyticsStudent: (classId: string, studentId: string) =>
            `${classroom(classId)}/analytics/students/${seg(studentId)}`,
        announcements: (classId: string) => `${classroom(classId)}/announcements`,
        announcementComments: (classId: string, announcementId: string) =>
            `${classroom(classId)}/announcements/${seg(announcementId)}/comments`,
        assignments: (classId: string) => `${classroom(classId)}/assignments`,
        assignmentSubmit: (classId: string, assignmentId: string) =>
            `${classroom(classId)}/assignments/${seg(assignmentId)}/submit`,
        myProgress: (classId: string) => `${classroom(classId)}/my-progress`,
        projects: (classId: string) => `${classroom(classId)}/projects`,
        projectSync: (classId: string, projectId: string) =>
            `${classroom(classId)}/projects/${seg(projectId)}/sync`,
        readingPosition: (classId: string) => `${classroom(classId)}/reading-position`,
    },

    projects: {
        list: '/api/projects',
        detail: project,
        blame: (prName: string) => `${project(prName)}/blame`,
        comments: (prName: string) => `${project(prName)}/comments`,
        comment: (prName: string, commentId: string) => `${project(prName)}/comments/${seg(commentId)}`,
        convertToTemplate: (prName: string) => `${project(prName)}/convert-to-template`,
        export: (prName: string) => `${project(prName)}/export`,
        granule: (prName: string, id: string) => `${project(prName)}/granules/${seg(id)}`,
        granuleRevisions: (prName: string, id: string) => `${project(prName)}/granules/${seg(id)}/revisions`,
        invitations: (prName: string) => `${project(prName)}/invitations`,
        invitationsEmail: (prName: string) => `${project(prName)}/invitations/email`,
        /** Module 8 : modifier le rôle d'un collaborateur ou le retirer du projet. */
        invitation: (prName: string, invitationId: string) => `${project(prName)}/invitations/${seg(invitationId)}`,
        /** Module 8 : journal d'activité du projet. */
        activity: (prName: string) => `${project(prName)}/activity`,
        like: (prName: string) => `${project(prName)}/like`,
        move: (prName: string) => `${project(prName)}/move`,
        publish: (prName: string) => `${project(prName)}/publish`,
        reorder: (prName: string) => `${project(prName)}/reorder`,
        revisions: (prName: string) => `${project(prName)}/revisions`,
        revision: (prName: string, revId: string) => `${project(prName)}/revisions/${seg(revId)}`,
        revisionRestore: (prName: string, revId: string) => `${project(prName)}/revisions/${seg(revId)}/restore`,
        structure: (prName: string) => `${project(prName)}/structure`,
        structureBulk: (prName: string) => `${project(prName)}/structure/bulk`,

        // Granules : parties → chapitres → paragraphes → notions
        parts: (prName: string) => `${project(prName)}/parts`,
        part,
        chapters: (prName: string, partTitle: string) => `${part(prName, partTitle)}/chapters`,
        chapter,
        paragraphs: (prName: string, partTitle: string, chapterTitle: string) =>
            `${chapter(prName, partTitle, chapterTitle)}/paragraphs`,
        paragraph,
        notions: (prName: string, partTitle: string, chapterTitle: string, paraName: string) =>
            `${paragraph(prName, partTitle, chapterTitle, paraName)}/notions`,
        notion,
        notionRephrase: (prName: string, partTitle: string, chapterTitle: string, paraName: string, notionName: string) =>
            `${notion(prName, partTitle, chapterTitle, paraName, notionName)}/rephrase`,
    },
} as const;
