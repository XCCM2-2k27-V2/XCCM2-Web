"use client";

/**
 * Module 9 — Lecteur intégré (Moodle / LTI)
 *
 * Ouvert dans l'iframe d'une plateforme d'apprentissage pour les étudiants :
 *   /embed/reader?projectName=...&token=...
 * - Sommaire, navigation linéaire, progression de lecture
 * - Exercices interactifs (réponses masquées côté API, mode étudiant)
 * - « À faire ensuite » : prochaine notion non lue, exercices non tentés
 * - Commentaires si l'étudiant est COMMENTATOR (lecture seule pour VIEWER)
 */

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Circle, ListTree, MessageSquare, Target, X } from 'lucide-react';
import { authService } from '@/services/authService';
import { projectService } from '@/services/projectService';
import { structureService } from '@/services/structureService';
import { exerciseService, Exercise, Submission, SubmissionResult } from '@/services/exerciseService';
import { commentService, Comment, AddCommentPayload } from '@/services/commentService';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import ExerciseCarousel from '@/components/Editor/ExerciseCarousel';
import CommentsPanel, { CommentAnchor } from '@/components/Editor/Panels/CommentsPanel';
import { sanitizeHtml } from '@/lib/sanitizeHtml';

type GranuleType = 'part' | 'chapter' | 'paragraph' | 'notion';

interface ReaderItem {
  key: string;
  type: GranuleType;
  id: string;
  title: string;
  breadcrumb: string;
  html: string;
  partIndex: number;
}

/** Ordre de lecture : intro de partie → intro de chapitre → intro de paragraphe → notions. */
function buildPlaylist(structure: any[]): ReaderItem[] {
  const items: ReaderItem[] = [];
  structure.forEach((part, partIndex) => {
    const partLabel = `${part.part_number}. ${part.part_title}`;
    if (part.part_intro?.trim()) {
      items.push({ key: `part-${part.part_id}`, type: 'part', id: part.part_id, title: partLabel, breadcrumb: partLabel, html: part.part_intro, partIndex });
    }
    for (const chapter of part.chapters || []) {
      const chapterLabel = `${part.part_number}.${chapter.chapter_number} ${chapter.chapter_title}`;
      if (chapter.chapter_intro?.trim()) {
        items.push({ key: `chapter-${chapter.chapter_id}`, type: 'chapter', id: chapter.chapter_id, title: chapterLabel, breadcrumb: `${partLabel} › ${chapterLabel}`, html: chapter.chapter_intro, partIndex });
      }
      for (const para of chapter.paragraphs || []) {
        const paraLabel = para.para_name;
        if (para.para_intro?.trim()) {
          items.push({ key: `paragraph-${para.para_id}`, type: 'paragraph', id: para.para_id, title: paraLabel, breadcrumb: `${chapterLabel} › ${paraLabel}`, html: para.para_intro, partIndex });
        }
        for (const notion of para.notions || []) {
          items.push({
            key: `notion-${notion.notion_id}`,
            type: 'notion',
            id: notion.notion_id,
            title: notion.notion_name,
            breadcrumb: `${chapterLabel} › ${paraLabel}`,
            html: notion.notion_content || '',
            partIndex,
          });
        }
      }
    }
  });
  return items;
}

function exerciseGranule(ex: any): { type: GranuleType; id: string } | null {
  if (ex.notion_id) return { type: 'notion', id: ex.notion_id };
  if (ex.para_id) return { type: 'paragraph', id: ex.para_id };
  if (ex.chapter_id) return { type: 'chapter', id: ex.chapter_id };
  if (ex.part_id) return { type: 'part', id: ex.part_id };
  return null;
}

