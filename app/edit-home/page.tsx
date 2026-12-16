"use client";
import { PAGES, withQuery } from '@/lib/routes';
import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  Download,
  Share2,
  Trash2,
  Edit3,
  PenLine,
  FileText,
  Calendar,
  User,
  FolderOpen,
  Loader2,
  AlertCircle,
  X,
  BookTemplate,
  Globe,
  Users,
  ArrowRight,
  Star,
  CheckCircle,
  TrendingUp,
  GraduationCap,
  Code,
  Briefcase,
  Calculator
} from 'lucide-react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from 'next-intl';
import { projectService, Project } from '@/services/projectService';
import { structureService } from '@/services/structureService';
import { invitationService } from '@/services/invitationService';
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';
import { showToast } from '@/components/UI/CustomToast';
import { showApiError } from '@/components/UI/ErrorToast';
import { exportService } from '@/services/exportService';
import { getTemplateStructure } from '@/app/templates/TemplateData';
import { useOnboarding } from '@/context/OnboardingContext';
import Dialog from '@/components/UI/Dialog';
import { editHomeTour } from '@/data/tours/edit-home.tour';

const EditHomePage = () => {
  const t = useTranslations('editHome');
  const tc = useTranslations('common');
  const tCatalog = useTranslations('templateCatalog');
  // Langue de l'interface : sert à écrire les dates comme le lecteur les attend.
  const locale = useLocale();

  // --- États Globaux ---
  const [searchQuery, setSearchQuery] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [filterType, setFilterType] = useState<'all' | 'owned' | 'accepted' | 'pending'>('all');

  // --- États Modale Création ---
  const [isCreating, setIsCreating] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  // --- États Modale Suppression ---
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // --- États Modale Renommage ---
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [projectToRename, setProjectToRename] = useState<Project | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  // --- États Modale Écrasement ---
  const [showOverwriteModal, setShowOverwriteModal] = useState(false);
  const [creatingTemplateId, setCreatingTemplateId] = useState<number | null>(null);

  const [downloadingProjectId, setDownloadingProjectId] = useState<string | null>(null);

  const router = useRouter();
  const { user } = useAuth();
  const { autoStartTour } = useOnboarding();

  useEffect(() => {
    autoStartTour(editHomeTour);
  }, []);

  // Templates (Top 4)
  // Les textes (nom, description, niveau) ne sont plus écrits ici : ils viennent du catalogue
  // partagé « templateCatalog » (messages/fr.json et en.json), via le « slug » de chaque modèle.
  // « id » reste inchangé : il sert à retrouver la structure du cours (getTemplateStructure).
  const templates = [
    { id: 1, slug: 'university', category: 'computing', icon: GraduationCap, parts: 5, chapters: 12, difficulty: 'intermediate', rating: 4.8, downloads: 1240, author: "XCCM2 Team" },
    { id: 2, slug: 'tutorial', category: 'computing', icon: Code, parts: 3, chapters: 8, difficulty: 'beginner', rating: 4.9, downloads: 2100, author: "XCCM2 Team" },
    { id: 3, slug: 'professional', category: 'business', icon: Briefcase, parts: 4, chapters: 10, difficulty: 'intermediate', rating: 4.7, downloads: 890, author: "XCCM2 Team" },
    { id: 4, slug: 'math', category: 'math', icon: Calculator, parts: 6, chapters: 15, difficulty: 'advanced', rating: 4.6, downloads: 750, author: "XCCM2 Team" },
    { id: 5, slug: 'userGuide', category: 'documentation', icon: BookTemplate, parts: 3, chapters: 7, difficulty: 'beginner', rating: 5.0, downloads: 1, author: "Moi" },
  ] as const;

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    try {
      setIsLoading(true);
      const projectsData = await projectService.getAllProjects();
      // Un projet dont la suppression est en attente (délai d'annulation) reste masqué
      setProjects(projectsData.filter(p => !pendingDeletions.current.has(p.pr_id)));
    } catch (err: any) {
      showApiError(err, { title: t('loadFailedTitle'), retry: loadProjects });
    } finally {
      setIsLoading(false);
    }
  };

  // --- Logique de Création ---
  const handleCreateNew = async (overwrite: boolean = false) => {
    if (newProjectName.trim().length < 3) {
      toast.error(t('nameTooShort'));
      return;
    }
    try {
      setIsCreating(true);
      const newProject = await projectService.createProject({
        pr_name: newProjectName,
        overwrite
      });

      if (overwrite) {
        setProjects(prev => prev.filter(p => p.pr_name !== newProjectName));
      }

      setProjects(prev => [newProject, ...prev]);
      setShowCreateModal(false);
      setShowOverwriteModal(false);
      setNewProjectName('');
      router.push(withQuery(PAGES.edit, `projectName=${encodeURIComponent(newProject.pr_name)}`));
    } catch (err: any) {
      // Le service signale « projet déjà existant » par un message contenant 409 / « déjà » (voir module 11 :
      // ce repérage par texte est fragile si les messages de l'API changent ou sont traduits).
      const message: string = err?.message ?? '';
      if (message.includes('409') || message.includes('déjà')) {
        setShowCreateModal(false);
        setShowOverwriteModal(true);
      } else {
        toast.error(message || t('createFailed'));
      }
    } finally {
      setIsCreating(false);
    }
  };

  // --- Logique de Création par Template ---
  const handleUseTemplate = async (templateId: number, templateName: string) => {
    if (creatingTemplateId) return;

    try {
      setCreatingTemplateId(templateId);
      const timestamp = Date.now();
      const newProjectName = `${templateName} ${timestamp}`;
      const newProject = await projectService.createProject({ pr_name: newProjectName });

      const structure = getTemplateStructure(templateId, locale);

      for (let i = 0; i < structure.parts.length; i++) {
        const partData = structure.parts[i];
        await structureService.createPart(newProject.pr_name, {
          part_title: partData.title,
          part_intro: partData.intro,
          part_number: i + 1
        });

        if (partData.chapters) {
          for (let j = 0; j < partData.chapters.length; j++) {
            const chapData = partData.chapters[j];
            await structureService.createChapter(newProject.pr_name, partData.title, {
              chapter_title: chapData.title,
              chapter_number: j + 1
            });

            if (chapData.paragraphs) {
              for (let k = 0; k < chapData.paragraphs.length; k++) {
                const paraData = chapData.paragraphs[k];
                const newPara = await structureService.createParagraph(newProject.pr_name, partData.title, chapData.title, {
                  para_name: paraData.name,
                  para_number: k + 1
                });

                // --- Création des Notions si définies dans le template ---
                if (paraData.notions) {
                  for (let l = 0; l < paraData.notions.length; l++) {
                    const notionData = paraData.notions[l];
                    await structureService.createNotion(
                      newProject.pr_name,
                      partData.title,
                      chapData.title,
                      newPara.para_name, // Utiliser le vrai nom créé
                      {
                        notion_name: notionData.name,
                        notion_number: l + 1,
                        notion_content: notionData.content || ''
                      }
                    );
                  }
                }
              }
            }
          }
        }
      }

      toast.success(t('templateCreated'));
      router.push(withQuery(PAGES.edit, `projectName=${encodeURIComponent(newProject.pr_name)}`));

    } catch (error: any) {
      console.error("Error creating template project:", error);
      toast.error(t('templateFailed', { message: error.message || t('unknownError') }));
    } finally {
      setCreatingTemplateId(null);
    }
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'beginner': return 'bg-green-100 text-green-700';
      case 'intermediate': return 'bg-amber-100 text-amber-700';
      case 'advanced': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  // Suppressions en attente (annulables pendant UNDO_DELAY_MS)
  const pendingDeletions = useRef<Map<string, { timer: ReturnType<typeof setTimeout>; name: string }>>(new Map());
  const UNDO_DELAY_MS = 6000;

  // Page fermée ou rechargée pendant le délai d'annulation : la suppression annoncée
  // est envoyée tout de suite (keepalive), sinon le projet réapparaîtrait.
  useEffect(() => {
    const flushPendingDeletions = () => {
      pendingDeletions.current.forEach(({ timer, name }) => {
        clearTimeout(timer);
        projectService.deleteProject(name, { keepalive: true }).catch(() => {});
      });
      pendingDeletions.current.clear();
    };
    window.addEventListener('pagehide', flushPendingDeletions);
    return () => window.removeEventListener('pagehide', flushPendingDeletions);
  }, []);

  // --- Logique de Suppression ---
  const clickDelete = (project: Project) => {
    setProjectToDelete(project);
    setShowDeleteModal(true);
  };

  const confirmDelete = () => {
    if (!projectToDelete) return;
    const project = projectToDelete;
    const index = Math.max(0, projects.findIndex(p => p.pr_id === project.pr_id));

    // Le projet disparaît tout de suite de la liste ; la suppression réelle
    // n'est envoyée au serveur qu'après le délai d'annulation.
    setProjects(prev => prev.filter(p => p.pr_id !== project.pr_id));
    setShowDeleteModal(false);
    setProjectToDelete(null);

    const restore = () =>
      setProjects(prev => {
        if (prev.some(p => p.pr_id === project.pr_id)) return prev;
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, project);
        return next;
      });

    const timer = setTimeout(async () => {
      pendingDeletions.current.delete(project.pr_id);
      try {
        await projectService.deleteProject(project.pr_name);
      } catch (err: any) {
        console.error("Erreur suppression:", err);
        showApiError(err, { title: t('deleteFailedTitle') });
        loadProjects();
      }
    }, UNDO_DELAY_MS);
    pendingDeletions.current.set(project.pr_id, { timer, name: project.pr_name });

    showToast(t('deletedNamed', { name: project.pr_name }), 'success', {
      label: t('undo'),
      onClick: () => {
        clearTimeout(timer);
        pendingDeletions.current.delete(project.pr_id);
        restore();
        showToast(t('deleteUndone'), 'info');
      },
    }, UNDO_DELAY_MS);
  };

  // --- Logique de Renommage ---
  const clickRename = (project: Project) => {
    setProjectToRename(project);
    setRenameValue(project.pr_name);
    setShowRenameModal(true);
  };

  const confirmRename = async () => {
    if (!projectToRename || renameValue.trim().length < 3) {
      toast.error(t('nameTooShort'));
      return;
    }
    try {
      setIsRenaming(true);
      await projectService.updateProject(projectToRename.pr_name, { pr_name: renameValue });
      setProjects(prev => prev.map(p =>
        p.pr_id === projectToRename.pr_id
          ? { ...p, pr_name: renameValue, updated_at: new Date().toISOString() }
          : p
      ));
      setShowRenameModal(false);
      setProjectToRename(null);
      toast.success(t('renamed'));
    } catch (err: any) {
      toast.error(err.message || t('renameFailed'));
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDownloadProject = async (projectName: string, projectId: string) => {
    try {
      setDownloadingProjectId(projectId);
      await exportService.exportAndDownload(projectName, 'pdf');
      toast.success(t('exported'));
    } catch (err: any) {
      showApiError(err, { title: t('exportFailedTitle') });
    } finally {
      setDownloadingProjectId(null);
    }
  };

  const [processingInvitationId, setProcessingInvitationId] = useState<string | null>(null);

  const handleAcceptInvitation = async (token: string, projectId: string) => {
    try {
      setProcessingInvitationId(projectId);
      await invitationService.acceptInvitation(token);
      toast.success(t('invitationAccepted'));
      loadProjects(); // Recharger la liste
    } catch (err: any) {
      toast.error(err.message || t('acceptFailed'));
    } finally {
      setProcessingInvitationId(null);
    }
  };

  const handleDeclineInvitation = async (token: string, projectId: string) => {
    try {
      setProcessingInvitationId(projectId);
      await invitationService.declineInvitation(token);
      toast.success(t('invitationDeclined'));
      loadProjects(); // Recharger la liste
    } catch (err: any) {
      toast.error(err.message || t('declineFailed'));
    } finally {
      setProcessingInvitationId(null);
    }
  };

  // --- Navigation ---
  const handleOpenEditor = (projectName: string) => {
    router.push(withQuery(PAGES.edit, `projectName=${encodeURIComponent(projectName)}`));
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(locale, {
      day: '2-digit', month: '2-digit', year: 'numeric'
    });
  };

  const filteredProjects = projects.filter(project => {
    const matchesSearch = project.pr_name.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (filterType === 'all') return true;
    if (filterType === 'owned') return project.owner_id === user?.user_id;
    if (filterType === 'accepted') return project.invitation_status === 'Accepted';
    if (filterType === 'pending') return project.invitation_status === 'Pending';
    return true;
  });

  const pendingCount = projects.filter(p => p.invitation_status === 'Pending').length;

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900 relative">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-r from-[#99334C]/90 to-[#7a283d]/90 text-white overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute inset-0" style={{
            backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23ffffff\' fill-opacity=\'0.4\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")',
            backgroundSize: '60px 60px'
          }} />
        </div>

        <div className="relative max-w-7xl mx-auto px-6 py-16">
          <h1 className="text-5xl font-bold mb-4">
            {user?.firstname ? t('welcomeNamed', { name: user.firstname }) : t('welcome')} <span className="text-white/90">XCCM2</span>
          </h1>
          <p className="text-xl text-white/80 mb-8 max-w-2xl">
            {t('heroSubtitle')}
          </p>

          <div className="flex flex-wrap gap-4">
            <button
              id="create-project-btn"
              onClick={() => setShowCreateModal(true)}
              className="bg-white text-[#99334C] px-8 py-4 rounded-xl font-bold shadow-lg hover:shadow-xl transition-all flex items-center gap-3 hover:scale-105"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              {t('createNew')}
            </button>
            {/* Removed "Parcourir les Modèles" button as requested */}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-12">

        {/* Section Templates (Nouveau Design) */}
        <section id="templates-section" className="mb-16">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white">{t('templatesTitle')}</h2>
            <Link
              href={PAGES.templates}
              className="group flex items-center gap-2 text-[#99334C] font-semibold hover:text-[#7a283d] transition-colors"
            >
              {t('seeMore')}
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {templates.map((template) => {
              const IconComponent = template.icon;
              const templateName = tCatalog(`items.${template.slug}.name`);
              return (
                <div
                  key={template.id}
                  className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden hover:shadow-xl transition-all group flex flex-col"
                >
                  {/* Header */}
                  <div className="bg-gradient-to-r from-[#99334C]/10 to-[#99334C]/5 dark:from-[#99334C]/20 dark:to-[#99334C]/10 p-5 border-b border-gray-100 dark:border-gray-700">
                    <div className="flex items-start justify-between mb-4">
                      <div className="w-12 h-12 bg-[#99334C] rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-md">
                        <IconComponent className="w-6 h-6 text-white" aria-hidden="true" />
                      </div>
                      <div className="flex items-center gap-1 bg-white dark:bg-gray-700 px-2 py-1 rounded-full shadow-sm">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-500" aria-hidden="true" />
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-200" aria-hidden="true">{template.rating}</span>
                        <span className="sr-only">{t('ratingLabel', { rating: template.rating })}</span>
                      </div>
                    </div>

                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2 line-clamp-1" title={templateName}>{templateName}</h3>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wide font-bold ${getDifficultyColor(template.difficulty)}`}>
                        {tCatalog(`difficulty.${template.difficulty}`)}
                      </span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-gray-600 dark:text-gray-400 text-sm mb-4 line-clamp-2 flex-1">{tCatalog(`items.${template.slug}.description`)}</p>

                    {/* Stats Compact */}
                    <div className="flex justify-between items-center mb-4 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/50 p-2 rounded-lg">
                      <span className="font-medium">{t('partsCount', { count: template.parts })}</span>
                      <span className="w-1 h-1 bg-gray-300 dark:bg-gray-600 rounded-full" aria-hidden="true"></span>
                      <span className="font-medium">{t('chaptersCount', { count: template.chapters })}</span>
                    </div>

                    {/* Actions */}
                    <button
                      onClick={() => handleUseTemplate(template.id, templateName)}
                      disabled={creatingTemplateId !== null}
                      aria-busy={creatingTemplateId === template.id}
                      className="w-full bg-white dark:bg-gray-800 border-2 border-[#99334C] text-[#99334C] dark:text-[#ff9daf] hover:bg-[#99334C] hover:text-white dark:hover:text-white py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed group-hover:shadow-md"
                    >
                      {creatingTemplateId === template.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      )}
                      {creatingTemplateId === template.id ? t('creating') : t('useTemplate')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section Tableau */}
        <section>
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-lg border border-gray-100 dark:border-gray-700 overflow-hidden">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{t('allProjects')}</h2>

                {/* Filtres : de simples boutons à bascule (« role=tablist » sans onglets valides était incorrect) */}
                <div id="filter-tabs" className="flex gap-2" role="group" aria-label={t('filterLabel')}>
                  <button
                    onClick={() => setFilterType('all')}
                    aria-pressed={filterType === 'all'}
                    className={`px-4 py-2 rounded-lg font-medium transition-all ${filterType === 'all'
                      ? 'bg-[#99334C] text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                  >
                    {t('filterAll')}
                  </button>
                  <button
                    onClick={() => setFilterType('owned')}
                    aria-pressed={filterType === 'owned'}
                    className={`px-4 py-2 rounded-lg font-medium transition-all ${filterType === 'owned'
                      ? 'bg-[#99334C] text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                  >
                    {t('filterOwned')}
                  </button>
                  <button
                    onClick={() => setFilterType('accepted')}
                    aria-pressed={filterType === 'accepted'}
                    className={`px-4 py-2 rounded-lg font-medium transition-all ${filterType === 'accepted'
                      ? 'bg-[#99334C] text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                  >
                    {t('filterShared')}
                  </button>
                  <div className="relative">
                    {/* Le nombre d'invitations fait partie du nom du bouton (la pastille est purement visuelle) */}
                    <button
                      onClick={() => setFilterType('pending')}
                      aria-pressed={filterType === 'pending'}
                      aria-label={pendingCount > 0 ? `${t('filterPending')} (${t('pendingCount', { count: pendingCount })})` : undefined}
                      className={`px-4 py-2 rounded-lg font-medium transition-all ${filterType === 'pending'
                        ? 'bg-[#99334C] text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                        }`}
                    >
                      {t('filterPending')}
                    </button>
                    {pendingCount > 0 && (
                      <span aria-hidden="true" className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center bg-red-500 text-white text-xs font-bold rounded-full border-2 border-white">
                        {pendingCount}
                      </span>
                    )}
                  </div>
                </div>

                <div className="relative flex-1 min-w-[250px] max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                  <input
                    type="text"
                    placeholder={t('searchPlaceholder')}
                    aria-label={t('searchLabel')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 rounded-xl text-gray-700 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C]"
                  />
                </div>
              </div>
            </div>

            <div id="projects-table" className="overflow-x-auto">
              {isLoading ? (
                <div className="flex items-center justify-center py-16" role="status">
                  <Loader2 className="w-8 h-8 text-[#99334C] animate-spin" aria-hidden="true" />
                  <span className="sr-only">{t('loading')}</span>
                </div>
              ) : (
                <table className="w-full">
                  <thead className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
                    <tr>
                      <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-700 dark:text-gray-300">{t('colName')}</th>
                      <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-700 dark:text-gray-300">{t('colStatus')}</th>
                      <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-700 dark:text-gray-300">{t('colCollaborators')}</th>
                      <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-700 dark:text-gray-300">{t('colUpdated')}</th>
                      <th scope="col" className="px-6 py-4 text-left text-sm font-bold text-gray-700 dark:text-gray-300">{t('colCreated')}</th>
                      <th scope="col" className="px-6 py-4 text-center text-sm font-bold text-gray-700 dark:text-gray-300">{t('colActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {filteredProjects.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                          {t('noProject')}
                        </td>
                      </tr>
                    ) : (
                      filteredProjects.map((project) => (
                        <tr
                          key={project.pr_id}
                          onClick={() => project.invitation_status !== 'Pending' && handleOpenEditor(project.pr_name)}
                          className={clsx(
                            "hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group",
                            project.invitation_status !== 'Pending' ? "cursor-pointer" : "cursor-default"
                          )}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-[#99334C]/10 dark:bg-[#99334C]/20 flex items-center justify-center">
                                <FileText className="w-5 h-5 text-[#99334C] dark:text-[#ff9daf]" aria-hidden="true" />
                              </div>
                              <div className="flex flex-col">
                                {/* Toute la ligne reste cliquable à la souris ; ce bouton rend l'ouverture possible au clavier */}
                                {project.invitation_status !== 'Pending' ? (
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleOpenEditor(project.pr_name); }}
                                    aria-label={t('openProject', { name: project.pr_name })}
                                    className="font-semibold text-gray-900 dark:text-white text-left focus:outline-none focus-visible:underline"
                                  >
                                    {project.pr_name}
                                  </button>
                                ) : (
                                  <span className="font-semibold text-gray-900 dark:text-white">{project.pr_name}</span>
                                )}
                                {project.invitation_status && (
                                  <div className="flex flex-col gap-1">
                                    <span className={clsx(
                                      "text-[10px] font-bold uppercase tracking-wider w-fit px-1.5 py-0.5 rounded",
                                      project.invitation_status === 'Pending' ? "bg-amber-100 text-amber-600" :
                                        project.invitation_status === 'Accepted' ? "bg-green-100 text-green-600" :
                                          "bg-red-100 text-red-600"
                                    )}>
                                      {project.invitation_status === 'Pending' ? t('statusPending') :
                                        project.invitation_status === 'Accepted' ? t('statusAccepted') :
                                          t('statusDeclined')}
                                    </span>
                                    {project.invitation_status === 'Accepted' && (project as any).owner && (
                                      <span className="text-[10px] text-gray-500 italic">
                                        {t('sharedBy', { name: `${(project as any).owner.firstname} ${(project as any).owner.lastname}` })}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className={clsx(
                              "text-xs font-semibold px-2 py-1 rounded-full",
                              project.is_published ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"
                            )}>
                              {project.is_published ? t('statusPublished') : t('statusDraft')}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            {project.collaborators && project.collaborators.length > 0 ? (
                              <div
                                className="flex items-center gap-2"
                                title={project.collaborators.map(c => `${c.firstname} ${c.lastname}`).join(', ')}
                              >
                                <div className="flex -space-x-2" aria-hidden="true">
                                  {project.collaborators.slice(0, 3).map(c => (
                                    <span
                                      key={c.user_id}
                                      className="w-7 h-7 rounded-full bg-[#99334C]/10 text-[#99334C] text-[10px] font-bold flex items-center justify-center border-2 border-white"
                                    >
                                      {(c.firstname?.[0] ?? '') + (c.lastname?.[0] ?? '')}
                                    </span>
                                  ))}
                                </div>
                                <span className="text-sm text-gray-600">
                                  {t('collaboratorsCount', { count: project.collaborators.length })}
                                </span>
                              </div>
                            ) : (
                              <span className="text-sm text-gray-400">{t('noCollaborators')}</span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-gray-600" title={new Date(project.updated_at).toLocaleString(locale)}>{formatDate(project.updated_at)}</td>
                          <td className="px-6 py-4 text-gray-600">{formatDate(project.created_at)}</td>
                          <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-2">
                              {project.invitation_status === 'Pending' ? (
                                <div className="flex gap-2">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (project.invitation_token) handleAcceptInvitation(project.invitation_token, project.pr_id);
                                    }}
                                    disabled={processingInvitationId === project.pr_id}
                                    aria-label={t('acceptInvitation', { name: project.pr_name })}
                                    className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-bold hover:bg-green-700 transition-all shadow-sm disabled:opacity-50"
                                  >
                                    {processingInvitationId === project.pr_id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                    ) : (
                                      <CheckCircle className="w-3 h-3" aria-hidden="true" />
                                    )}
                                    {t('accept')}
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (project.invitation_token) handleDeclineInvitation(project.invitation_token, project.pr_id);
                                    }}
                                    disabled={processingInvitationId === project.pr_id}
                                    aria-label={t('declineInvitation', { name: project.pr_name })}
                                    className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-600 border border-red-100 rounded-lg text-xs font-bold hover:bg-red-100 transition-all disabled:opacity-50"
                                  >
                                    <X className="w-3 h-3" aria-hidden="true" />
                                    {t('decline')}
                                  </button>
                                </div>
                              ) : (
                                <>
                                  {/* Bouton Renommer */}
                                  <button
                                    onClick={(e) => { e.stopPropagation(); clickRename(project); }}
                                    className="p-2 rounded-lg hover:bg-amber-50 text-amber-600 transition-all"
                                    title={t('rename')}
                                    aria-label={t('renameProject', { name: project.pr_name })}
                                  >
                                    <PenLine className="w-5 h-5" aria-hidden="true" />
                                  </button>

                                  {/* Bouton Télécharger */}
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleDownloadProject(project.pr_name, project.pr_id); }}
                                    disabled={downloadingProjectId === project.pr_id}
                                    aria-busy={downloadingProjectId === project.pr_id}
                                    className="p-2 rounded-lg hover:bg-blue-50 text-blue-600 transition-all disabled:opacity-50"
                                    title={t('downloadProject', { name: project.pr_name })}
                                    aria-label={t('downloadProject', { name: project.pr_name })}
                                  >
                                    {downloadingProjectId === project.pr_id ? (
                                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                                    ) : (
                                      <Download className="w-5 h-5" aria-hidden="true" />
                                    )}
                                  </button>

                                  {/* Bouton Supprimer : réservé au propriétaire (l'API refuse aux invités) */}
                                  {project.owner_id === user?.user_id && (
                                    <button
                                      onClick={(e) => { e.stopPropagation(); clickDelete(project); }}
                                      className="p-2 rounded-lg hover:bg-red-50 text-red-600 transition-all"
                                      title={tc('delete')}
                                      aria-label={t('deleteProject', { name: project.pr_name })}
                                    >
                                      <Trash2 className="w-5 h-5" aria-hidden="true" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* --- MODALE CRÉATION --- */}
      {showCreateModal && (
        <Dialog
          titleId="create-project-title"
          onClose={() => setShowCreateModal(false)}
          backdropClassName="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in"
          className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6 shadow-2xl scale-100 transform transition-all border border-gray-100 dark:border-gray-700"
        >
          <div className="flex justify-between items-center mb-4">
            <h3 id="create-project-title" className="text-2xl font-bold text-gray-900 dark:text-white">{t('newProjectTitle')}</h3>
            <button onClick={() => setShowCreateModal(false)} aria-label={t('close')} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
              <X className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>
          <input
            type="text"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder={t('newProjectPlaceholder')}
            aria-label={t('colName')}
            aria-describedby="create-project-hint"
            className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-[#99334C] outline-none"
            autoFocus
          />
          <p id="create-project-hint" className="mt-2 text-xs text-gray-500 mb-6">
            {t('nameHint')}
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => setShowCreateModal(false)}
              className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 placeholder-gray-400 rounded-xl hover:bg-gray-50"
            >
              {tc('cancel')}
            </button>
            <button
              onClick={() => handleCreateNew(false)}
              disabled={isCreating || newProjectName.trim().length < 3}
              aria-busy={isCreating}
              className="flex-1 px-4 py-3 bg-[#99334C] text-white rounded-xl hover:bg-[#7a283d] disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
            >
              {isCreating && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {t('create')}
            </button>
          </div>
        </Dialog>
      )}

      {/* --- MODALE RENOMMAGE (Nouvelle) --- */}
      {showRenameModal && projectToRename && (
        <Dialog
          titleId="rename-project-title"
          onClose={() => setShowRenameModal(false)}
          className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl"
        >
          <div className="flex justify-between items-center mb-4">
            <h3 id="rename-project-title" className="text-xl font-bold text-gray-900">{t('renameTitle')}</h3>
            <button onClick={() => setShowRenameModal(false)} aria-label={t('close')} className="text-gray-400 hover:text-gray-600">
              <X className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>
          <p className="text-gray-600 mb-4 text-sm">{t('renameIntro')}</p>
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            aria-label={t('colName')}
            aria-describedby="rename-project-hint"
            className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#99334C] outline-none"
            autoFocus
          />
          <p id="rename-project-hint" className="mt-2 text-xs text-gray-500 mb-6">
            {t('renameHint')}
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => setShowRenameModal(false)}
              className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 placeholder-gray-400 rounded-xl hover:bg-gray-50"
            >
              {tc('cancel')}
            </button>
            <button
              onClick={confirmRename}
              disabled={isRenaming || renameValue.trim().length < 3}
              aria-busy={isRenaming}
              className="flex-1 px-4 py-3 bg-[#99334C] text-white rounded-xl hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
            >
              {isRenaming ? t('saving') : t('save')}
            </button>
          </div>
        </Dialog>
      )}

      {/* --- MODALE SUPPRESSION (Personnalisée) --- */}
      {showDeleteModal && projectToDelete && (
        <Dialog
          titleId="delete-project-title"
          onClose={() => setShowDeleteModal(false)}
          className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl"
        >
          <h3 id="delete-project-title" className="text-xl font-bold text-gray-900 mb-2">{t('deleteTitle')}</h3>
          <p className="text-gray-600 mb-6">
            {t.rich('deleteMessage', {
              name: projectToDelete.pr_name,
              strong: (chunks) => <span className="font-semibold text-gray-900">{chunks}</span>,
            })}
            <br />{t('deleteWarning')}
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => setShowDeleteModal(false)}
              className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 placeholder-gray-400 rounded-xl hover:bg-gray-50 text-gray-700 font-medium"
            >
              {tc('cancel')}
            </button>
            <button
              onClick={confirmDelete}
              disabled={isDeleting}
              aria-busy={isDeleting}
              className="flex-1 px-4 py-3 bg-[#99334C] text-white rounded-xl hover:bg-red-700 font-medium flex justify-center items-center gap-2"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {t('deleting')}
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" aria-hidden="true" /> {tc('delete')}
                </>
              )}
            </button>
          </div>
        </Dialog>
      )}

      {/* --- MODALE ÉCRASEMENT --- */}
      {showOverwriteModal && (
        <Dialog
          titleId="overwrite-project-title"
          onClose={() => { setShowOverwriteModal(false); setShowCreateModal(true); }}
          className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl animate-in zoom-in"
        >
          <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-amber-600" aria-hidden="true" />
          </div>
          <h3 id="overwrite-project-title" className="text-xl font-bold text-gray-900 text-center mb-2">{t('overwriteTitle')}</h3>
          <p className="text-gray-600 text-center mb-6">
            {t.rich('overwriteMessage', {
              name: newProjectName,
              strong: (chunks) => <span className="font-semibold text-gray-900">{chunks}</span>,
            })}
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => {
                setShowOverwriteModal(false);
                setShowCreateModal(true);
              }}
              className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 font-medium"
            >
              {tc('cancel')}
            </button>
            <button
              onClick={() => handleCreateNew(true)}
              disabled={isCreating}
              aria-busy={isCreating}
              className="flex-1 px-4 py-3 bg-amber-600 text-white rounded-xl hover:bg-amber-700 font-medium flex justify-center items-center gap-2"
            >
              {isCreating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />}
              {t('replace')}
            </button>
          </div>
        </Dialog>
      )}

    </div>
  );
};

export default EditHomePage;