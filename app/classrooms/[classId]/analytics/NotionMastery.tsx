'use client';

/**
 * Maîtrise par notion : tableau dans l'ordre du cours, avec barres de lecture et de réussite.
 * Mêmes couleurs que les courbes d'évolution (lecture = --series-2, réussite = --series-1) ;
 * statuts : palette réservée, toujours avec icône + libellé.
 */

import React, { useMemo, useState } from 'react';
import { AlertTriangle, BookX, CheckCircle2, CircleDashed, Loader, ChevronDown, ChevronUp, Lightbulb, Compass } from 'lucide-react';

export type NotionStatus = 'difficult' | 'unread' | 'in_progress' | 'mastered' | 'no_data';

export interface NotionMasteryRow {
    notionId: string;
    name: string;
    position: string;
    partTitle: string;
    chapterTitle: string;
    totalStudents: number;
    readers: number;
    readingRate: number;
    avgReadingTimeS: number;
    exercises: number;
    evaluated: number;
    successRate: number | null;
    avgPercent: number | null;
    successRateReaders: number | null;
    successRateNonReaders: number | null;
    strugglingStudents: { user_id: string; name: string; read: boolean }[];
    status: NotionStatus;
    problem: boolean;
    hint: string | null;
}

const STATUS: Record<NotionStatus, { label: string; color: string; icon: React.ReactNode }> = {
    difficult: { label: 'Difficile', color: '#dc3c3d', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
    unread: { label: 'Peu lue', color: '#fbb315', icon: <BookX className="w-3.5 h-3.5" /> },
    in_progress: { label: 'En cours', color: '#9ca3af', icon: <Loader className="w-3.5 h-3.5" /> },
    mastered: { label: 'Maîtrisée', color: '#0aac23', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    no_data: { label: 'Pas de données', color: '#9ca3af', icon: <CircleDashed className="w-3.5 h-3.5" /> },
};

const formatTime = (s: number) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);

const StatusBadge = ({ status }: { status: NotionStatus }) => (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">
        <span style={{ color: STATUS[status].color }}>{STATUS[status].icon}</span>
        {STATUS[status].label}
    </span>
);

/** Barre de pourcentage : le chiffre reste dans l'encre de texte, la barre porte la couleur. */
const RateBar = ({ value, color, detail }: { value: number | null; color: string; detail: string }) => (
    <div className="min-w-[120px]">
        <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="text-sm font-bold text-gray-900 dark:text-white tabular-nums">{value === null ? '—' : `${value} %`}</span>
            <span className="text-[10px] text-gray-400 tabular-nums">{detail}</span>
        </div>
        <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            {value !== null && <div className="h-full rounded-full" style={{ width: `${value}%`, background: color }} />}
        </div>
    </div>
);

type Sort = 'course' | 'success' | 'reading';

export const NotionMastery = ({ notions, threshold }: { notions: NotionMasteryRow[]; threshold: number }) => {
    const [onlyProblems, setOnlyProblems] = useState(false);
    const [sort, setSort] = useState<Sort>('course');
    const [expanded, setExpanded] = useState<string | null>(null);

    const counts = useMemo(() => {
        const c: Record<NotionStatus, number> = { difficult: 0, unread: 0, in_progress: 0, mastered: 0, no_data: 0 };
        for (const n of notions) c[n.status]++;
        return c;
    }, [notions]);

    const rows = useMemo(() => {
        const list = onlyProblems ? notions.filter((n) => n.problem) : [...notions];
        if (sort === 'success') list.sort((a, b) => (a.successRate ?? 101) - (b.successRate ?? 101));
        if (sort === 'reading') list.sort((a, b) => a.readingRate - b.readingRate);
        return list;
    }, [notions, onlyProblems, sort]);

    if (notions.length === 0) {
        return (
            <div className="text-center py-16 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800">
                <Compass className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-gray-700 dark:text-gray-300 mb-2">Aucune notion</h3>
                <p className="text-gray-500 text-sm">Associez un cours à la classe pour suivre la maîtrise de ses notions.</p>
            </div>
        );
    }

    const grouped = sort === 'course';
    let lastChapter = '';

    return (
        <div className="analytics-viz bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm">
            {/* Résumé + filtres, sur une ligne */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-gray-100 dark:border-gray-800">
                <div className="flex flex-wrap gap-4">
                    {(['difficult', 'unread', 'in_progress', 'mastered'] as const).map((s) => (
                        <span key={s} className="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
                            <span style={{ color: STATUS[s].color }}>{STATUS[s].icon}</span>
                            <span className="font-bold text-gray-900 dark:text-white tabular-nums">{counts[s]}</span> {STATUS[s].label.toLowerCase()}
                        </span>
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                        <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} className="accent-[#99334C]" />
                        À revoir uniquement
                    </label>
                    <div role="group" aria-label="Trier" className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
                        {([['course', 'Ordre du cours'], ['success', 'Réussite'], ['reading', 'Lecture']] as const).map(([key, label]) => (
                            <button key={key} type="button" onClick={() => setSort(key)} aria-pressed={sort === key}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${sort === key ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Légende des barres */}
            <div className="hidden md:grid grid-cols-[1fr_150px_150px_70px_120px_20px] gap-4 px-4 pt-3 pb-1 text-[11px] font-medium text-gray-400">
                <span>Notion</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-1.5 rounded-full" style={{ background: 'var(--series-2)' }} />Étudiants l&apos;ayant lue</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-1.5 rounded-full" style={{ background: 'var(--series-1)' }} />Réussite aux exercices</span>
                <span>Temps moyen</span>
                <span>Statut</span>
                <span />
            </div>

            {rows.length === 0 && (
                <p className="px-4 py-8 text-center text-sm text-gray-500">Aucune notion à revoir pour le moment.</p>
            )}

            <div>
                {rows.map((n) => {
                    const header = grouped && n.chapterTitle !== lastChapter;
                    lastChapter = n.chapterTitle;
                    const open = expanded === n.notionId;
                    return (
                        <React.Fragment key={n.notionId}>
                            {header && (
                                <p className="px-4 pt-4 pb-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">
                                    {n.partTitle} · {n.chapterTitle}
                                </p>
                            )}
                            <button type="button" onClick={() => setExpanded(open ? null : n.notionId)} aria-expanded={open}
                                className={`w-full text-left grid grid-cols-1 md:grid-cols-[1fr_150px_150px_90px_120px_20px] gap-x-4 gap-y-2 items-center px-4 py-3 border-t border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 ${n.problem ? 'bg-red-50/30 dark:bg-red-900/5' : ''}`}>
                                <span className="min-w-0">
                                    <span className="text-[11px] text-gray-400 tabular-nums mr-2">{n.position}</span>
                                    <span className="text-sm font-semibold text-gray-900 dark:text-white">{n.name}</span>
                                </span>
                                <RateBar value={n.totalStudents > 0 ? n.readingRate : null} color="var(--series-2)" detail={`${n.readers}/${n.totalStudents}`} />
                                <RateBar value={n.successRate} color="var(--series-1)"
                                    detail={n.exercises === 0 ? 'aucun exercice' : `${n.exercises} exercice${n.exercises > 1 ? 's' : ''}`} />
                                <span className="text-xs text-gray-600 dark:text-gray-300 tabular-nums">{n.readers > 0 ? formatTime(n.avgReadingTimeS) : '—'}</span>
                                <StatusBadge status={n.status} />
                                {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                            </button>
                            {open && (
                                <div className="px-4 pb-4 pt-1 bg-gray-50 dark:bg-gray-800/40 grid gap-3 md:grid-cols-3 text-xs">
                                    <div className="md:col-span-3">
                                        {n.hint ? (
                                            <p className="flex items-start gap-2 text-gray-700 dark:text-gray-200">
                                                <Lightbulb className="w-4 h-4 text-amber-500 flex-shrink-0" /> {n.hint}
                                            </p>
                                        ) : (
                                            <p className="text-gray-500">Rien à signaler sur cette notion.</p>
                                        )}
                                    </div>
                                    <div className="p-3 bg-white dark:bg-gray-900 rounded-xl">
                                        <p className="text-gray-500 mb-1">Réussite selon la lecture</p>
                                        <p className="text-gray-900 dark:text-white">
                                            Ont lu : <b className="tabular-nums">{n.successRateReaders === null ? '—' : `${n.successRateReaders} %`}</b>
                                            {' · '}N&apos;ont pas lu : <b className="tabular-nums">{n.successRateNonReaders === null ? '—' : `${n.successRateNonReaders} %`}</b>
                                        </p>
                                    </div>
                                    <div className="p-3 bg-white dark:bg-gray-900 rounded-xl">
                                        <p className="text-gray-500 mb-1">Exercices</p>
                                        <p className="text-gray-900 dark:text-white">
                                            <b className="tabular-nums">{n.evaluated}</b> tentative{n.evaluated > 1 ? 's' : ''} notée{n.evaluated > 1 ? 's' : ''} (meilleure par étudiant)
                                            {' · '}moyenne <b className="tabular-nums">{n.avgPercent === null ? '—' : `${n.avgPercent.toLocaleString('fr-FR')} %`}</b>
                                            {' · '}seuil {threshold} %
                                        </p>
                                    </div>
                                    <div className="p-3 bg-white dark:bg-gray-900 rounded-xl">
                                        <p className="text-gray-500 mb-1">En difficulté ({n.strugglingStudents.length})</p>
                                        {n.strugglingStudents.length === 0 ? (
                                            <p className="text-gray-400">Aucun</p>
                                        ) : (
                                            <p className="text-gray-900 dark:text-white">
                                                {n.strugglingStudents.map((s, i) => (
                                                    <span key={s.user_id}>
                                                        {i > 0 && ', '}{s.name}
                                                        {!s.read && <span className="text-gray-400"> (n&apos;a pas lu)</span>}
                                                    </span>
                                                ))}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </React.Fragment>
                    );
                })}
            </div>
        </div>
    );
};