function EmbeddedReader() {
  const searchParams = useSearchParams();
  const { refreshUser, user } = useAuth();
  const { setTheme } = useTheme();

  const projectName = searchParams.get('projectName')?.trim() || '';
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [project, setProject] = useState<any>(null);
  const [playlist, setPlaylist] = useState<ReaderItem[]>([]);
  const [current, setCurrent] = useState(0);
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [role, setRole] = useState<string>('VIEWER');
  const [showToc, setShowToc] = useState(false);
  const [showComments, setShowComments] = useState(false);

  const storageKey = `xccm-reader-progress:${projectName}:${user?.user_id || 'anon'}`;

  // Iframe LMS : thème clair
  useEffect(() => {
    setTheme('light');
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.style.colorScheme = 'light';
  }, [setTheme]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const token = searchParams.get('token');
      if (!token || !projectName) {
        setError('Lien incomplet. Rechargez l’activité depuis votre plateforme de cours.');
        setIsLoading(false);
        return;
      }
      authService.setAuthToken(token);
      try {
        await refreshUser();
        const proj = await projectService.getProjectByName(projectName);
        const structure = await structureService.getProjectStructureOptimized(projectName);
        if (cancelled) return;
        setProject(proj);
        setRole((proj as any)?.collaboration_role || 'VIEWER');
        setPlaylist(buildPlaylist(structure));

        const projectId = (proj as any)?.pr_id;
        const [exs, subs, commentResult] = await Promise.all([
          projectId ? exerciseService.getProjectExercises(projectId).catch(() => []) : Promise.resolve([]),
          projectId ? exerciseService.getMySubmissions({ project_id: projectId }).catch(() => []) : Promise.resolve([]),
          commentService.getComments(projectName).catch(() => ({ comments: [] as Comment[], role: undefined })),
        ]);
        if (cancelled) return;
        setExercises(exs);
        setSubmissions(subs);
        setComments(commentResult.comments);
        if (commentResult.role) setRole(commentResult.role);

        const target = window.location.origin;
        const parentOrigin = document.referrer ? new URL(document.referrer).origin : target;
        window.parent?.postMessage({ type: 'XCCM_READER_READY' }, parentOrigin);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Impossible de charger le cours.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void run();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Progression mémorisée par navigateur (confort de lecture)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(saved)) setVisited(new Set(saved));
    } catch { /* stockage indisponible */ }
  }, [storageKey]);

  const item = playlist[current];

  useEffect(() => {
    if (!item) return;
    setVisited((prev) => {
      if (prev.has(item.key)) return prev;
      const next = new Set(prev).add(item.key);
      try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* ignore */ }
      return next;
    });
  }, [item, storageKey]);

  const exercisesByGranule = useMemo(() => {
    const map: Record<string, Exercise[]> = {};
    for (const ex of exercises) {
      const g = exerciseGranule(ex);
      if (!g) continue;
      (map[`${g.type}-${g.id}`] ||= []).push(ex);
    }
    return map;
  }, [exercises]);

  const latestSubmission = useCallback(
    (id: string) => submissions.filter((s) => s.exercise_id === id).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))[0],
    [submissions]
  );
  const submissionCount = useCallback((id: string) => submissions.filter((s) => s.exercise_id === id).length, [submissions]);

  const handleSubmit = async (exerciseId: string, answers: any): Promise<SubmissionResult | null> => {
    try {
      setSubmittingId(exerciseId);
      const result = await exerciseService.submitAnswer(exerciseId, answers);
      const sub = (result as any)?.submission;
      if (sub) setSubmissions((prev) => [...prev, sub]);
      return result;
    } catch (err) {
      console.error('[embed/reader] submit', err);
      return null;
    } finally {
      setSubmittingId(null);
    }
  };

  const readCount = playlist.filter((p) => visited.has(p.key)).length;
  const progress = playlist.length ? Math.round((readCount / playlist.length) * 100) : 0;
  const nextUnread = playlist.findIndex((p, i) => i !== current && !visited.has(p.key));
  const pendingExercises = exercises.filter((ex) => submissionCount(ex.id) === 0).length;
  const currentExercises = item ? exercisesByGranule[item.key] || [] : [];
  const canComment = role === 'COMMENTATOR' || role === 'EDITOR' || role === 'OWNER';
  const anchor: CommentAnchor | null = item ? { type: item.type, id: item.id, label: item.title } : null;
  const openComments = comments.filter((c) => c.status === 'OPEN').length;

  const handleAddComment = async (payload: AddCommentPayload) => {
    const created = await commentService.addComment(projectName, payload);
    setComments((prev) => {
      if (!created.parent_comment_id) return [created, ...prev];
      return prev.map((c) => (c.comment_id === created.parent_comment_id ? { ...c, replies: [...(c.replies || []), created] } : c));
    });
  };

  if (error) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md p-8 bg-white rounded-2xl shadow-xl">
          <h2 className="text-xl font-bold text-gray-900 mb-2">Erreur</h2>
          <p className="text-gray-600">{error}</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-white text-gray-500 gap-3">
        <div className="w-5 h-5 border-2 border-[#99334C]/30 border-t-[#99334C] rounded-full animate-spin" />
        Chargement du cours…
      </div>
    );
  }

  const toc = (
    <nav className="space-y-1 text-sm">
      {playlist.map((p, i) => (
        <button
          key={p.key}
          onClick={() => { setCurrent(i); setShowToc(false); }}
          className={`w-full flex items-start gap-2 text-left px-3 py-2 rounded-lg transition-colors ${
            i === current ? 'bg-[#99334C]/10 text-[#99334C] font-semibold' : 'text-gray-700 hover:bg-gray-100'
          } ${p.type === 'notion' ? 'pl-6' : ''}`}
        >
          {visited.has(p.key) ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-green-600" /> : <Circle size={14} className="mt-0.5 shrink-0 text-gray-300" />}
          <span className="break-words">{p.title}</span>
        </button>
      ))}
    </nav>
  );

  return (
    <div className="w-full h-screen flex flex-col bg-white text-gray-900 overflow-hidden">
      {/* En-tête */}
      <header className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 shrink-0">
        <button onClick={() => setShowToc((v) => !v)} className="lg:hidden p-2 rounded-lg hover:bg-gray-100" aria-label="Sommaire">
          <ListTree size={18} />
        </button>
        <BookOpen size={20} className="text-[#99334C] shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="font-bold truncate">{project?.pr_name || projectName}</h1>
          <div className="flex items-center gap-2 text-[11px] text-gray-500">
            <div className="w-28 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-[#99334C]" style={{ width: `${progress}%` }} />
            </div>
            {progress}% lu · {readCount}/{playlist.length}
          </div>
        </div>
        <span className="hidden sm:inline text-[10px] px-2 py-1 rounded-full bg-gray-100 text-gray-600 font-semibold">
          {role === 'COMMENTATOR' ? 'Lecteur · commentaires' : role === 'VIEWER' ? 'Lecteur' : 'Accès éditeur'}
        </span>
        {(canComment || comments.length > 0) && (
          <button onClick={() => setShowComments((v) => !v)} className="relative p-2 rounded-lg hover:bg-gray-100" aria-label="Commentaires">
            <MessageSquare size={18} />
            {openComments > 0 && (
              <span className="absolute -top-0.5 -right-0.5 text-[9px] bg-[#99334C] text-white rounded-full px-1">{openComments}</span>
            )}
          </button>
        )}
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Sommaire */}
        <aside className="hidden lg:block w-72 border-r border-gray-100 overflow-y-auto p-3 shrink-0">{toc}</aside>
        {showToc && (
          <div className="lg:hidden fixed inset-0 z-30 bg-black/30" onClick={() => setShowToc(false)}>
            <aside className="w-[85%] max-w-xs h-full bg-white overflow-y-auto p-3" onClick={(e) => e.stopPropagation()}>{toc}</aside>
          </div>
        )}

        {/* Contenu */}
        <main className="flex-1 overflow-y-auto">
          {!item ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2 p-6 text-center">
              <BookOpen size={40} />
              <p>Ce cours ne contient pas encore de contenu.</p>
            </div>
          ) : (
            <article className="max-w-3xl mx-auto px-4 sm:px-8 py-8">
              {current === 0 && project?.description && (
                <section className="mb-8 rounded-2xl border border-[#99334C]/20 bg-[#99334C]/5 p-4">
                  <p className="flex items-center gap-2 text-sm font-bold text-[#99334C] mb-1"><Target size={16} /> Présentation et objectifs</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{project.description}</p>
                </section>
              )}

              <p className="text-xs text-gray-400 mb-1">{item.breadcrumb}</p>
              <h2 className="text-2xl font-bold text-gray-900 mb-6">{item.title}</h2>
              <div className="prose prose-gray max-w-none" style={{ lineHeight: 1.75 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.html) }} />

              {currentExercises.length > 0 && (
                <section className="mt-10">
                  <h3 className="text-sm font-bold text-gray-700 mb-3">Exercices</h3>
                  <ExerciseCarousel
                    exercises={currentExercises}
                    getLatestSubmission={latestSubmission}
                    getSubmissionCount={submissionCount}
                    onSubmitAnswer={handleSubmit}
                    submittingId={submittingId}
                  />
                </section>
              )}

              {/* Recommandations */}
              {(nextUnread >= 0 || pendingExercises > 0) && (
                <section className="mt-10 rounded-2xl bg-gray-50 border border-gray-100 p-4 text-sm">
                  <p className="font-bold text-gray-700 mb-2">À faire ensuite</p>
                  <ul className="space-y-1 text-gray-600">
                    {nextUnread >= 0 && (
                      <li>
                        Lire{' '}
                        <button className="text-[#99334C] font-semibold hover:underline" onClick={() => setCurrent(nextUnread)}>
                          {playlist[nextUnread].title}
                        </button>
                      </li>
                    )}
                    {pendingExercises > 0 && <li>{pendingExercises} exercice(s) pas encore tenté(s) dans ce cours</li>}
                  </ul>
                </section>
              )}

              <div className="mt-10 flex items-center justify-between gap-3">
                <button
                  onClick={() => setCurrent((c) => Math.max(c - 1, 0))}
                  disabled={current === 0}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-gray-200 text-sm disabled:opacity-40"
                >
                  <ChevronLeft size={16} /> Précédent
                </button>
                <span className="text-xs text-gray-400">{current + 1} / {playlist.length}</span>
                <button
                  onClick={() => setCurrent((c) => Math.min(c + 1, playlist.length - 1))}
                  disabled={current >= playlist.length - 1}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#99334C] text-white text-sm disabled:opacity-40"
                >
                  Suivant <ChevronRight size={16} />
                </button>
              </div>
            </article>
          )}
        </main>

        {/* Commentaires (commentateurs) */}
        {showComments && (
          <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-sm bg-white border-l border-gray-100 shadow-xl flex flex-col lg:static lg:shadow-none">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <p className="font-bold text-sm flex items-center gap-2"><MessageSquare size={16} /> Commentaires</p>
              <button onClick={() => setShowComments(false)} className="p-1 rounded hover:bg-gray-100" aria-label="Fermer"><X size={16} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <CommentsPanel
                comments={comments}
                onAddComment={handleAddComment}
                canComment={canComment}
                anchor={anchor}
                getSelection={() => {
                  const sel = window.getSelection();
                  const text = sel?.toString() || '';
                  return text.trim() ? { text, from: 0, to: text.length } : null;
                }}
                onOpenAnchor={(c) => {
                  const idx = playlist.findIndex((p) => p.type === c.granule_type && p.id === c.granule_id);
                  if (idx >= 0) setCurrent(idx);
                }}
              />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default function EmbeddedReaderPage() {
  return (
    <Suspense fallback={null}>
      <EmbeddedReader />
    </Suspense>
  );
}
