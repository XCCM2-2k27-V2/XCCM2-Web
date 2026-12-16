"use client";

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { focusCommentAnchor } from '@/extensions/CommentAnchorHighlight';

// Hooks
import { useAuth } from '@/context/AuthContext';
import { useTranslations } from 'next-intl';
import { useRealtimeSync, type ProjectMember } from '@/hooks/useRealtimeSync';
import { useEditorCommands } from '@/hooks/useEditorCommands';
import { useKeyboardShortcuts, shortcutsFromCatalog } from '@/hooks/useKeyboardShortcuts';
import { useSocraticAnalysis } from '@/hooks/useSocraticAnalysis';
import { useEditorHistory } from '@/hooks/useEditorHistory';
import { useNotionMentions } from '@/hooks/useNotionMentions';
import { useEditorSyncStatus } from '@/hooks/useCollaborativeEditor';
import { useEditorState, useRestoreEditorPosition, type GranuleType } from './hooks/useEditorState';
import { useEditorModals } from './hooks/useEditorModals';
import { useEditorCollaboration } from './hooks/useEditorCollaboration';
import { useEditorPersistence } from './hooks/useEditorPersistence';
import { useGranuleNavigation } from './hooks/useGranuleNavigation';
import { useGranuleImport } from './hooks/useGranuleImport';
import { useStructureActions } from './hooks/useStructureActions';
import { useNotionRestore } from './hooks/useNotionRestore';
import { useSidebarResize } from './hooks/useSidebarResize';

// Composants
import TableOfContents from '@/components/Editor/TableOfContents';
import EditorToolbar from '@/components/Editor/EditorToolBar';
import EditorArea from '@/components/Editor/EditorArea';
import RightPanel from '@/components/Editor/RightPanel';
import ShareOverlay from '@/components/Editor/ShareOverlay';
import PublishToMarketplaceModal from '@/components/Editor/PublishToMarketplaceModal';
import { MindMapWorkspace, type MindMapWorkspaceHandle } from '@/components/Editor/MindMapWorkspace';
import { NotionMentionPicker } from '@/components/Editor/NotionMentionPicker';
import { NotionHistoryPanel } from '@/components/Editor/NotionHistoryPanel';
import EditorHeader from './components/EditorHeader';
import EditorSidebar from './components/EditorSidebar';
import BlameBadge from './components/BlameBadge';
import CourseAuthorsBar from './components/CourseAuthorsBar';
import NotionBacklinks from './components/NotionBacklinks';
import CreationModals from './components/Modals/CreationModals';
import DeleteModal from './components/Modals/DeleteModal';
import EditorSkeletonView from './components/EditorSkeletonView';

// Services et utilitaires
import { commentService } from '@/services/commentService';
import { granuleRevisionService, type BlameMap, type CourseAuthorship } from '@/services/granuleRevisionService';
import { useOnboarding } from '@/context/OnboardingContext';
import { editorTour } from '@/data/tours/editor.tour';
import { hasSubstantialHtml, isEmptyEditorHtml, lookupDbHtmlForContext } from '@/lib/editorContentUtils';
import { contextGranuleId, findGranuleTitle, flattenNotions, resolveGranuleById } from './lib/granuleLookup';
import { applyFormatCommand, editorCan, editorPlaceholder, pickAndInsertImage } from './lib/editorCommands';
import '../../styles/view-transitions.css';
import { PAGES, withQuery } from '@/lib/routes';

