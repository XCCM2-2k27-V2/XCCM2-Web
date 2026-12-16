import { useState, useCallback, useRef, useEffect, type RefObject, type MutableRefObject } from 'react';
import { projectService, Project } from '@/services/projectService';
import { commentService } from '@/services/commentService';
import { structureService, Part, Notion } from '@/services/structureService';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { PAGES, withQuery } from '@/lib/routes';

export type GranuleType = 'part' | 'chapter' | 'paragraph' | 'notion';

/** Granule ouvert dans l'éditeur, avec ses ancêtres. */
export interface EditorContext {
    type: GranuleType;
    projectName: string;
    partTitle: string;
    chapterTitle?: string;
    chapterId?: string;
    paraName?: string;
    paraId?: string;
    notionName?: string;
    notion?: Notion | null;
    part?: Part | null;
    chapter?: any;
    paragraph?: any;
}

// ============= CHANGEMENT DE MODE ÉDITEUR <-> CARTE MENTALE =============

/** Clé stable d'un granule ouvert (« notion:abc »), ou null. */
export function granuleKeyOf(ctx: EditorContext | null | undefined): string | null {
    if (!ctx) return null;
    const id =
        ctx.type === 'part' ? ctx.part?.part_id :
        ctx.type === 'chapter' ? ctx.chapterId :
        ctx.type === 'paragraph' ? ctx.paraId :
        ctx.notion?.notion_id;
    return id ? `${ctx.type}:${id}` : null;
}

/** Où en était l'utilisateur dans l'éditeur au moment d'ouvrir la carte. */
export interface EditorPosition {
    granuleKey: string;
    from: number;
    to: number;
    scrollTop: number;
}

/** Vue de la carte mentale, conservée d'une ouverture à l'autre. */
export interface MindMapView {
    transform: { x: number; y: number; scale: number };
    collapsed: string[];
    /** Granule sélectionné quand la carte a été fermée. */
    selectedId: string | null;
}

/** Partie de l'API TipTap utilisée ici (facilite les tests). */
interface PositionEditor {
    isDestroyed?: boolean;
    state: { selection: { from: number; to: number }; doc: { content: { size: number }; textContent: string } };
    commands: { setTextSelection: (range: { from: number; to: number }) => boolean };
}

/** Mémorise curseur et défilement de l'éditeur. */
export function captureEditorPosition(
    editor: PositionEditor | null | undefined,
    scrollEl: HTMLElement | null | undefined,
    ctx: EditorContext | null
): EditorPosition | null {
    const granuleKey = granuleKeyOf(ctx);
    if (!granuleKey || !editor || editor.isDestroyed) return null;
    const { from, to } = editor.state.selection;
    return { granuleKey, from, to, scrollTop: scrollEl?.scrollTop ?? 0 };
}

/**
 * Remet curseur et défilement. Renvoie false si le document n'est pas encore
 * chargé (en collaboration, le contenu arrive après la synchronisation).
 */
export function applyEditorPosition(
    editor: PositionEditor | null | undefined,
    pos: EditorPosition,
    scrollEl: HTMLElement | null | undefined
): boolean {
    if (!editor || editor.isDestroyed) return false;
    const { doc } = editor.state;
    if (!doc.textContent || doc.content.size < pos.to) return false;
    editor.commands.setTextSelection({ from: pos.from, to: pos.to });
    if (scrollEl) {
        // Après le rendu du contenu, sinon la hauteur n'est pas encore la bonne
        requestAnimationFrame(() => { scrollEl.scrollTop = pos.scrollTop; });
    }
    return true;
}

/**
 * Au retour dans l'éditeur, remet le curseur et le défilement mémorisés,
 * si le granule ouvert est toujours le même.
 */
export function useRestoreEditorPosition(o: {
    editor: any;
    isMindMapOpen: boolean;
    currentContext: EditorContext | null;
    scrollRef: RefObject<HTMLElement | null>;
    positionRef: MutableRefObject<EditorPosition | null>;
    /** Abandonner si le contenu n'est toujours pas là après ce délai. */
    timeoutMs?: number;
}) {
    const { editor, isMindMapOpen, currentContext, scrollRef, positionRef, timeoutMs = 5000 } = o;
    useEffect(() => {
        const pos = positionRef.current;
        if (isMindMapOpen || !pos || !editor || editor.isDestroyed) return;
        if (pos.granuleKey !== granuleKeyOf(currentContext)) {
            positionRef.current = null; // autre granule ouvert depuis la carte : on part du début
            return;
        }
        let finished = false;
        const stop = () => {
            finished = true;
            editor.off?.('update', tryApply);
            clearTimeout(timer);
            positionRef.current = null;
        };
        const tryApply = () => {
            if (!finished && applyEditorPosition(editor, pos, scrollRef.current)) stop();
        };
        const timer = setTimeout(stop, timeoutMs);
        editor.on?.('update', tryApply);
        tryApply();
        return () => {
            finished = true;
            editor.off?.('update', tryApply);
            clearTimeout(timer);
        };
    }, [editor, isMindMapOpen, currentContext, scrollRef, positionRef, timeoutMs]);
}

