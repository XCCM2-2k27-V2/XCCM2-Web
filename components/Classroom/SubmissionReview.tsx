"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowLeft, Bot, Check, ClipboardCheck, History, Loader2, Pencil, RefreshCw, Inbox } from 'lucide-react';
import toast from 'react-hot-toast';
import { exerciseService, ReviewSubmission } from '@/services/exerciseService';
import { PAGES } from '@/lib/routes';

type Filter = 'pending' | 'graded';

const TYPE_KEYS = ['QCU', 'QCM', 'QRO', 'QROA', 'CODE', 'FILL_BLANKS'] as const;

/** Réponse de l'étudiant, lisible quel que soit le type d'exercice. */
function AnswerView({ submission }: { submission: ReviewSubmission }) {
    const t = useTranslations('learningPath.review');
    const a = submission.answers ?? {};
    if (typeof a.text === 'string') return <p className="whitespace-pre-wrap">{a.text || <em className="text-gray-400">{t('emptyAnswer')}</em>}</p>;
    if (typeof a.code === 'string') return <pre className="text-xs bg-gray-900 text-gray-100 rounded-lg p-3 overflow-x-auto">{a.code}</pre>;
    return <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(a, null, 2)}</pre>;
}

/** Une copie : réponse, proposition de l'IA, validation ou révision de la note. */
function ReviewCard({ submission, classId, onDone, onStale }: {
    submission: ReviewSubmission;
    classId: string;
    onDone: (updated: ReviewSubmission) => void;
    /** La copie a été corrigée ailleurs (autre onglet, autre enseignant) : recharger la liste. */
    onStale: () => void;
}) {
    const t = useTranslations('learningPath.review');
    const format = useFormatter();
    const max = submission.maxPoints ?? 10;
    const isPending = submission.status === 'PENDING_REVIEW';
    const hasAi = submission.ai_score !== null && submission.ai_score !== undefined;
    const [editing, setEditing] = useState(isPending && !hasAi);
    const [score, setScore] = useState<string>(String(submission.score ?? submission.ai_score ?? ''));
    // Champ vide : le commentaire de l'IA reste affiché à part et n'est jamais enregistré
    // comme celui de l'enseignant s'il saisit sa propre note.
    const [feedback, setFeedback] = useState('');
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const params = submission.exercise.parameters ?? {};
    const expected = params.expectedAnswer || params.evaluationPrompt;
    const typeLabel = (TYPE_KEYS as readonly string[]).includes(submission.exercise.type)
        ? t(`type${submission.exercise.type}` as `type${typeof TYPE_KEYS[number]}`)
        : submission.exercise.type;
    const formatDate = (iso: string) =>
        format.dateTime(new Date(iso), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

    const save = async (acceptAi: boolean) => {
        if (saving) return; // pas de double envoi (double clic)
        let value: number | undefined;
        if (!acceptAi) {
            value = Number(score.replace(',', '.'));
            if (score.trim() === '' || !Number.isFinite(value) || value < 0 || value > max) {
                toast.error(t('invalidScore', { max }));
                return;
            }
        }
        setSaving(true);
        try {
            const res = await exerciseService.reviewSubmission({
                submission_id: submission.id,
                classroom_id: classId,
                // État vu à l'écran : l'API refuse (409) si la copie a changé entre-temps
                expected_status: submission.status,
                expected_score: submission.score,
                // Sans commentaire saisi, rien n'est envoyé : l'API garde l'éventuel commentaire
                // de l'enseignant et retire un commentaire automatique devenu faux.
                ...(acceptAi ? { accept_ai: true } : { score: value, ...(feedback.trim() && { feedback: feedback.trim() }) }),
                ...(!isPending && reason.trim() && { reason: reason.trim() }),
            });
            toast.success(res.revision ? t('revisedToast') : t('validated'));
            onDone({ ...submission, ...res.submission, exercise: submission.exercise, student: submission.student });
        } catch (err: any) {
            if (err?.status === 409) {
                toast.error(t('conflict'));
                onStale();
            } else {
                toast.error(err?.message || t('error'));
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <article className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-4">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#99334C]">{typeLabel}</p>
                    <h3 className="font-bold text-gray-900 dark:text-white">{submission.exercise.title}</h3>
                    {params.question && params.question !== submission.exercise.title && (
                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">{params.question}</p>
                    )}
                </div>
                <div className="text-right text-xs text-gray-500">
                    <p className="font-semibold text-gray-700 dark:text-gray-300">
                        {submission.student.firstname} {submission.student.lastname}
                    </p>
                    <p>{formatDate(submission.submitted_at)}</p>
                </div>
            </header>

            {expected && (
                <div className="text-xs text-gray-500 bg-gray-50 dark:bg-gray-800/60 rounded-lg px-3 py-2">
                    <span className="font-semibold">{t('expected')} </span>{expected}
                </div>
            )}

            <div className="text-sm text-gray-800 dark:text-gray-200 border-l-4 border-[#99334C]/40 pl-3">
                <AnswerView submission={submission} />
            </div>

            {isPending && (
                <div className="rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 px-4 py-3 text-sm">
                    <p className="flex items-center gap-2 font-semibold text-indigo-800 dark:text-indigo-300">
                        <Bot className="w-4 h-4" aria-hidden="true" />
                        {hasAi ? t('aiProposal', { score: submission.ai_score as number, max }) : t('noAi')}
                    </p>
                    {submission.ai_feedback && (
                        <>
                            <p className="text-indigo-700 dark:text-indigo-300 mt-1">{submission.ai_feedback}</p>
                            <p className="text-xs text-indigo-500 dark:text-indigo-400 mt-1">{t('aiCommentHint')}</p>
                        </>
                    )}
                </div>
            )}

            {!isPending && (
                <p className="text-sm text-gray-700 dark:text-gray-300">
                    {t.rich('currentScore', { score: submission.score ?? '', max, strong: (c) => <strong>{c}</strong> })}
                    {submission.percent !== null && submission.percent !== undefined && <> {t('percent', { percent: submission.percent })}</>}
                    {submission.passed === true && <span className="ml-2 text-xs font-bold text-green-600">{t('passed')}</span>}
                    {submission.passed === false && <span className="ml-2 text-xs font-bold text-amber-600">{t('failed')}</span>}
                    {submission.status === 'AUTO_GRADED' && <span className="ml-2 text-xs text-gray-400">{t('autoGraded')}</span>}
                </p>
            )}

            {editing ? (
                <div className="space-y-2">
                    <div className="flex items-center gap-2">
                        <label htmlFor={`score-${submission.id}`} className="text-sm text-gray-700 dark:text-gray-300">{t('scoreLabel')}</label>
                        <input id={`score-${submission.id}`} type="number" min={0} max={max} step="0.5" value={score}
                            onChange={e => setScore(e.target.value)}
                            className="w-24 px-2 py-1.5 text-sm text-center border border-gray-200 dark:border-gray-700 rounded-lg dark:bg-gray-800 dark:text-white" />
                        <span className="text-sm text-gray-500">{t('outOf', { max })}</span>
                    </div>
                    <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={2} maxLength={5000}
                        placeholder={t('feedbackPlaceholder')} aria-label={t('feedbackPlaceholder')}
                        className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg dark:bg-gray-800 dark:text-white" />
                    {!isPending && (
                        <input value={reason} onChange={e => setReason(e.target.value)} maxLength={500}
                            placeholder={t('reasonPlaceholder')} aria-label={t('reasonPlaceholder')}
                            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg dark:bg-gray-800 dark:text-white" />
                    )}
                </div>
            ) : null}

            <footer className="flex flex-wrap items-center gap-2">
                {isPending && hasAi && !editing && (
                    <button onClick={() => save(true)} disabled={saving}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-[#99334C] text-white hover:bg-[#7a283d] disabled:opacity-60">
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />} {t('acceptAi')}
                    </button>
                )}
                {editing ? (
                    <>
                        <button onClick={() => save(false)} disabled={saving}
                            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-[#99334C] text-white hover:bg-[#7a283d] disabled:opacity-60">
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
                            {isPending ? t('saveScore') : t('revise')}
                        </button>
                        {(hasAi || !isPending) && (
                            <button onClick={() => setEditing(false)} disabled={saving}
                                className="px-4 py-2 text-sm font-semibold rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300">
                                {t('cancel')}
                            </button>
                        )}
                    </>
                ) : (
                    <button onClick={() => setEditing(true)}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">
                        <Pencil className="w-4 h-4" aria-hidden="true" /> {isPending ? t('otherScore') : t('revise')}
                    </button>
                )}
                {submission.grade_history?.length > 0 && (
                    <button onClick={() => setShowHistory(h => !h)} aria-expanded={showHistory}
                        className="ml-auto flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
                        <History className="w-3.5 h-3.5" aria-hidden="true" /> {t('history', { count: submission.grade_history.length })}
                    </button>
                )}
            </footer>

            {showHistory && (
                <ul className="text-xs text-gray-500 space-y-1 border-t border-gray-100 dark:border-gray-800 pt-3">
                    {submission.grade_history.map((h, i) => (
                        <li key={i}>
                            {t('historyEntry', {
                                date: formatDate(h.changed_at),
                                score: h.score === null ? t('historyPending') : `${h.score}/${max}`,
                            })}
                            {h.reason && t('historyReason', { reason: h.reason })}
                        </li>
                    ))}
                </ul>
            )}
        </article>
    );
}

/**
 * Correction des copies d'une classe (parcours étudiant, P6) : l'enseignant valide la note
 * proposée par l'IA pour les QRO/QROA, ou met la sienne, et peut réviser une note déjà donnée.
 */
export default function SubmissionReview({ classId }: { classId: string }) {
    const t = useTranslations('learningPath.review');
    const router = useRouter();
    const [filter, setFilter] = useState<Filter>('pending');
    const [items, setItems] = useState<ReviewSubmission[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setItems(await exerciseService.getReviewQueue(classId, filter));
        } catch (err: any) {
            setError(err?.message || t('loadError'));
        } finally {
            setLoading(false);
        }
    }, [classId, filter, t]);

    useEffect(() => { load(); }, [load]);

    const handleDone = (updated: ReviewSubmission) => {
        // Validée : la copie quitte la file « à corriger » ; révisée : mise à jour sur place
        setItems(prev => filter === 'pending'
            ? prev.filter(s => s.id !== updated.id)
            : prev.map(s => (s.id === updated.id ? updated : s)));
    };

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
                <button onClick={() => router.push(PAGES.classroom(classId))}
                    className="flex items-center gap-2 text-sm text-gray-500 hover:text-[#99334C]">
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {t('back')}
                </button>

                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-white">
                            <ClipboardCheck className="w-6 h-6 text-[#99334C]" aria-hidden="true" /> {t('title')}
                        </h1>
                        <p className="text-sm text-gray-500 mt-1">{t('subtitle')}</p>
                    </div>
                    <button onClick={load} disabled={loading}
                        className="flex items-center gap-2 px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-900">
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> {t('refresh')}
                    </button>
                </div>

                <div role="tablist" className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-gray-900">
                    {(['pending', 'graded'] as const).map(key => (
                        <button key={key} role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
                            className={`px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors ${filter === key ? 'bg-white dark:bg-gray-800 text-[#99334C] shadow-sm' : 'text-gray-500'}`}>
                            {key === 'graded'
                                ? t('tabGraded')
                                : filter === 'pending' && !loading ? t('tabPendingCount', { count: items.length }) : t('tabPending')}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-[#99334C]" aria-hidden="true" /></div>
                ) : error ? (
                    <p className="text-center text-red-600 py-10">{error}</p>
                ) : items.length === 0 ? (
                    <div className="flex flex-col items-center text-gray-400 py-16">
                        <Inbox className="w-12 h-12 mb-3" aria-hidden="true" />
                        <p>{filter === 'pending' ? t('emptyPending') : t('emptyGraded')}</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {items.map(s => <ReviewCard key={s.id} submission={s} classId={classId} onDone={handleDone} onStale={load} />)}
                    </div>
                )}
            </div>
        </div>
    );
}
