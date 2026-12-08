"use client";

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    ArrowLeft, Users, BookOpen, Target, Trophy, TrendingUp,
    TrendingDown, AlertCircle, BarChart3, ChevronDown, ChevronUp,
    Award, Clock, Lightbulb, Zap, Brain, Loader2, RefreshCw,
    CircleDot, CheckSquare, Type, Code2, PuzzleIcon, Eye, BookMarked, ClipboardList, CalendarClock, ChevronRight, Search
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { TactileButton } from '@/components/UI/TactileButton';
import { Skeleton } from '@/components/UI/Skeleton';
import toast from 'react-hot-toast';
import { authService } from '@/services/authService';
import { TrendCharts, TREND_WEEK_OPTIONS } from './TrendCharts';
import { NotionMastery } from './NotionMastery';
import type { AnalyticsData } from './types';
import { ExportMenu } from './ExportMenu';
import { DropoutAlerts } from './DropoutAlerts';
import { PassThresholdControl } from './PassThresholdControl';
import { CLASS_EXPORTS, exportClassCsv } from './exports';
import { STUDENT_FILTERS, matchesFilter, matchesSearch, type StudentFilter } from './studentFilters';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

// ─────────────────────────────────────────
// HELPER COMPONENTS
// ─────────────────────────────────────────
const EXERCISE_TYPE_ICONS: Record<string, React.ReactNode> = {
    QCU: <CircleDot className="w-3.5 h-3.5" />,
    QCM: <CheckSquare className="w-3.5 h-3.5" />,
    QRO: <Type className="w-3.5 h-3.5" />,
    QROA: <Brain className="w-3.5 h-3.5" />,
    CODE: <Code2 className="w-3.5 h-3.5" />,
    FILL_BLANKS: <PuzzleIcon className="w-3.5 h-3.5" />,
};

const ProgressRing = ({ percentage, size = 48, strokeWidth = 5, color = '#99334C' }: {
    percentage: number; size?: number; strokeWidth?: number; color?: string;
}) => {
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const offset = circumference - (percentage / 100) * circumference;

    return (
        <svg width={size} height={size} className="transform -rotate-90">
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={strokeWidth} className="text-gray-100 dark:text-gray-800" />
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={strokeWidth}
                strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round"
                className="transition-all duration-1000 ease-out" />
            <text x={size / 2} y={size / 2} textAnchor="middle" dominantBaseline="central" transform={`rotate(90 ${size / 2} ${size / 2})`}
                className="text-xs font-bold fill-gray-900 dark:fill-white">
                {percentage}%
            </text>
        </svg>
    );
};

/** Durée lisible : « 45 s », « 12 min », « 1 h 05 ». */
const formatDuration = (seconds: number): string => {
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
};

const MiniBar = ({ value, max, color = 'bg-[#99334C]' }: { value: number; max: number; color?: string }) => {
    const width = max > 0 ? Math.round((value / max) * 100) : 0;
    return (
        <div className="w-full h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
            <div className={`h-full ${color} rounded-full transition-all duration-700`} style={{ width: `${width}%` }} />
        </div>
    );
};