export const useEditorState = (
    projectName: string | null,
    guestMode = false,
    /** Moodle / iframe : crée le projet s'il n'existe pas encore */
    autoCreateIfMissing = false,
) => {
    const t = useTranslations('editor');

    const [projectData, setProjectData] = useState<any | null>(null);
    const [comments, setComments] = useState<any[]>([]);
    const [commentRole, setCommentRole] = useState<string>(''); // '' tant que non chargé
    const [isFetchingComments, setIsFetchingComments] = useState(false);
    const [structure, setStructure] = useState<Part[]>([]);
    const [isLoading, setIsLoading] = useState(!guestMode);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (guestMode) setIsLoading(false);
    }, [guestMode]);
    const [isImporting, setIsImporting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [currentContext, setCurrentContext] = useState<EditorContext | null>(null);

    const [editorContent, setEditorContent] = useState('');
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [likes, setLikes] = useState(0);
    const [isLiked, setIsLiked] = useState(false);

    const [textFormat, setTextFormat] = useState({
        font: 'Calibri',
        fontSize: '11',
        color: '#000000'
    });

    const lastRenamedTo = useRef<string | null>(null);

    // Changement de mode : ce qu'on retrouve en passant de l'un à l'autre
    const [isMindMapOpen, setIsMindMapOpen] = useState(false);
    const editorPositionRef = useRef<EditorPosition | null>(null);
    const mindMapViewRef = useRef<MindMapView | null>(null);

    /** Passe à la carte mentale en mémorisant la position dans l'éditeur. */
    const openMindMap = useCallback((editor: PositionEditor | null, scrollEl: HTMLElement | null) => {
        editorPositionRef.current = captureEditorPosition(editor, scrollEl, currentContext);
        setIsMindMapOpen(true);
    }, [currentContext]);

    const closeMindMap = useCallback(() => setIsMindMapOpen(false), []);

    const fetchComments = useCallback(async () => {
        if (!projectName) return;
        try {
            setIsFetchingComments(true);
            const result = await commentService.getComments(projectName);
            setComments(result.comments);
            setCommentRole(result.role || '');
        } catch (err: any) {
            console.error('[fetchComments]', err?.message ?? err);
            // Ne pas vider les commentaires déjà affichés si le re-fetch échoue
        } finally {
            setIsFetchingComments(false);
        }
    }, [projectName]);

    const loadProject = useCallback(async (isSilent = false) => {
        if (!projectName) return null;
        try {
            if (!isSilent) setIsLoading(true);
            setError('');

            // Embed Moodle : get ou create explicite (ne dépend plus du libellé d'erreur)
            let project;
            if (autoCreateIfMissing && !guestMode) {
                project = await projectService.ensureProjectExists(projectName);
            } else {
                project = await projectService.getProjectByName(projectName);
            }

            setProjectData(project);
            setLikes(0);

            fetchComments();

            const parts = await structureService.getProjectStructureOptimized(project.pr_name);
            setStructure(parts);

            if (!isSilent) setIsLoading(false);
            return parts;
        } catch (err: any) {
            if (err.message && err.message.includes('Token invalide ou expiré')) {
                if (autoCreateIfMissing) {
                    setError('Session invalide. Rechargez la page depuis Moodle.');
                    if (!isSilent) setIsLoading(false);
                    return null;
                }
                toast.error('⚠️ Votre session a expiré. Veuillez vous reconnecter.');
                window.location.href = PAGES.login;
                return null;
            }
            setError(err.message || 'Erreur lors du chargement du projet');
            if (!isSilent) setIsLoading(false);
            return null;
        }
    }, [projectName, fetchComments, autoCreateIfMissing, guestMode]);

    const handleUpdateProjectSettings = async (data: Partial<Project>, router: any) => {
        if (!projectData || !projectName) return;
        try {
            if (data.pr_name && data.pr_name !== projectName) {
                lastRenamedTo.current = data.pr_name;
            }

            const updated = await projectService.updateProject(projectName, data);
            setProjectData(updated);

            if (data.pr_name && data.pr_name !== projectName) {
                const url = new URL(window.location.href);
                url.searchParams.set('projectName', data.pr_name);
                window.history.replaceState(null, '', url.toString());
                // Hors embed uniquement : naviguer vers /edit
                if (!autoCreateIfMissing) {
                    router.replace(withQuery(PAGES.edit, `projectName=${encodeURIComponent(data.pr_name)}`));
                }
                toast.success("Projet renommé avec succès");
            } else {
                toast.success("Paramètres mis à jour");
            }
        } catch (err: any) {
            toast.error("Erreur mise à jour: " + err.message);
            lastRenamedTo.current = null;
        }
    };

    const handleToggleLike = async () => {
        if (!projectData) return;
        const previousLikes = likes;
        const previousIsLiked = isLiked;

        setLikes(prev => isLiked ? prev - 1 : prev + 1);
        setIsLiked(prev => !prev);

        try {
            const result = await projectService.toggleLike(projectData.pr_name);
            setLikes(result.likes);
            setIsLiked(result.isLiked);
        } catch (err) {
            setLikes(previousLikes);
            setIsLiked(previousIsLiked);
            toast.error("Erreur lors du like");
        }
    };

    return {
        projectData, setProjectData,
        comments, setComments,
        commentRole,
        isFetchingComments,
        structure, setStructure,
        isLoading, setIsLoading,
        isSaving, setIsSaving,
        isImporting, setIsImporting,
        error, setError,
        currentContext, setCurrentContext,
        editorContent, setEditorContent,
        hasUnsavedChanges, setHasUnsavedChanges,
        likes, setLikes,
        isLiked, setIsLiked,
        textFormat, setTextFormat,
        fetchComments,
        loadProject,
        lastRenamedTo,
        handleUpdateProjectSettings,
        handleToggleLike,
        isMindMapOpen,
        openMindMap,
        closeMindMap,
        editorPositionRef,
        mindMapViewRef,
    };
};