export function XCCM2Editor({ isEmbedded = false, guestMode = false }: { isEmbedded?: boolean; guestMode?: boolean }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const projectName = searchParams.get('projectName');
  const t = useTranslations('editor');
  const { user: authUser, getAuthToken } = useAuth();
  const { autoStartTour } = useOnboarding();

  useEffect(() => {
    autoStartTour(editorTour);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── État du projet et du granule ouvert ────────────────────────────────────
  const {
    projectData,
    comments, setComments,
    commentRole,
    structure, setStructure,
    isLoading,
    isSaving, setIsSaving,
    isImporting,
    error,
    currentContext, setCurrentContext,
    editorContent, setEditorContent,
    hasUnsavedChanges, setHasUnsavedChanges,
    textFormat, setTextFormat,
    loadProject,
    fetchComments,
    handleUpdateProjectSettings,
    isMindMapOpen, openMindMap, closeMindMap,
    editorPositionRef, mindMapViewRef,
  } = useEditorState(projectName, guestMode, isEmbedded);
  const projectLabel = projectData?.pr_name || '';
  // Module 8 : rôle de collaboration (GET /projects/:name → collaboration_role, ou GET /comments → role).
  const collaborationRole: 'OWNER' | 'EDITOR' | 'COMMENTATOR' | 'VIEWER' =
    projectData?.collaboration_role || (projectData?.user_role === 'VIEWER' ? 'VIEWER' : '') || (commentRole as any) || 'OWNER';
  /** Lecteur ou commentateur : l'éditeur n'accepte aucune modification. */
  const isReadOnly = !guestMode && (collaborationRole === 'COMMENTATOR' || collaborationRole === 'VIEWER');

  // Commentaires en fils (réponses imbriquées) : ajout, mise à jour et suppression dans l'arbre
  const insertCommentInTree = useCallback((list: any[], incoming: any): any[] => {
    if (list.some((item) => item.comment_id === incoming.comment_id)) return list;
    if (!incoming.parent_comment_id) return [incoming, ...list];
    return list.map((item) => {
      if (item.comment_id === incoming.parent_comment_id) {
        // Les réponses d'un fil sont affichées dans l'ordre chronologique
        return { ...item, replies: [...(item.replies || []), incoming] };
      }
      if (item.replies?.length) return { ...item, replies: insertCommentInTree(item.replies, incoming) };
      return item;
    });
  }, []);
  const removeCommentFromTree = useCallback((list: any[], commentId: string): any[] => {
    return list
      .filter((item) => item.comment_id !== commentId)
      .map((item) => ({ ...item, replies: item.replies?.length ? removeCommentFromTree(item.replies, commentId) : [] }));
  }, []);
  const updateCommentInTree = useCallback((list: any[], updated: any): any[] => {
    return list.map((item) => {
      if (item.comment_id === updated.comment_id) return { ...item, ...updated, replies: item.replies || [] };
      if (item.replies?.length) return { ...item, replies: updateCommentInTree(item.replies, updated) };
      return item;
    });
  }, []);

  // Historique des changements de structure (annuler / rétablir)
  const { addAction, undo, redo, canUndo, canRedo } = useEditorHistory(50);

  // ── État de l'interface ────────────────────────────────────────────────────
  const [pulsingId, setPulsingId] = useState<string | null>(null);
  const [pendingGranule, setPendingGranule] = useState<{ type: 'part' | 'chapter' | 'paragraph' | 'notion'; content: string } | null>(null);
  const [isMobileTOCOpen, setIsMobileTOCOpen] = useState(false);
  const [isZenMode, setIsZenMode] = useState(false);
  const [rightPanel, setRightPanel] = useState<string | null>(null);
  const [exerciseRefreshKey, setExerciseRefreshKey] = useState(0);
  const [showShareOverlay, setShowShareOverlay] = useState(false);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [showMarketplaceModal, setShowMarketplaceModal] = useState(false);
  const [marketplaceGranule, setMarketplaceGranule] = useState<{ type: string; title: string; content?: string } | null>(null);
  const [blameMap, setBlameMap] = useState<BlameMap>({});
  // Module 8 : auteur initial du cours et personnes qui l'ont modifié ensuite
  const [courseAuthors, setCourseAuthors] = useState<CourseAuthorship | null>(null);
  const [tiptapEditor, setTiptapEditor] = useState<any>(null);
  /** Incrémenté pour recréer l'éditeur (nouvelle session collaborative). */
  const [collabSessionKey, setCollabSessionKey] = useState(0);
  const remountEditor = useCallback(() => setCollabSessionKey((k) => k + 1), []);
  const editorRef = useRef<HTMLDivElement>(null);
  /** Zone qui défile autour de l'éditeur (position retrouvée au retour de la carte). */
  const editorScrollRef = useRef<HTMLElement>(null);
  /** Carte mentale ouverte : son brouillon est enregistré par Ctrl+S et avant fermeture. */
  const mindMapRef = useRef<MindMapWorkspaceHandle>(null);
  const sidebar = useSidebarResize(320);

  const allNotions = useMemo(() => flattenNotions(structure), [structure]);
  const mentions = useNotionMentions({
    editor: tiptapEditor,
    notions: allNotions,
    currentNotionId: currentContext?.notion?.notion_id,
    onOpen: (id) => selectFromToc('notion', id),
  });

  // ── Module 8 : ancrage des commentaires ────────────────────────────────────
  const commentAnchor = useMemo(() => {
    const ctx: any = currentContext;
    if (!ctx) return null;
    switch (ctx.type) {
      case 'notion':
        return ctx.notion?.notion_id ? { type: 'notion' as const, id: ctx.notion.notion_id, label: ctx.notion.notion_name || ctx.notionName || '' } : null;
      case 'paragraph':
        return ctx.paraId ? { type: 'paragraph' as const, id: ctx.paraId, label: ctx.paraName || '' } : null;
      case 'chapter':
        return ctx.chapterId ? { type: 'chapter' as const, id: ctx.chapterId, label: ctx.chapterTitle || '' } : null;
      case 'part':
        return ctx.part?.part_id ? { type: 'part' as const, id: ctx.part.part_id, label: ctx.partTitle || '' } : null;
      default:
        return null;
    }
  }, [currentContext]);

  const getCommentSelection = useCallback(() => {
    const state = tiptapEditor?.state;
    if (!state || state.selection.empty) return null;
    const { from, to } = state.selection;
    return { text: state.doc.textBetween(from, to, ' '), from, to };
  }, [tiptapEditor]);

  // Clic sur un commentaire ancré : une fois le granule ouvert, on surligne le passage commenté.
  // Le contenu peut arriver après l'ouverture (synchronisation temps réel) : on réessaie un court instant.
  const [pendingAnchor, setPendingAnchor] = useState<{ text: string; start?: number | null; nonce: number } | null>(null);
  useEffect(() => {
    if (!pendingAnchor || !tiptapEditor) return;
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts++;
      if (focusCommentAnchor(tiptapEditor, pendingAnchor.text, pendingAnchor.start)) {
        window.clearInterval(timer);
        setPendingAnchor(null);
      } else if (attempts >= 16) {
        window.clearInterval(timer);
        setPendingAnchor(null);
        toast("Le passage commenté a été modifié depuis : il n'apparaît plus tel quel dans le texte.", { icon: 'ℹ️' });
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [pendingAnchor, tiptapEditor]);

  const refreshBlame = useCallback(() => {
    if (!projectName || guestMode) return;
    granuleRevisionService
      .getAuthorship(projectName)
      .then(({ blame, course }) => {
        setBlameMap(blame);
        setCourseAuthors(course);
      })
      .catch(() => {});
  }, [projectName, guestMode]);

  // ── Modales de création et de suppression ──────────────────────────────────
  const modals = useEditorModals(projectName, structure, setStructure, loadProject, setPendingGranule, setPulsingId, addAction);
  const { handleCreatePart, handleCreateChapter, handleCreateParagraph, handleCreateNotion, handleDelete } = modals;

  // ── Collaboration temps réel (Synapse) ─────────────────────────────────────
  const collab = useEditorCollaboration({ currentContext, authUser, getAuthToken, tiptapEditor });

  // ── Enregistrement ─────────────────────────────────────────────────────────
  const persistence = useEditorPersistence({
    projectName,
    isEmbedded,
    currentContext,
    editorContent,
    setEditorContent,
    structure,
    setStructure,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    isSaving,
    setIsSaving,
    isImporting,
    synapseDocId: collab.synapseDocId,
    synapseSynced: collab.isSynced,
    readOnly: isReadOnly,
    tiptapEditor,
    remountEditor,
    onSaved: refreshBlame,
  });
  const { handleSave, saveGranuleHtml, saveError, markContextChanged, markSavedNow, agentSessionActiveRef } = persistence;

  /** Le granule n'a pas pu être enregistré : on y reste pour ne pas perdre le texte. */
  const warnUnsavedBlocked = useCallback(() => {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    toast.error(
      offline
        ? "Hors ligne : ce granule n'est pas encore enregistré. Vous y restez jusqu'au retour du réseau."
        : "L'enregistrement a échoué : vous restez sur ce granule pour ne pas perdre votre texte. Réessayez.",
      { id: 'unsaved-blocked' },
    );
  }, []);

  // État affiché dans l'en-tête : réseau, enregistrement, collaboration
  const { status: syncStatus, isOnline } = useEditorSyncStatus({
    isSaving: isSaving || persistence.isAutoSaving,
    saveError,
    hasUnsavedChanges,
    collaborationExpected: !!collab.synapseDocId,
    connectionStatus: collab.connectionStatus,
  });

  // Retour du réseau : enregistrer tout de suite ce qui ne l'a pas été
  const wasOnline = useRef(isOnline);
  useEffect(() => {
    if (isOnline && !wasOnline.current && (hasUnsavedChanges || saveError)) handleSave('auto');
    wasOnline.current = isOnline;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const handleAgentRunningChange = useCallback((running: boolean) => {
    agentSessionActiveRef.current = running;
  }, [agentSessionActiveRef]);

  // ── Navigation entre granules ──────────────────────────────────────────────
  const { selectGranule, selectByTitles, selectSynapseDoc, openResolved } = useGranuleNavigation({
    structure,
    projectName: projectLabel,
    hasUnsavedChanges,
    setCurrentContext,
    setEditorContent,
    setHasUnsavedChanges,
    save: handleSave,
    markContextChanged,
    onNavigated: () => setIsMobileTOCOpen(false),
    onRemountEditor: remountEditor,
    onBlocked: warnUnsavedBlocked,
  });

  /** Options de toute navigation lancée par l'utilisateur : on enregistre d'abord. */
  const userNavigation = { saveFirst: true, animate: true, remountEditor: true } as const;

  /** Sélection depuis la table des matières : enregistre puis ouvre avec animation. */
  const selectFromToc = (type: GranuleType, id: string | undefined) => {
    if (id) selectGranule(type, id, userNavigation);
  };

  // Retour de la carte mentale : curseur et défilement retrouvés (même granule)
  useRestoreEditorPosition({
    editor: tiptapEditor,
    isMindMapOpen,
    currentContext,
    scrollRef: editorScrollRef,
    positionRef: editorPositionRef,
  });

  // Clic sur un avatar : aller au curseur si même granule, sinon ouvrir son granule
  const handleProjectMemberClick = useCallback((member: ProjectMember) => {
    if (member.granuleId === collab.synapseDocId) {
      const user = collab.connectedUsers.find((u) => u.id === member.userId);
      if (user?.cursor) { collab.scrollToUserCursor(user); return; }
    }
    if (member.granuleId) selectSynapseDoc(member.granuleId, { saveFirst: true, animate: true, remountEditor: true });
  }, [collab, selectSynapseDoc]);

  // ── Import et actions sur la structure ─────────────────────────────────────
  const importer = useGranuleImport({
    projectName,
    guestMode,
    structure,
    currentContext,
    loadProject,
    setPendingGranule,
    setPulsingId,
    openResolved,
  });
  const { handleRename, handleReorder, handleMove } = useStructureActions({
    projectName, structure, setStructure, loadProject, addAction,
  });

  const handlePublishToMarketplace = (type: string, id: string, title: string) => {
    const resolved = resolveGranuleById(structure, type as GranuleType, id, projectLabel);
    let content = '';
    if (resolved) {
      const { context } = resolved;
      if (type === 'notion') content = context.notion?.notion_content || '';
      else if (type === 'part') content = JSON.stringify(context.part);
      else if (type === 'chapter') content = JSON.stringify(context.chapter);
      else if (type === 'paragraph') content = JSON.stringify(context.paragraph);
    }
    setMarketplaceGranule({ type, title, content });
    setShowMarketplaceModal(true);
  };

  const restoreNotionVersion = useNotionRestore({
    projectName,
    currentContext,
    setCurrentContext,
    setStructure,
    setEditorContent,
    setHasUnsavedChanges,
    tiptapEditor,
    markSavedNow,
    remountEditor,
    onRestored: () => {
      setShowHistoryPanel(false);
      refreshBlame();
    },
  });

  // ── Analyse socratique ─────────────────────────────────────────────────────
  const {
    feedback: socraticFeedback,
    analyzeDebounced,
    setFeedback: setSocraticFeedback,
    bloomScore,
    isAnalyzing,
    analyzeContent,
  } = useSocraticAnalysis(currentContext?.type === 'notion' ? currentContext.notion?.notion_id : null);

  const mappedSocraticFeedback = useMemo(() => socraticFeedback.map((f) => ({
    id: f.id,
    from: f.sentenceStart,
    to: f.sentenceEnd,
    color: f.highlightColor,
    severity: f.severity,
    comment: f.comment,
  })), [socraticFeedback]);

  useEffect(() => {
    if (editorContent && editorContent.length > 50 && !isImporting) analyzeDebounced(editorContent);
  }, [editorContent, analyzeDebounced, isImporting]);

  // ── Raccourcis et commandes ────────────────────────────────────────────────
  useEditorCommands({
    onSave: () => saveShortcut(),
    onPreview: () => { if (!isEmbedded) router.push(withQuery(PAGES.preview, `projectName=${encodeURIComponent(projectName ?? "")}`)); },
    onShare: () => { if (!isEmbedded) setShowShareOverlay(true); },
    onExport: () => { if (!isEmbedded) router.push(withQuery(PAGES.preview, `projectName=${encodeURIComponent(projectName ?? "")}`)); },
    onToggleZen: () => setIsZenMode((prev) => !prev),
    onToggleMindMap: () => toggleMindMap(),
    onShowShortcuts: () => setRightPanel('tutorial'),
  });

  /** Ouvre la carte après avoir enregistré le texte en cours (sinon la carte montrerait l'ancien). */
  const openMindMapSafely = async () => {
    if (isMindMapOpen) return;
    if (hasUnsavedChanges && !(await handleSave('navigate'))) {
      warnUnsavedBlocked();
      return;
    }
    openMindMap(tiptapEditor, editorScrollRef.current);
  };
  /** Ferme la carte après avoir enregistré le texte de son panneau d'édition. */
  const closeMindMapSafely = async () => {
    if (mindMapRef.current && !(await mindMapRef.current.flushDraft())) return;
    closeMindMap();
  };
  /** Bascule éditeur <-> carte mentale, en mémorisant la position dans le texte. */
  const toggleMindMap = () => (isMindMapOpen ? closeMindMapSafely() : openMindMapSafely());
  /** Ctrl+S : dans la carte, enregistre le texte du panneau d'édition. */
  const saveShortcut = () => (isMindMapOpen && mindMapRef.current ? mindMapRef.current.flushDraft() : handleSave('manual'));
  const togglePanel = (id: string) => setRightPanel((prev) => (prev === id ? null : id));

  /** Ouvre la notion précédente ou suivante dans l'ordre du cours. */
  const goToSiblingNotion = (step: 1 | -1) => {
    if (allNotions.length === 0) return;
    const currentId = currentContext?.type === 'notion' ? currentContext.notion?.notion_id : undefined;
    const index = allNotions.findIndex((n) => n.notion_id === currentId);
    const target = index === -1 ? (step === 1 ? allNotions[0] : undefined) : allNotions[index + step];
    if (target) selectFromToc('notion', target.notion_id);
  };

  // Raccourcis clavier de l'éditeur (liste complète : SHORTCUT_CATALOG)
  // Ctrl+K et Alt+Z sont globaux : hooks/useGlobalKeyboardShortcuts.ts
  useKeyboardShortcuts({
    ...shortcutsFromCatalog({
      save: { handler: () => { saveShortcut(); }, allowInInputs: true },
      // Hors du texte : dans le texte, Ctrl+Z annule la frappe (géré par l'éditeur)
      undoStructure: () => undo(),
      redoStructure: () => redo(),
      shortcuts: () => setRightPanel('tutorial'),
      escape: {
        enabled: isMindMapOpen || isZenMode,
        allowInInputs: false,
        handler: () => (isMindMapOpen ? closeMindMapSafely() : setIsZenMode(false)),
      },
      mindMap: { handler: toggleMindMap, allowInInputs: true },
      prevNotion: { handler: () => goToSiblingNotion(-1), allowInInputs: true },
      nextNotion: { handler: () => goToSiblingNotion(1), allowInInputs: true },
      panelAI: { handler: () => togglePanel('ai'), allowInInputs: true },
      panelComments: { handler: () => togglePanel('comments'), allowInInputs: true },
      panelExercises: { handler: () => togglePanel('exercises'), allowInInputs: true },
      history: { handler: () => setShowHistoryPanel((v) => !v), allowInInputs: true, enabled: currentContext?.type === 'notion' },
    }),
    // F1 marche partout, « ? » seulement hors du texte (sinon on ne pourrait plus taper « ? »)
    f1: { handler: () => setRightPanel('tutorial'), allowInInputs: true },
  }, { enabled: !isLoading });

  // ── Synchronisation de la structure et des commentaires (Ably) ─────────────
  const handleStructureChange = useCallback((event: string, data?: any) => {
    if (event === 'NOTION_UPDATED' || event === 'STRUCTURE_CHANGED') {
      loadProject(true);
    } else if (event === 'EXERCISE_CHANGED') {
      setExerciseRefreshKey((k) => k + 1);
    } else if (event === 'COMMENT_ADDED') {
      const incoming = data?.comment;
      if (incoming) {
        setComments((prev) => insertCommentInTree(prev, incoming));
        toast.success('💬 Nouveau commentaire', { icon: '💬' });
      }
    } else if (event === 'COMMENT_UPDATED') {
      const incoming = data?.comment;
      if (incoming) setComments((prev) => updateCommentInTree(prev, incoming));
    } else if (event === 'COMMENT_DELETED') {
      const { commentId } = data ?? {};
      if (commentId) setComments((prev) => removeCommentFromTree(prev, commentId));
    }
  }, [insertCommentInTree, loadProject, removeCommentFromTree, setComments, updateCommentInTree]);

  const { projectMembers } = useRealtimeSync({
    projectName: projectData?.pr_name || projectName || '',
    enabled: !!(projectData?.pr_name || projectName),
    onStructureChange: handleStructureChange,
    presenceData: collab.presenceData,
  });

  // ── Chargement ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!guestMode) loadProject();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectName, guestMode]);

  useEffect(() => { refreshBlame(); }, [refreshBlame]);

  // Recharger les commentaires à chaque ouverture du panneau (le chargement
  // initial peut avoir échoué silencieusement : jeton expiré, invitation manquante…)
  useEffect(() => {
    if (rightPanel === 'comments') fetchComments();
  }, [rightPanel, fetchComments]);

  // ── Rendu ──────────────────────────────────────────────────────────────────
  if (isLoading && !projectData) return <EditorSkeletonView />;

  if (error && !projectData && !guestMode) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md p-8 bg-white rounded-2xl shadow-xl">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Erreur</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <button
            onClick={() => (isEmbedded ? loadProject() : router.push(PAGES.editHome))}
            className="px-6 py-3 bg-[#99334C] text-white rounded-xl hover:bg-[#7a283d] transition-all"
          >
            {isEmbedded ? 'Réessayer' : 'Retour'}
          </button>
        </div>
      </div>
    );
  }

  const notionId = currentContext?.type === 'notion' ? currentContext.notion?.notion_id : undefined;
  const editorKey = `${collab.collaborationData
    ? collab.collaborationData.documentId
    : `${currentContext?.type}-${(currentContext as any)?.[(currentContext?.type || '') + 'Id'] || 'no-id'}`}-${collabSessionKey}`;

  return (
    <div className="h-screen flex flex-col bg-white overflow-hidden selection:bg-[#99334C]/10 w-full max-w-[100vw]">
      {guestMode && (
        <div className="flex items-center justify-center gap-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs font-medium py-1.5 px-4 shrink-0">
          <span>Mode Démo</span>
          <span className="text-amber-500">·</span>
          <span>Les modifications ne sont pas sauvegardées. Connectez-vous pour activer la persistance.</span>
        </div>
      )}
      <div className="flex-1 flex overflow-hidden">

        {/* Sélecteur de mention de notion (menu « / » ou saisie de « @ ») */}
        <NotionMentionPicker
          isOpen={mentions.isOpen}
          onClose={mentions.close}
          notions={mentions.mentionable}
          onSelect={mentions.insert}
        />

        {/* 1. Table des matières */}
        <AnimatePresence>
          {!isZenMode && !isMindMapOpen && (isMobileTOCOpen || sidebar.width > 0) && (
            <EditorSidebar
              width={sidebar.width}
              isMobileOpen={isMobileTOCOpen}
              onCloseMobile={() => setIsMobileTOCOpen(false)}
              onStartResize={sidebar.startResize}
            >
              <TableOfContents
                projectName={projectName || ''}
                structure={structure}
                onObjectivesSaved={(type, id, objectives) => {
                  setStructure(prev => prev.map(part => {
                    if (type === 'part') return part.part_id === id ? { ...part, objectives } : part;
                    return { ...part, chapters: part.chapters?.map(ch => ch.chapter_id === id ? { ...ch, objectives } : ch) };
                  }));
                }}
                width={sidebar.width}
                onSelectNotion={(ctx) => selectFromToc('notion', ctx.notion?.notion_id)}
                onSelectPart={(ctx) => selectFromToc('part', ctx.part?.part_id)}
                onSelectChapter={(_project, _part, _chapter, chapterId) => selectFromToc('chapter', chapterId)}
                onSelectParagraph={(_project, _part, _chapter, _para, paraId) => selectFromToc('paragraph', paraId)}
                onPublishToMarketplace={handlePublishToMarketplace}
                onCreatePart={handleCreatePart}
                onCreateChapter={handleCreateChapter}
                onCreateParagraph={handleCreateParagraph}
                onCreateNotion={handleCreateNotion}
                onRename={handleRename}
                onReorder={handleReorder}
                onMove={handleMove}
                onExternalDrop={importer.handleDropGranule}
                onDelete={async (type, id) => handleDelete(type, id, findGranuleTitle(structure, type as GranuleType, id))}
                selectedPartId={currentContext?.type === 'part' ? (currentContext.part?.part_id || structure.find((p) => p.part_title === currentContext.partTitle)?.part_id) : undefined}
                selectedChapterId={currentContext?.type === 'chapter' ? currentContext.chapterId : undefined}
                selectedParagraphId={currentContext?.type === 'paragraph' ? currentContext.paraId : undefined}
                selectedNotionId={notionId}
                pulsingId={pulsingId}
                pendingGranule={pendingGranule}
                isNotionOpen={currentContext?.type === 'notion'}
                isLoading={isLoading}
              />
            </EditorSidebar>
          )}
        </AnimatePresence>

        {/* 2. Centre : en-tête, barre d'outils, zone d'édition */}
        <div className={`flex-1 flex flex-col min-w-0 h-full relative overflow-hidden bg-white dark:bg-gray-900 ${isZenMode ? 'fixed inset-0 z-[100]' : ''}`}>
          {!isZenMode && (
            <EditorHeader
              projectName={projectName || ''}
              projectData={projectData}
              currentContext={currentContext}
              t={t}
              hasUnsavedChanges={hasUnsavedChanges}
              onSave={handleSave}
              onShare={() => setShowShareOverlay(true)}
              onPreview={() => router.push(withQuery(PAGES.preview, `projectName=${encodeURIComponent(projectLabel)}`))}
              isSaving={isSaving}
              connectedUsers={collab.connectedUsers}
              localClientId={collab.localClientId}
              authUser={authUser}
              connectionStatus={collab.connectionStatus}
              onReconnect={collab.reconnect}
              syncStatus={guestMode ? undefined : syncStatus}
              lastSavedAt={persistence.lastSavedAt}
              saveError={saveError}
              onRetrySave={() => handleSave('manual')}
              onToggleMobileTOC={() => setIsMobileTOCOpen((prev) => !prev)}
              isMindMapOpen={isMindMapOpen}
              onToggleMindMap={toggleMindMap}
              onUserClick={collab.scrollToUserCursor}
              projectMembers={projectMembers}
              onProjectMemberClick={handleProjectMemberClick}
              isEmbedded={isEmbedded}
            />
          )}

          {!isMindMapOpen && (
            <EditorToolbar
              onInsertImage={() => pickAndInsertImage(tiptapEditor)}
              onFormatChange={(cmd) => {
                if (cmd.startsWith('color:')) setTextFormat((prev) => ({ ...prev, color: cmd.slice('color:'.length) }));
                applyFormatCommand(tiptapEditor, cmd);
              }}
              onFontChange={(e) => {
                const font = e.target.value;
                setTextFormat((prev) => ({ ...prev, font }));
                applyFormatCommand(tiptapEditor, `font:${font}`);
              }}
              onFontSizeChange={(e) => {
                const fontSize = e.target.value;
                setTextFormat((prev) => ({ ...prev, fontSize }));
                applyFormatCommand(tiptapEditor, `size:${fontSize}`);
              }}
              onChatToggle={() => setRightPanel((prev) => (prev === 'ai' ? null : 'ai'))}
              textFormat={textFormat}
              disabled={!currentContext || isReadOnly}
              isZenMode={isZenMode}
              onToggleZen={() => setIsZenMode((prev) => !prev)}
              // Le texte d'abord (frappe), sinon la structure (déplacement, renommage…)
              onUndo={() => (editorCan(tiptapEditor, 'undo') ? applyFormatCommand(tiptapEditor, 'undo') : undo())}
              onRedo={() => (editorCan(tiptapEditor, 'redo') ? applyFormatCommand(tiptapEditor, 'redo') : redo())}
              canUndo={canUndo || editorCan(tiptapEditor, 'undo')}
              canRedo={canRedo || editorCan(tiptapEditor, 'redo')}
              onToggleMindMap={openMindMapSafely}
            />
          )}

          <main id="editor-area" ref={editorScrollRef} className={`flex-1 overflow-y-auto relative flex flex-col ${isMindMapOpen ? 'bg-transparent' : 'bg-gray-50/50 p-4 lg:p-12'}`}>
            {isMindMapOpen && (
              <MindMapWorkspace
                ref={mindMapRef}
                projectName={projectData?.pr_name || projectName || ''}
                projectId={projectData?.pr_id || ''}
                parts={structure as any[]}
                onClose={closeMindMapSafely}
                readOnly={isReadOnly}
                selectedGranuleId={contextGranuleId(currentContext) ?? null}
                initialView={mindMapViewRef.current}
                onViewChange={(view) => { mindMapViewRef.current = view; }}
                onSaveContent={saveGranuleHtml}
                onUpdateContext={(type: string, id: string) => {
                  if (type === 'project') return;
                  selectGranule(type as GranuleType, id, { saveFirst: true });
                }}
                onCreatePart={handleCreatePart}
                onCreateChapter={handleCreateChapter}
                onCreateParagraph={handleCreateParagraph}
                onCreateNotion={handleCreateNotion}
                onRename={(type: string, id: string, name: string) => handleRename(type, id, name)}
                onDelete={(type: string, id: string, title: string) => handleDelete(type as any, id, title)}
                onMove={handleMove}
              />
            )}
            {/* L'éditeur reste monté sous la carte : un texte modifié dans la carte
                est écrit dans le document collaboratif ouvert (voir saveGranuleHtml). */}
            <div className={`max-w-4xl mx-auto min-h-full w-full ${isMindMapOpen ? 'hidden' : ''}`} aria-hidden={isMindMapOpen || undefined}>
              <CourseAuthorsBar
                course={courseAuthors}
                onOpenHistory={notionId ? () => setShowHistoryPanel(true) : undefined}
              />
              {notionId && (
                <BlameBadge entry={blameMap[notionId]} onOpenHistory={() => setShowHistoryPanel(true)} />
              )}
              {isReadOnly && (
                <div className="mx-auto mb-3 max-w-3xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
                  {collaborationRole === 'COMMENTATOR'
                    ? 'Mode commentateur : vous pouvez lire le cours et ajouter des commentaires, mais pas modifier le contenu.'
                    : 'Mode lecture seule : vous pouvez consulter ce cours sans le modifier.'}
                </div>
              )}
              <EditorArea
                key={editorKey}
                content={editorContent}
                textFormat={textFormat}
                onChange={(val, meta) => {
                  setEditorContent(val);
                  // Contenu chargé ou modifié par un autre auteur : déjà enregistré de son côté
                  if (meta?.isRemote || isReadOnly) return;
                  // Éditeur vidé alors que la base contient du texte : pas une vraie modification
                  const dbHtml = lookupDbHtmlForContext(structure, currentContext);
                  if (isEmptyEditorHtml(val) && hasSubstantialHtml(dbHtml)) return;
                  setHasUnsavedChanges(true);
                }}
                onEditorReady={setTiptapEditor}
                onDrop={isReadOnly ? () => {} : importer.handleDropGranule}
                editorRef={editorRef}
                readOnly={isReadOnly}
                placeholder={editorPlaceholder(currentContext?.type, structure.length > 0)}
                collaboration={collab.collaborationData}
                socraticFeedback={mappedSocraticFeedback as any}
                currentContext={currentContext}
                saveError={saveError}
                onRetrySave={() => handleSave('manual')}
                onRefNotion={mentions.openFromMenu}
              />
              {notionId && (
                <NotionBacklinks structure={structure} notionId={notionId} onOpen={selectFromToc} />
              )}
            </div>
          </main>
        </div>

        {/* 3. Panneau de droite (aussi en intégration Moodle) */}
        {!isZenMode && (
          <RightPanel
            activePanel={rightPanel}
            exerciseRefreshKey={exerciseRefreshKey}
            authorProjectName={projectName || projectLabel}
            onToggle={(id: string) => setRightPanel((prev) => (prev === id ? null : id))}
            comments={comments}
            onAddComment={async (c: any) => {
              const newC = await commentService.addComment(projectName!, c);
              // Ably peut livrer le commentaire avant la réponse HTTP : pas de doublon
              setComments((prev) => insertCommentInTree(prev, newC));
            }}
            onDeleteComment={async (id: string) => {
              setComments((prev) => removeCommentFromTree(prev, id));
              try {
                await commentService.deleteComment(projectName!, id);
              } catch (err) {
                fetchComments();
                throw err;
              }
            }}
            onUpdateCommentStatus={async (id: string, status: 'OPEN' | 'RESOLVED') => {
              const updated = await commentService.updateComment(projectName!, id, { status });
              setComments((prev) => updateCommentInTree(prev, updated));
            }}
            canComment={collaborationRole !== 'VIEWER'}
            commentAnchor={commentAnchor}
            getCommentSelection={getCommentSelection}
            onFocusCommentAnchor={(c: any) => setPendingAnchor({ text: c.anchor_text, start: c.anchor_start, nonce: Date.now() })}
            project={projectData}
            structure={structure}
            currentContext={currentContext}
            onUpdateProject={(data: any) => handleUpdateProjectSettings(data, router)}
            onImportFile={(newGranules: any) => {
              importer.setImportableGranules((prev) => [...newGranules, ...prev]);
              toast.success(`${newGranules.length} granules importés !`);
            }}
            granules={importer.importableGranules}
            onDragStart={importer.handleDragStart}
            socraticData={{
              feedback: socraticFeedback,
              bloomScore,
              isAnalyzing,
              analyzeContent,
              onDismissFeedback: (id: string) => setSocraticFeedback((prev) => prev.filter((f) => f.id !== id)),
            }}
            editorContent={editorContent}
            onStructureChanged={() => loadProject(true)}
            onAgentRunningChange={handleAgentRunningChange}
            onContentChanged={(content: string) => {
              setEditorContent(content);
              setHasUnsavedChanges(true);
            }}
            onNavigateToGranule={(ctx: any) => selectByTitles(ctx, userNavigation)}
          />
        )}

        {/* Modales et superpositions */}
        <CreationModals {...modals} />
        <DeleteModal
          config={modals.deleteModalConfig}
          onClose={() => modals.setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
          onConfirm={() => modals.confirmDelete(structure)}
        />
        {showHistoryPanel && currentContext?.type === 'notion' && currentContext.notion && projectName && (
          <NotionHistoryPanel
            projectName={projectName}
            notionId={currentContext.notion.notion_id}
            notionName={currentContext.notion.notion_name}
            currentContent={editorContent}
            onClose={() => setShowHistoryPanel(false)}
            onRestore={restoreNotionVersion}
          />
        )}
        {showShareOverlay && (
          <ShareOverlay projectName={projectName || ''} isOpen={showShareOverlay} onClose={() => setShowShareOverlay(false)} />
        )}
        <PublishToMarketplaceModal
          isOpen={showMarketplaceModal}
          onClose={() => setShowMarketplaceModal(false)}
          granuleData={marketplaceGranule}
        />

        {isZenMode && (
          <style jsx global>{`
            header { display: none !important; }
          `}</style>
        )}
      </div>
    </div>
  );
}
