import { useState, useCallback, useRef, useEffect } from 'react';
import { projectService, Project } from '@/services/projectService';
import { commentService } from '@/services/commentService';
import { structureService, Part, Notion } from '@/services/structureService';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';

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

    const [currentContext, setCurrentContext] = useState<{
        type: 'part' | 'chapter' | 'paragraph' | 'notion';
        projectName: string;
        partTitle: string;
        chapterTitle?: string;
        chapterId?: string;
        paraName?: string;
        paraId?: string;
        notionName?: string;
        notion?: Notion | null;
        part?: Part | null;
        chapter?: any; // ✅ Added
        paragraph?: any; // ✅ Added
    } | null>(null);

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
                window.location.href = '/login';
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
                    router.replace(`/edit?projectName=${encodeURIComponent(data.pr_name)}`);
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
        handleToggleLike
    };
};
