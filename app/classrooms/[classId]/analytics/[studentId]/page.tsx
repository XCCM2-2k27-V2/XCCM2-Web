'use client';

/**
 * Fiche de suivi d'un étudiant (réservée à l'enseignant de la classe).
 * Mêmes règles de calcul que le tableau de bord ; chaque indicateur est comparé à la classe.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
    ArrowLeft, RefreshCw, Loader2, AlertCircle, Trophy, Award, BookMarked, Clock, ClipboardList, Target,
    AlertTriangle, BookX, Loader, CheckCircle2, TrendingUp, Compass, Hourglass, XCircle, Repeat, CalendarClock,
} from 'lucide-react';
import { TactileButton } from '@/components/UI/TactileButton';
import { authService } from '@/services/authService';
import { TrendCharts, TREND_WEEK_OPTIONS, type TrendPoint } from '../TrendCharts';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

// ─────────────────────────── Types (réponse de l'API) ───────────────────────────

type NotionStatus = 'mastered' | 'struggling' | 'in_progress' | 'unread';
type AssignmentStatus = 'graded' | 'pending' | 'missing' | 'todo';

interface StudentDetail {
    summary: {
        student: { user_id: string; firstname: string; lastname: string; email: string };
        enrolled_at: string;
        exercisesAttempted: number;
        exercisesCompleted: number;
        totalExercises: number;
        avgPercent: number | null;
        progress: number;
        totalSubmissions: number;
        pendingReviews: number;
        reading: { notionsRead: number; totalNotions: number; coverage: number; timeSpentS: number; lastReadAt: string | null };
        assignments: { total: number; submitted: number; graded: number; pending: number; missing: number; passed: number; avgPercent: number | null };
        lastActivity: string | null;
    };
    passThreshold: number;
    classAverages: {
        avgPercent: number | null;
        completionRate: number;
        readingCoverage: number;
        assignmentsAvgPercent: number | null;
        assignmentsSubmissionRate: number;
    };
    trends: { weeks: string[]; student: TrendPoint[]; class: TrendPoint[] };
    notions: {
        notionId: string; name: string; position: string; partTitle: string; chapterTitle: string;
        read: boolean; readingTimeS: number; exercises: number; passed: number; failed: number;
        avgPercent: number | null; status: NotionStatus; classReadingRate: number; classSuccessRate: number | null;
    }[];
    exercises: {
        id: string; title: string; type: string; notionName: string | null; maxPoints: number; passThreshold: number;
        attempts: number; bestPercent: number | null; latestPercent: number | null; passed: boolean | null;
        pending: boolean; repeatedFailure: boolean; lastAttemptAt: string | null; classSuccessRate: number;
    }[];
    assignments: {
        id: string; title: string; dueDate: string | null; maxPoints: number; submittedAt: string | null;
        late: boolean; percent: number | null; passed: boolean | null; status: AssignmentStatus;
    }[];
    insights: { type: string; icon: string; title: string; description: string }[];
}

// ─────────────────────────── Présentation ───────────────────────────

/** Statuts : palette réservée, toujours avec icône + libellé. */
const NOTION_STATUS: Record<NotionStatus, { label: string; color: string; icon: React.ReactNode }> = {
    struggling: { label: 'En difficulté', color: '#dc3c3d', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
    unread: { label: 'Jamais ouverte', color: '#fbb315', icon: <BookX className="w-3.5 h-3.5" /> },
    in_progress: { label: 'En cours', color: '#9ca3af', icon: <Loader className="w-3.5 h-3.5" /> },
    mastered: { label: 'Maîtrisée', color: '#0aac23', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
};

const ASSIGNMENT_STATUS: Record<AssignmentStatus, { label: string; color: string; icon: React.ReactNode }> = {
    graded: { label: 'Noté', color: '#0aac23', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
    pending: { label: 'À corriger', color: '#9ca3af', icon: <Hourglass className="w-3.5 h-3.5" /> },
    missing: { label: 'Non rendu', color: '#dc3c3d', icon: <XCircle className="w-3.5 h-3.5" /> },
    todo: { label: 'À rendre', color: '#9ca3af', icon: <CalendarClock className="w-3.5 h-3.5" /> },
};

const Badge = ({ label, color, icon }: { label: string; color: string; icon: React.ReactNode }) => (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">
        <span style={{ color }}>{icon}</span>{label}
    </span>
);

const exerciseBadge = (e: StudentDetail['exercises'][number]) => {
    if (e.attempts === 0) return <Badge label="Non tenté" color="#9ca3af" icon={<CalendarClock className="w-3.5 h-3.5" />} />;
    if (e.passed === null) return <Badge label="À corriger" color="#9ca3af" icon={<Hourglass className="w-3.5 h-3.5" />} />;
    if (e.passed) return <Badge label="Réussi" color="#0aac23" icon={<CheckCircle2 className="w-3.5 h-3.5" />} />;
    if (e.repeatedFailure) return <Badge label="Échec répété" color="#dc3c3d" icon={<Repeat className="w-3.5 h-3.5" />} />;
    return <Badge label="Pas encore réussi" color="#f18a59" icon={<XCircle className="w-3.5 h-3.5" />} />;
};

const pct = (n: number | null) => (n === null ? '—' : `${n.toLocaleString('fr-FR')} %`);
const duration = (s: number) => {
    if (s < 60) return `${s} s`;
    const m = Math.round(s / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};
const date = (iso: string | null, withYear = false) =>
    iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }) : '—';

const insightStyle = (type: string) => {
    switch (type) {
        case 'success': return 'bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800';
        case 'warning': return 'bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800';
        default: return 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700';
    }
};

const Card = ({ title, icon, children, right }: { title: string; icon: React.ReactNode; children: React.ReactNode; right?: React.ReactNode }) => (
    <section className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <span className="text-[#99334C]">{icon}</span>{title}
            </h2>
            {right}
        </div>
        {children}
    </section>
);

const th = 'px-3 py-2 text-left text-[11px] font-medium text-gray-400 border-b border-gray-100 dark:border-gray-800';
const td = 'px-3 py-2.5 border-b border-gray-50 dark:border-gray-800 text-gray-700 dark:text-gray-200 tabular-nums';

// ─────────────────────────── Page ───────────────────────────

export default function StudentAnalyticsPage() {
    const router = useRouter();
    const { classId, studentId } = useParams<{ classId: string; studentId: string }>();
    const [data, setData] = useState<StudentDetail | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [weeks, setWeeks] = useState<number>(12);

    const fetchDetail = useCallback(async () => {
        try {
            setIsLoading(true);
            setError(null);
            const token = authService.getAuthToken();
            const res = await fetch(`${API_BASE_URL}/api/classrooms/${classId}/analytics/students/${studentId}?weeks=${weeks}`, {
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || 'Erreur');
            setData(json.data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erreur');
        } finally {
            setIsLoading(false);
        }
    }, [classId, studentId, weeks]);

    useEffect(() => { fetchDetail(); }, [fetchDetail]);

    const backToDashboard = () => router.push(`/classrooms/${classId}/analytics`);

    if (isLoading && !data) return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900 flex items-center justify-center">
            <div className="text-center">
                <Loader2 className="w-10 h-10 animate-spin text-[#99334C] mx-auto mb-4" />
                <p className="text-gray-500 font-medium">Chargement de la fiche...</p>
            </div>
        </div>
    );

    if (error || !data) return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900 flex items-center justify-center">
            <div className="text-center">
                <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Erreur</h2>
                <p className="text-gray-500 mb-6">{error}</p>
                <TactileButton variant="primary" onClick={backToDashboard}>Retour au tableau de bord</TactileButton>
            </div>
        </div>
    );

    const { summary: s, classAverages: c } = data;
    const name = `${s.student.firstname} ${s.student.lastname}`.trim();
    const initials = `${s.student.firstname?.[0] ?? ''}${s.student.lastname?.[0] ?? ''}`.toUpperCase();

    const kpis = [
        { label: 'Exercices réussis', value: `${s.exercisesCompleted}/${s.totalExercises}`, ref: `${s.progress} % · classe ${c.completionRate} %`, icon: <Trophy className="w-5 h-5" />, color: 'bg-[#99334C]/10 text-[#99334C]' },
        { label: 'Score moyen aux exercices', value: pct(s.avgPercent), ref: `classe ${pct(c.avgPercent)}`, icon: <Award className="w-5 h-5" />, color: 'bg-green-50 text-green-600 dark:bg-green-900/20' },
        { label: 'Notions lues', value: `${s.reading.notionsRead}/${s.reading.totalNotions}`, ref: `${s.reading.coverage} % · classe ${c.readingCoverage} %`, icon: <BookMarked className="w-5 h-5" />, color: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/20' },
        { label: 'Temps de lecture', value: duration(s.reading.timeSpentS), ref: s.reading.lastReadAt ? `dernière lecture ${date(s.reading.lastReadAt)}` : 'aucune lecture', icon: <Clock className="w-5 h-5" />, color: 'bg-sky-50 text-sky-600 dark:bg-sky-900/20' },
        { label: 'Devoirs rendus', value: `${s.assignments.submitted}/${s.assignments.total}`, ref: `classe ${c.assignmentsSubmissionRate} %`, icon: <ClipboardList className="w-5 h-5" />, color: 'bg-purple-50 text-purple-600 dark:bg-purple-900/20' },
        { label: 'Moyenne aux devoirs', value: pct(s.assignments.avgPercent), ref: `classe ${pct(c.assignmentsAvgPercent)}`, icon: <Target className="w-5 h-5" />, color: 'bg-teal-50 text-teal-600 dark:bg-teal-900/20' },
    ];

    let lastChapter = '';

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900">
            {/* ═══ EN-TÊTE ═══ */}
            <section className="relative bg-gradient-to-br from-[#1a1a2e] to-[#16213e] text-white overflow-hidden py-12">
                <div className="relative max-w-7xl mx-auto px-6">
                    <button onClick={backToDashboard} className="flex items-center gap-2 text-white/60 hover:text-white mb-4 transition-colors text-sm">
                        <ArrowLeft className="w-4 h-4" /> Retour au tableau de bord
                    </button>
                    <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-2xl bg-[#99334C] flex items-center justify-center text-xl font-bold">{initials}</div>
                            <div>
                                <h1 className="text-3xl font-bold">{name}</h1>
                                <p className="text-white/60 text-sm mt-1">
                                    {s.student.email} · inscrit le {date(s.enrolled_at, true)} · dernière activité {s.lastActivity ? date(s.lastActivity) : 'aucune'}
                                </p>
                            </div>
                        </div>
                        <TactileButton variant="ghost" className="!text-white !border-white/20 border hover:!bg-white/10"
                            leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />} onClick={fetchDetail}>
                            Actualiser
                        </TactileButton>
                    </div>
                </div>
            </section>

            {/* ═══ INDICATEURS ═══ */}
            <section className="max-w-7xl mx-auto px-6 -mt-6 relative z-10">
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                    {kpis.map((k, i) => (
                        <motion.div key={k.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                            className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-lg">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${k.color}`}>{k.icon}</div>
                            <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">{k.value}</p>
                            <p className="text-xs text-gray-500 font-medium">{k.label}</p>
                            <p className="text-[11px] text-gray-400 mt-1">{k.ref}</p>
                        </motion.div>
                    ))}
                </div>
            </section>

            <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
                {/* ═══ CONSTATS ═══ */}
                {data.insights.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {data.insights.map((insight, i) => (
                            <div key={i} className={`rounded-xl p-4 border ${insightStyle(insight.type)}`}>
                                <div className="flex items-start gap-3">
                                    <span className="text-xl flex-shrink-0">{insight.icon}</span>
                                    <div>
                                        <p className="text-sm font-bold text-gray-900 dark:text-white">{insight.title}</p>
                                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">{insight.description}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* ═══ ÉVOLUTION ═══ */}
                <Card title="Évolution" icon={<TrendingUp className="w-4 h-4" />} right={
                    <div role="group" aria-label="Période" className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
                        {TREND_WEEK_OPTIONS.map((w) => (
                            <button key={w} type="button" onClick={() => setWeeks(w)} aria-pressed={weeks === w}
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${weeks === w ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}>
                                {w} semaines
                            </button>
                        ))}
                    </div>
                }>
                    <TrendCharts points={data.trends.student} mode="student" />
                </Card>

                {/* ═══ NOTIONS ═══ */}
                <Card title="Maîtrise par notion" icon={<Compass className="w-4 h-4" />}>
                    {data.notions.length === 0 ? (
                        <p className="text-sm text-gray-500">Aucun cours associé à la classe.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className={th}>Notion</th>
                                        <th className={th}>Lecture</th>
                                        <th className={th}>Exercices réussis</th>
                                        <th className={th}>Score moyen</th>
                                        <th className={th}>Statut</th>
                                        <th className={th}>Classe : lecture · réussite</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.notions.map((n) => {
                                        const header = n.chapterTitle !== lastChapter;
                                        lastChapter = n.chapterTitle;
                                        return (
                                            <React.Fragment key={n.notionId}>
                                                {header && (
                                                    <tr><td colSpan={6} className="px-3 pt-4 pb-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">{n.partTitle} · {n.chapterTitle}</td></tr>
                                                )}
                                                <tr className={n.status === 'struggling' ? 'bg-red-50/30 dark:bg-red-900/5' : ''}>
                                                    <td className={td}><span className="text-[11px] text-gray-400 mr-2">{n.position}</span><span className="font-semibold text-gray-900 dark:text-white">{n.name}</span></td>
                                                    <td className={td}>{n.read ? `Lue · ${duration(n.readingTimeS)}` : n.readingTimeS > 0 ? `Survolée · ${n.readingTimeS} s` : 'Non lue'}</td>
                                                    <td className={td}>{n.exercises === 0 ? <span className="text-gray-400">aucun exercice</span> : `${n.passed}/${n.exercises}`}</td>
                                                    <td className={td}>{pct(n.avgPercent)}</td>
                                                    <td className={td}><Badge {...NOTION_STATUS[n.status]} /></td>
                                                    <td className={`${td} text-gray-400`}>{n.classReadingRate} % · {pct(n.classSuccessRate)}</td>
                                                </tr>
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    {/* ═══ EXERCICES ═══ */}
                    <Card title={`Exercices (${data.exercises.length})`} icon={<Target className="w-4 h-4" />}>
                        {data.exercises.length === 0 ? (
                            <p className="text-sm text-gray-500">Aucun exercice dans les cours de la classe.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr>
                                            <th className={th}>Exercice</th>
                                            <th className={th}>Essais</th>
                                            <th className={th}>Meilleur</th>
                                            <th className={th}>Dernier</th>
                                            <th className={th}>Statut</th>
                                            <th className={th}>Réussite classe</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.exercises.map((e) => (
                                            <tr key={e.id}>
                                                <td className={td}>
                                                    <p className="font-semibold text-gray-900 dark:text-white">{e.title}</p>
                                                    <p className="text-[11px] text-gray-400">{e.notionName ?? 'Hors notion'} · sur {e.maxPoints} · seuil {e.passThreshold} %</p>
                                                </td>
                                                <td className={td}>{e.attempts}</td>
                                                <td className={td}>{pct(e.bestPercent)}</td>
                                                <td className={td}>{pct(e.latestPercent)}</td>
                                                <td className={td}>{exerciseBadge(e)}</td>
                                                <td className={`${td} text-gray-400`}>{e.classSuccessRate} %</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>

                    {/* ═══ DEVOIRS ═══ */}
                    <Card title={`Devoirs (${data.assignments.length})`} icon={<ClipboardList className="w-4 h-4" />}>
                        {data.assignments.length === 0 ? (
                            <p className="text-sm text-gray-500">Aucun devoir dans cette classe.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr>
                                            <th className={th}>Devoir</th>
                                            <th className={th}>Échéance</th>
                                            <th className={th}>Remis le</th>
                                            <th className={th}>Note</th>
                                            <th className={th}>Statut</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.assignments.map((a) => (
                                            <tr key={a.id}>
                                                <td className={td}><span className="font-semibold text-gray-900 dark:text-white">{a.title}</span></td>
                                                <td className={`${td} whitespace-nowrap`}>{a.dueDate ? date(a.dueDate) : 'Sans échéance'}</td>
                                                <td className={td}>
                                                    <span className="whitespace-nowrap">{date(a.submittedAt)}</span>
                                                    {a.late && <span className="block text-[11px] font-semibold text-red-600">en retard</span>}
                                                </td>
                                                <td className={td}>
                                                    {a.percent === null ? '—' : <span className="whitespace-nowrap">{pct(a.percent)}</span>}
                                                    <span className="block text-[11px] text-gray-400">sur {a.maxPoints}</span>
                                                </td>
                                                <td className={td}><Badge {...ASSIGNMENT_STATUS[a.status]} /></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
}