const ScoreDistributionChart = ({ data, threshold }: { data: { excellent: number; good: number; struggling: number; failing: number }; threshold: number }) => {
    const total = data.excellent + data.good + data.struggling + data.failing;
    if (total === 0) return <p className="text-sm text-gray-400 text-center py-4">Aucune donnée</p>;

    const segments = [
        { label: 'Excellent (≥ 80 %)', value: data.excellent, color: 'bg-green-500', textColor: 'text-green-600' },
        { label: `Réussi (${threshold}–80 %)`, value: data.good, color: 'bg-blue-500', textColor: 'text-blue-600' },
        { label: `Difficulté (${threshold / 2}–${threshold} %)`, value: data.struggling, color: 'bg-amber-500', textColor: 'text-amber-600' },
        { label: `Échec (< ${threshold / 2} %)`, value: data.failing, color: 'bg-red-500', textColor: 'text-red-600' },
    ];

    return (
        <div className="space-y-3">
            {/* Stacked bar */}
            <div className="h-6 rounded-full overflow-hidden flex bg-gray-100 dark:bg-gray-800">
                {segments.map(seg => {
                    const pct = total > 0 ? (seg.value / total) * 100 : 0;
                    if (pct === 0) return null;
                    return (
                        <div key={seg.label} className={`${seg.color} transition-all duration-700`} style={{ width: `${pct}%` }}
                            title={`${seg.label}: ${seg.value} (${Math.round(pct)}%)`} />
                    );
                })}
            </div>
            {/* Legend */}
            <div className="grid grid-cols-2 gap-2">
                {segments.map(seg => (
                    <div key={seg.label} className="flex items-center gap-2 text-xs">
                        <div className={`w-2.5 h-2.5 rounded-full ${seg.color}`} />
                        <span className="text-gray-500">{seg.label}</span>
                        <span className={`font-bold ${seg.textColor}`}>{seg.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

// ─────────────────────────────────────────
// MAIN DASHBOARD
// ─────────────────────────────────────────
const AnalyticsDashboard = () => {
    const router = useRouter();
    const params = useParams();
    const classId = params.classId as string;

    const [data, setData] = useState<AnalyticsData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'overview' | 'students' | 'notions' | 'exercises' | 'assignments'>('overview');
    const [sortStudents, setSortStudents] = useState<'progress' | 'score' | 'name' | 'activity'>('progress');
    const [studentFilter, setStudentFilter] = useState<StudentFilter>('all');
    const [studentSearch, setStudentSearch] = useState('');
    const [expandedStudent, setExpandedStudent] = useState<string | null>(null);
    const [trendWeeks, setTrendWeeks] = useState<number>(12);

    const fetchAnalytics = useCallback(async () => {
        try {
            setIsLoading(true);
            const token = authService.getAuthToken();
            const res = await fetch(`${API_BASE_URL}/api/classrooms/${classId}/analytics?weeks=${trendWeeks}`, {
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                }
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || 'Erreur');
            setData(json.data);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    }, [classId, trendWeeks]);

    useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

    // ═══════ SORTED STUDENTS ═══════
    const sortedStudents = useMemo(() => {
        if (!data) return [];
        const threshold = data.overview.passThreshold;
        const students = data.students.filter((s) => matchesFilter(s, studentFilter, threshold) && matchesSearch(s, studentSearch));
        switch (sortStudents) {
            case 'progress': return students.sort((a, b) => b.progress - a.progress);
            case 'score': return students.sort((a, b) => (b.avgPercent ?? -1) - (a.avgPercent ?? -1));
            case 'name': return students.sort((a, b) => a.student.lastname.localeCompare(b.student.lastname));
            case 'activity': return students.sort((a, b) => {
                if (!a.lastActivity) return 1;
                if (!b.lastActivity) return -1;
                return new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime();
            });
            default: return students;
        }
    }, [data, sortStudents, studentFilter, studentSearch]);

    const filterCounts = useMemo(() => Object.fromEntries(STUDENT_FILTERS.map((f) => [
        f.id, data ? data.students.filter((s) => matchesFilter(s, f.id, data.overview.passThreshold)).length : 0,
    ])) as Record<StudentFilter, number>, [data]);

    /** Couleur d'un score en % du barème, relative au seuil de réussite de la classe. */
    const getScoreColor = (percent: number | null): string => {
        if (percent === null) return 'text-gray-400';
        const threshold = data?.overview.passThreshold ?? 50;
        if (percent >= 80) return 'text-green-600';
        if (percent >= threshold) return 'text-blue-600';
        if (percent >= threshold / 2) return 'text-amber-600';
        return 'text-red-600';
    };

    /** Affichage d'un pourcentage, « — » si aucune note. */
    const formatPercent = (percent: number | null): string => (percent === null ? '—' : `${percent.toLocaleString('fr-FR')} %`);

    const getProgressColor = (pct: number): string => {
        if (pct >= 80) return '#22c55e';
        if (pct >= 50) return '#3b82f6';
        if (pct > 0) return '#f59e0b';
        return '#d1d5db';
    };

    const getSuccessRateColor = (rate: number): string => {
        if (rate >= 70) return 'bg-green-500';
        if (rate >= 40) return 'bg-amber-500';
        return 'bg-red-500';
    };

    const getInsightStyle = (type: string) => {
        switch (type) {
            case 'success': return 'bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800';
            case 'warning': return 'bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800';
            case 'suggestion': return 'bg-blue-50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800';
            default: return 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700';
        }
    };

    // ═══════ LOADING ═══════
    if (isLoading) return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900 flex items-center justify-center">
            <div className="text-center">
                <Loader2 className="w-10 h-10 animate-spin text-[#99334C] mx-auto mb-4" />
                <p className="text-gray-500 font-medium">Analyse en cours...</p>
            </div>
        </div>
    );

    if (error || !data) return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900 flex items-center justify-center">
            <div className="text-center">
                <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Erreur</h2>
                <p className="text-gray-500 mb-6">{error}</p>
                <TactileButton variant="primary" onClick={() => router.push(`/classrooms/${classId}`)}>Retour</TactileButton>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900">
            {/* ═══════ HEADER ═══════ */}
            <section className="relative bg-gradient-to-br from-[#1a1a2e] to-[#16213e] text-white overflow-hidden py-12">
                <div className="absolute inset-0 opacity-5">
                    <div className="absolute inset-0" style={{
                        backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)',
                        backgroundSize: '20px 20px'
                    }} />
                </div>

                <div className="relative max-w-7xl mx-auto px-6">
                    <button onClick={() => router.push(`/classrooms/${classId}`)}
                        className="flex items-center gap-2 text-white/60 hover:text-white mb-4 transition-colors text-sm">
                        <ArrowLeft className="w-4 h-4" /> Retour à la classe
                    </button>

                    <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                        <div>
                            <h1 className="text-3xl md:text-4xl font-bold flex items-center gap-3">
                                <BarChart3 className="w-8 h-8 text-[#99334C]" /> Dashboard Analytics
                            </h1>
                            <p className="text-white/60 mt-1">Suivi détaillé de la progression des étudiants</p>
                            <div className="mt-2">
                                <PassThresholdControl classId={classId} value={data.classroom?.passThreshold ?? null} onSaved={fetchAnalytics} />
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <ExportMenu items={CLASS_EXPORTS.map((e) => ({
                                label: e.label,
                                onSelect: () => exportClassCsv(data, e.kind, data.classroom?.name ?? 'classe'),
                            }))} />
                            <TactileButton variant="ghost" className="!text-white !border-white/20 border hover:!bg-white/10"
                                leftIcon={<RefreshCw className="w-4 h-4" />} onClick={fetchAnalytics}>
                                Actualiser
                            </TactileButton>
                        </div>
                    </div>
                </div>
            </section>

            {/* ═══════ KPI CARDS ═══════ */}
            <section className="max-w-7xl mx-auto px-6 -mt-6 relative z-10">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                        { label: 'Étudiants', value: data.overview.totalStudents, icon: <Users className="w-5 h-5" />, color: 'bg-blue-50 text-blue-600 dark:bg-blue-900/20' },
                        { label: 'Score moyen aux exercices', value: formatPercent(data.overview.avgPercent), icon: <Award className="w-5 h-5" />, color: 'bg-green-50 text-green-600 dark:bg-green-900/20' },
                        { label: 'Exercices réussis', value: `${data.overview.completionRate} %`, icon: <Trophy className="w-5 h-5" />, color: 'bg-[#99334C]/10 text-[#99334C]' },
                        { label: 'Soumissions d\'exercices', value: data.overview.totalSubmissions, icon: <Zap className="w-5 h-5" />, color: 'bg-amber-50 text-amber-600 dark:bg-amber-900/20' },
                        { label: `Notions lues en moyenne (${data.overview.reading.totalNotions} au total)`, value: `${data.overview.reading.avgCoverage} %`, icon: <BookMarked className="w-5 h-5" />, color: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/20' },
                        { label: 'Temps de lecture moyen par étudiant', value: formatDuration(data.overview.reading.avgTimeSpentS), icon: <Clock className="w-5 h-5" />, color: 'bg-sky-50 text-sky-600 dark:bg-sky-900/20' },
                        { label: `Devoirs rendus (${data.overview.assignments.total} devoirs)`, value: `${data.overview.assignments.submissionRate} %`, icon: <ClipboardList className="w-5 h-5" />, color: 'bg-purple-50 text-purple-600 dark:bg-purple-900/20' },
                        { label: 'Moyenne aux devoirs', value: formatPercent(data.overview.assignments.avgPercent), icon: <Target className="w-5 h-5" />, color: 'bg-teal-50 text-teal-600 dark:bg-teal-900/20' },
                    ].map((kpi, i) => (
                        <motion.div key={kpi.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.08 }}
                            className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-100 dark:border-gray-800 shadow-lg">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${kpi.color}`}>{kpi.icon}</div>
                            <p className="text-2xl font-bold text-gray-900 dark:text-white">{kpi.value}</p>
                            <p className="text-xs text-gray-500 font-medium">{kpi.label}</p>
                        </motion.div>
                    ))}
                </div>
            </section>

            {/* ═══════ ALERTES DE DÉCROCHAGE ═══════ */}
            <div className="max-w-7xl mx-auto px-6 mt-8 empty:hidden">
                <DropoutAlerts classId={classId} refreshKey={data} />
            </div>

            {/* ═══════ INSIGHTS PANEL ═══════ */}
            {data.insights.length > 0 && (
                <section className="max-w-7xl mx-auto px-6 mt-8">
                    <div className="flex items-center gap-3 mb-4">
                        <Lightbulb className="w-5 h-5 text-amber-500" />
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Analyses & Suggestions</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {data.insights.map((insight, i) => (
                            <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.3 + i * 0.08 }}
                                className={`rounded-xl p-4 border ${getInsightStyle(insight.type)}`}>
                                <div className="flex items-start gap-3">
                                    <span className="text-xl flex-shrink-0">{insight.icon}</span>
                                    <div>
                                        <p className="text-sm font-bold text-gray-900 dark:text-white">{insight.title}</p>
                                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">{insight.description}</p>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </section>
            )}

            {/* ═══════ TAB NAVIGATION ═══════ */}
            <section className="max-w-7xl mx-auto px-6 mt-8">
                <div className="flex gap-1 bg-white dark:bg-gray-900 rounded-xl p-1 border border-gray-200 dark:border-gray-800 w-fit">
                    {[
                        { id: 'overview' as const, label: 'Vue d\'ensemble', icon: <BarChart3 className="w-4 h-4" /> },
                        { id: 'students' as const, label: 'Étudiants', icon: <Users className="w-4 h-4" /> },
                        { id: 'notions' as const, label: 'Notions', icon: <BookMarked className="w-4 h-4" /> },
                        { id: 'exercises' as const, label: 'Exercices', icon: <Target className="w-4 h-4" /> },
                        { id: 'assignments' as const, label: 'Devoirs', icon: <ClipboardList className="w-4 h-4" /> },
                    ].map(tab => (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === tab.id
                                ? 'bg-[#99334C] text-white shadow-lg'
                                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 dark:hover:text-white'
                                }`}>
                            {tab.icon} {tab.label}
                        </button>
                    ))}
                </div>
            </section>

            {/* ═══════ TAB CONTENT ═══════ */}
            <section className="max-w-7xl mx-auto px-6 mt-6 pb-16">
                <AnimatePresence mode="wait">
                    {/* ═══ OVERVIEW TAB ═══ */}
                    {activeTab === 'overview' && (
                        <motion.div key="overview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {/* Évolution hebdomadaire de la classe */}
                            <div className="lg:col-span-2 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-6">
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                    <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                        <TrendingUp className="w-4 h-4 text-[#99334C]" /> Évolution de la classe
                                    </h3>
                                    <div role="group" aria-label="Période" className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
                                        {TREND_WEEK_OPTIONS.map((w) => (
                                            <button key={w} type="button" onClick={() => setTrendWeeks(w)} aria-pressed={trendWeeks === w}
                                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${trendWeeks === w ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}>
                                                {w} semaines
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <TrendCharts points={data.trends.class} mode="class" />
                            </div>

                            {/* Score Distribution */}
                            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-6">
                                <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                    <BarChart3 className="w-4 h-4 text-[#99334C]" /> Distribution des scores
                                </h3>
                                <ScoreDistributionChart data={data.overview.scoreDistribution} threshold={data.overview.passThreshold} />
                            </div>

                            {/* Completion ring */}
                            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-6">
                                <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                    <Trophy className="w-4 h-4 text-[#99334C]" /> Complétion globale
                                </h3>
                                <div className="flex items-center justify-center gap-8 py-4">
                                    <ProgressRing percentage={data.overview.completionRate} size={100} strokeWidth={8}
                                        color={getProgressColor(data.overview.completionRate)} />
                                    <div className="space-y-2">
                                        <div className="text-sm"><span className="font-bold text-gray-900 dark:text-white">{data.overview.totalSubmissions}</span><span className="text-gray-500"> soumissions</span></div>
                                        <div className="text-sm"><span className="font-bold text-gray-900 dark:text-white">{formatPercent(data.overview.avgPercent)}</span><span className="text-gray-500"> score moyen</span></div>
                                        <div className="text-sm"><span className="font-bold text-gray-900 dark:text-white">{data.overview.passThreshold} %</span><span className="text-gray-500"> seuil de réussite</span></div>
                                        <div className="text-sm"><span className="font-bold text-gray-900 dark:text-white">{data.overview.totalExercises}</span><span className="text-gray-500"> exercices</span></div>
                                    </div>
                                </div>
                            </div>

                            {/* Top exercises by difficulty */}
                            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-6 lg:col-span-2">
                                <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                    <TrendingDown className="w-4 h-4 text-amber-500" /> Classement des exercices par difficulté
                                </h3>
                                <div className="space-y-3">
                                    {data.exercises.slice(0, 8).map((ex, i) => (
                                        <div key={ex.id} className="flex items-center gap-4">
                                            <span className="text-xs font-mono text-gray-400 w-5">{i + 1}</span>
                                            <div className="w-6 h-6 rounded-lg bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-500">
                                                {EXERCISE_TYPE_ICONS[ex.type] || <Target className="w-3.5 h-3.5" />}
                                            </div>
                                            <p className="text-sm font-medium text-gray-900 dark:text-white flex-1 truncate">{ex.title}</p>
                                            <div className="w-32"><MiniBar value={ex.successRate} max={100} color={getSuccessRateColor(ex.successRate)} /></div>
                                            <span className="text-sm font-bold w-10 text-right" style={{ color: getProgressColor(ex.successRate) }}>{ex.successRate}%</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {/* ═══ STUDENTS TAB ═══ */}
                    {activeTab === 'students' && (
                        <motion.div key="students" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            {/* Sort controls */}
                            {/* Filtres : recherche + critères, sur une ligne */}
                            <div className="flex flex-wrap items-center gap-2 mb-3">
                                <label className="relative">
                                    <span className="sr-only">Rechercher un étudiant</span>
                                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input type="search" value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)}
                                        placeholder="Nom, prénom ou e-mail"
                                        className="pl-8 pr-3 py-1.5 w-56 rounded-lg text-xs bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#99334C]/30" />
                                </label>
                                {STUDENT_FILTERS.map((f) => (
                                    <button key={f.id} type="button" title={f.title} aria-pressed={studentFilter === f.id}
                                        onClick={() => setStudentFilter(f.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${studentFilter === f.id
                                            ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white'
                                            : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-gray-400'}`}>
                                        {f.label} <span className="tabular-nums opacity-70">{filterCounts[f.id]}</span>
                                    </button>
                                ))}
                            </div>
                            <div className="flex items-center gap-2 mb-4">
                                <span className="text-xs font-medium text-gray-500">Trier par :</span>
                                {[
                                    { id: 'progress' as const, label: 'Progression' },
                                    { id: 'score' as const, label: 'Score' },
                                    { id: 'name' as const, label: 'Nom' },
                                    { id: 'activity' as const, label: 'Activité' },
                                ].map(s => (
                                    <button key={s.id} onClick={() => setSortStudents(s.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${sortStudents === s.id
                                            ? 'bg-[#99334C] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700'}`}>
                                        {s.label}
                                    </button>
                                ))}
                            </div>

                            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden">
                                {sortedStudents.length === 0 ? (
                                    <div className="text-center py-12 text-gray-500">
                                        <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                        <p>{data.students.length === 0 ? 'Aucun étudiant inscrit' : 'Aucun étudiant ne correspond à ces critères'}</p>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                                        {sortedStudents.map((s, i) => (
                                            <motion.div key={s.student.user_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}>
                                                <button onClick={() => setExpandedStudent(expandedStudent === s.student.user_id ? null : s.student.user_id)}
                                                    className="w-full flex items-center gap-4 px-6 py-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors text-left">
                                                    {/* Avatar */}
                                                    <div className="w-10 h-10 bg-gradient-to-br from-[#99334C]/20 to-[#99334C]/40 rounded-full flex items-center justify-center text-sm font-bold text-[#99334C] flex-shrink-0">
                                                        {s.student.firstname?.[0]}{s.student.lastname?.[0]}
                                                    </div>

                                                    {/* Name */}
                                                    <div className="min-w-0 flex-1">
                                                        <p className="font-semibold text-sm text-gray-900 dark:text-white truncate">
                                                            {s.student.firstname} {s.student.lastname}
                                                        </p>
                                                        <p className="text-xs text-gray-400 truncate">{s.student.email}</p>
                                                    </div>

                                                    {/* Progress ring */}
                                                    <div className="hidden sm:block flex-shrink-0">
                                                        <ProgressRing percentage={s.progress} size={40} strokeWidth={4} color={getProgressColor(s.progress)} />
                                                    </div>

                                                    {/* Score */}
                                                    <div className="hidden md:flex flex-col items-center flex-shrink-0 w-16">
                                                        <span className={`text-lg font-bold ${getScoreColor(s.avgPercent)}`}>{formatPercent(s.avgPercent)}</span>
                                                        <span className="text-[10px] text-gray-400">moyenne</span>
                                                    </div>

                                                    {/* Exercises count */}
                                                    <div className="hidden lg:flex flex-col items-center flex-shrink-0 w-20">
                                                        <span className="text-sm font-bold text-gray-900 dark:text-white">{s.exercisesCompleted}/{s.totalExercises}</span>
                                                        <span className="text-[10px] text-gray-400">complétés</span>
                                                    </div>

                                                    {/* Reading */}
                                                    <div className="hidden lg:flex flex-col items-center flex-shrink-0 w-20">
                                                        <span className="text-sm font-bold text-gray-900 dark:text-white">{s.reading.notionsRead}/{s.reading.totalNotions}</span>
                                                        <span className="text-[10px] text-gray-400">notions lues</span>
                                                    </div>

                                                    {/* Assignments */}
                                                    <div className="hidden lg:flex flex-col items-center flex-shrink-0 w-20">
                                                        <span className={`text-sm font-bold ${s.assignments.missing > 0 ? 'text-red-600' : 'text-gray-900 dark:text-white'}`}>{s.assignments.submitted}/{s.assignments.total}</span>
                                                        <span className="text-[10px] text-gray-400">devoirs rendus</span>
                                                    </div>

                                                    {/* Last activity */}
                                                    <div className="hidden xl:block flex-shrink-0 w-24 text-right">
                                                        {s.lastActivity ? (
                                                            <span className="text-xs text-gray-400 flex items-center gap-1 justify-end">
                                                                <Clock className="w-3 h-3" />
                                                                {new Date(s.lastActivity).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                                                            </span>
                                                        ) : (
                                                            <span className="text-xs text-red-400">Inactif</span>
                                                        )}
                                                    </div>

                                                    {expandedStudent === s.student.user_id
                                                        ? <ChevronUp className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                                        : <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />}
                                                </button>

                                                {/* Expanded details */}
                                                <AnimatePresence>
                                                    {expandedStudent === s.student.user_id && (
                                                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                                            className="overflow-hidden bg-gray-50 dark:bg-gray-800/50 px-6 py-4">
                                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Progression</p>
                                                                    <p className="text-xl font-bold" style={{ color: getProgressColor(s.progress) }}>{s.progress}%</p>
                                                                </div>
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Score moyen</p>
                                                                    <p className={`text-xl font-bold ${getScoreColor(s.avgPercent)}`}>{formatPercent(s.avgPercent)}</p>
                                                                </div>
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Tentatives</p>
                                                                    <p className="text-xl font-bold text-gray-900 dark:text-white">{s.totalSubmissions}</p>
                                                                </div>
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Exercices tentés</p>
                                                                    <p className="text-xl font-bold text-gray-900 dark:text-white">{s.exercisesAttempted}/{s.totalExercises}</p>
                                                                </div>
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Notions lues</p>
                                                                    <p className="text-xl font-bold text-gray-900 dark:text-white">{s.reading.notionsRead}/{s.reading.totalNotions} <span className="text-sm text-gray-400">({s.reading.coverage} %)</span></p>
                                                                </div>
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Temps de lecture</p>
                                                                    <p className="text-xl font-bold text-gray-900 dark:text-white">{formatDuration(s.reading.timeSpentS)}</p>
                                                                </div>
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Devoirs rendus</p>
                                                                    <p className="text-xl font-bold text-gray-900 dark:text-white">{s.assignments.submitted}/{s.assignments.total}</p>
                                                                    {(s.assignments.missing > 0 || s.assignments.pending > 0) && (
                                                                        <p className="text-[11px] mt-0.5">
                                                                            {s.assignments.missing > 0 && <span className="text-red-600">{s.assignments.missing} en retard </span>}
                                                                            {s.assignments.pending > 0 && <span className="text-gray-500">{s.assignments.pending} à corriger</span>}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <div className="text-center p-3 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs text-gray-500">Moyenne aux devoirs</p>
                                                                    <p className={`text-xl font-bold ${getScoreColor(s.assignments.avgPercent)}`}>{formatPercent(s.assignments.avgPercent)}</p>
                                                                </div>
                                                            </div>
                                                            <div className="mt-3">
                                                                <MiniBar value={s.progress} max={100} color={s.progress >= 80 ? 'bg-green-500' : s.progress >= 50 ? 'bg-blue-500' : 'bg-amber-500'} />
                                                            </div>
                                                            <div className="mt-4 flex justify-end">
                                                                <button type="button"
                                                                    onClick={() => router.push(`/classrooms/${classId}/analytics/${s.student.user_id}`)}
                                                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#99334C] hover:underline">
                                                                    Voir la fiche complète <ChevronRight className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                            {data.trends.students[s.student.user_id] && (
                                                                <div className="mt-4 p-4 bg-white dark:bg-gray-900 rounded-xl">
                                                                    <p className="text-xs font-bold text-gray-900 dark:text-white mb-3">Évolution sur {trendWeeks} semaines</p>
                                                                    <TrendCharts points={data.trends.students[s.student.user_id]} mode="student" compact />
                                                                </div>
                                                            )}
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </motion.div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}

                    {/* ═══ EXERCISES TAB ═══ */}
                    {activeTab === 'exercises' && (
                        <motion.div key="exercises" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            {data.exercises.length === 0 ? (
                                <div className="text-center py-16 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800">
                                    <Target className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                                    <h3 className="text-lg font-bold text-gray-700 dark:text-gray-300 mb-2">Aucun exercice</h3>
                                    <p className="text-gray-500 text-sm">Créez des exercices dans l&apos;éditeur pour voir les statistiques ici.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {data.exercises.map((ex, i) => (
                                        <motion.div key={ex.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: i * 0.05 }}
                                            className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5 hover:shadow-md transition-all">
                                            {/* Header */}
                                            <div className="flex items-start justify-between mb-4">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-8 h-8 rounded-lg bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-500">
                                                        {EXERCISE_TYPE_ICONS[ex.type] || <Target className="w-4 h-4" />}
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{ex.title}</p>
                                                        <p className="text-[10px] text-gray-400 uppercase font-semibold">{ex.type}</p>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Success rate bar */}
                                            <div className="mb-4">
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <span className="text-xs text-gray-500">Taux de réussite</span>
                                                    <span className="text-sm font-bold" style={{ color: getProgressColor(ex.successRate) }}>{ex.successRate}%</span>
                                                </div>
                                                <MiniBar value={ex.successRate} max={100} color={getSuccessRateColor(ex.successRate)} />
                                            </div>

                                            {/* Stats grid */}
                                            <div className="grid grid-cols-3 gap-2 text-center">
                                                <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                    <p className="text-xs text-gray-400">Score moy.</p>
                                                    <p className={`text-sm font-bold ${getScoreColor(ex.avgPercent)}`}>{formatPercent(ex.avgPercent)}</p>
                                                </div>
                                                <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                    <p className="text-xs text-gray-400">Tentatives</p>
                                                    <p className="text-sm font-bold text-gray-900 dark:text-white">{ex.studentsAttempted}/{ex.totalStudents}</p>
                                                </div>
                                                <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                    <p className="text-xs text-gray-400">Moy. essais</p>
                                                    <p className="text-sm font-bold text-gray-900 dark:text-white">{ex.avgAttempts}×</p>
                                                </div>
                                            </div>
                                        </motion.div>
                                    ))}
                                </div>
                            )}
                        </motion.div>
                    )}

                    {/* ═══ NOTIONS TAB ═══ */}
                    {activeTab === 'notions' && (
                        <motion.div key="notions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            <NotionMastery notions={data.notions} threshold={data.overview.passThreshold} />
                        </motion.div>
                    )}

                    {/* ═══ ASSIGNMENTS TAB ═══ */}
                    {activeTab === 'assignments' && (
                        <motion.div key="assignments" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            {data.assignments.length === 0 ? (
                                <div className="text-center py-16 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800">
                                    <ClipboardList className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                                    <h3 className="text-lg font-bold text-gray-700 dark:text-gray-300 mb-2">Aucun devoir</h3>
                                    <p className="text-gray-500 text-sm">Les devoirs de la classe apparaîtront ici avec leur taux de remise et leurs résultats.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {data.assignments.map((a, i) => (
                                        <motion.div key={a.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: i * 0.05 }}
                                            className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm p-5">
                                            <div className="flex items-start gap-2.5 mb-4">
                                                <div className="w-8 h-8 rounded-lg bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-500">
                                                    <ClipboardList className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{a.title}</p>
                                                    <p className="text-[11px] text-gray-400 flex items-center gap-1">
                                                        <CalendarClock className="w-3 h-3" />
                                                        {a.dueDate
                                                            ? `Échéance : ${new Date(a.dueDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}`
                                                            : 'Sans échéance'}
                                                        {' · '}noté sur {a.maxPoints}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="mb-4">
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <span className="text-xs text-gray-500">Remis</span>
                                                    <span className="text-sm font-bold text-gray-900 dark:text-white">{a.submitted}/{a.totalStudents}</span>
                                                </div>
                                                <MiniBar value={a.submitted} max={a.totalStudents} color="bg-purple-500" />
                                            </div>

                                            <div className="grid grid-cols-3 gap-2 text-center">
                                                <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                    <p className="text-xs text-gray-400">Moyenne</p>
                                                    <p className={`text-sm font-bold ${getScoreColor(a.avgPercent)}`}>{formatPercent(a.avgPercent)}</p>
                                                </div>
                                                <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                    <p className="text-xs text-gray-400">À corriger</p>
                                                    <p className="text-sm font-bold text-gray-900 dark:text-white">{a.pending}</p>
                                                </div>
                                                <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                                    <p className="text-xs text-gray-400">En retard</p>
                                                    <p className={`text-sm font-bold ${a.missing > 0 ? 'text-red-600' : 'text-gray-900 dark:text-white'}`}>{a.missing}</p>
                                                </div>
                                            </div>
                                        </motion.div>
                                    ))}
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </section>
        </div>
    );
};

export default AnalyticsDashboard;
