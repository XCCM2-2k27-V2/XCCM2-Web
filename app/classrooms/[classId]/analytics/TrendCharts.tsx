'use client';

/**
 * Évolution hebdomadaire (classe ou étudiant) : progression cumulée et activité de la semaine.
 *
 * Couleurs : palette catégorielle validée (validate_palette.js, clair et sombre) ;
 * l'orange est sous 3:1 en mode clair → légende, étiquettes en fin de courbe et vue tableau.
 */

import React, { useState } from 'react';
import {
    type LabelProps, ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList,
} from 'recharts';
import { Table2, LineChart as LineChartIcon } from 'lucide-react';

export interface TrendPoint {
    weekStart: string;
    activeStudents: number;
    readingTimeS: number;
    exerciseAttempts: number;
    avgAttemptPercent: number | null;
    assignmentsSubmitted: number;
    completionRate: number;
    readingCoverage: number;
}

export interface ClassTrends {
    weeks: string[];
    class: TrendPoint[];
    students: Record<string, TrendPoint[]>;
}

const SERIES = [
    { key: 'completionRate' as const, label: 'Exercices réussis', color: 'var(--series-1)' },
    { key: 'readingCoverage' as const, label: 'Notions lues', color: 'var(--series-2)' },
];

const weekLabel = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const minutes = (s: number) => Math.round(s / 60);

const pct = (n: number | null) => (n === null ? '—' : `${n.toLocaleString('fr-FR')} %`);

/** Infobulle commune : la semaine, puis toutes les valeurs, dans les encres de texte. */
const WeekTooltip = ({ active, payload, mode }: { active?: boolean; payload?: { payload: TrendPoint }[]; mode: 'class' | 'student' }) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload;
    const rows: [string, string, string?][] = [
        ['Exercices réussis', `${p.completionRate} %`, 'var(--series-1)'],
        ['Notions lues', `${p.readingCoverage} %`, 'var(--series-2)'],
        ...(mode === 'class' ? [['Étudiants actifs', String(p.activeStudents)] as [string, string]] : []),
        ['Temps de lecture', `${minutes(p.readingTimeS)} min`],
        ['Tentatives d\'exercices', String(p.exerciseAttempts)],
        ['Score moyen des tentatives', pct(p.avgAttemptPercent)],
        ['Devoirs remis', String(p.assignmentsSubmitted)],
    ];
    return (
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg px-3 py-2 text-xs">
            <p className="font-bold text-gray-900 dark:text-white mb-1">Semaine du {weekLabel(p.weekStart)}</p>
            {rows.map(([label, value, color]) => (
                <p key={label} className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: color ?? 'transparent' }} />
                    <span className="flex-1">{label}</span>
                    <span className="font-semibold text-gray-900 dark:text-white tabular-nums">{value}</span>
                </p>
            ))}
        </div>
    );
};

const axisProps = {
    tick: { fill: 'var(--text-secondary)', fontSize: 11 },
    axisLine: false,
    tickLine: false,
} as const;

export const TrendCharts = ({ points, mode, compact = false }: { points: TrendPoint[]; mode: 'class' | 'student'; compact?: boolean }) => {
    const [showTable, setShowTable] = useState(false);
    const data = points.map((p) => ({ ...p, label: weekLabel(p.weekStart), readingMin: minutes(p.readingTimeS) }));
    const last = data.length - 1;
    const activity = mode === 'class'
        ? { key: 'activeStudents' as const, title: 'Étudiants actifs par semaine', unit: '' }
        : { key: 'readingMin' as const, title: 'Temps de lecture par semaine', unit: ' min' };
    const height = compact ? 180 : 240;

    const endLabel = (seriesKey: 'completionRate' | 'readingCoverage') =>
        // Étiquette directe sur le dernier point uniquement (jamais sur chaque point)
        function EndLabel(props: LabelProps) {
            if (props.index !== last) return null;
            const other = data[last][seriesKey === 'completionRate' ? 'readingCoverage' : 'completionRate'];
            const value = Number(props.value);
            const shift = Math.abs(value - other) < 8 ? (value >= other ? -8 : 8) : 0; // évite le chevauchement
            return (
                <text x={Number(props.x) + 8} y={Number(props.y) + 4 + shift} fontSize={11} fill="var(--text-primary)">
                    {value} %
                </text>
            );
        };

    return (
        <div className="analytics-viz">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-4 text-xs text-gray-600 dark:text-gray-300">
                    {SERIES.map((s) => (
                        <span key={s.key} className="flex items-center gap-1.5">
                            <span className="w-3 h-0.5 rounded" style={{ background: s.color }} />
                            {s.label} (cumulé)
                        </span>
                    ))}
                </div>
                <button type="button" onClick={() => setShowTable((v) => !v)}
                    className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900 dark:hover:text-white">
                    {showTable ? <LineChartIcon className="w-3.5 h-3.5" /> : <Table2 className="w-3.5 h-3.5" />}
                    {showTable ? 'Graphiques' : 'Tableau'}
                </button>
            </div>

            {showTable ? (
                <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                        <thead>
                            <tr className="text-gray-500">
                                {['Semaine du', 'Exercices réussis', 'Notions lues', ...(mode === 'class' ? ['Étudiants actifs'] : []), 'Lecture', 'Tentatives', 'Score moyen', 'Devoirs remis'].map((h) => (
                                    <th key={h} className="border border-gray-200 dark:border-gray-700 px-2 py-1 text-left font-medium">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="text-gray-900 dark:text-gray-100 tabular-nums">
                            {data.map((p) => (
                                <tr key={p.weekStart}>
                                    <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{p.label}</td>
                                    <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{p.completionRate} %</td>
                                    <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{p.readingCoverage} %</td>
                                    {mode === 'class' && <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{p.activeStudents}</td>}
                                    <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{p.readingMin} min</td>
                                    <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{p.exerciseAttempts}</td>
                                    <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{pct(p.avgAttemptPercent)}</td>
                                    <td className="border border-gray-200 dark:border-gray-700 px-2 py-1">{p.assignmentsSubmitted}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className={`grid gap-6 ${compact ? 'md:grid-cols-2' : 'lg:grid-cols-2'}`}>
                    <figure aria-label="Progression cumulée en pourcentage">
                        <figcaption className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">Progression cumulée</figcaption>
                        <ResponsiveContainer width="100%" height={height}>
                            <LineChart data={data} margin={{ top: 8, right: 44, bottom: 0, left: 0 }}>
                                <CartesianGrid vertical={false} stroke="var(--grid)" />
                                <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={16} />
                                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...axisProps} tickFormatter={(v) => `${v} %`} width={52} />
                                <Tooltip content={<WeekTooltip mode={mode} />} cursor={{ stroke: 'var(--text-secondary)', strokeDasharray: '3 3' }} />
                                {SERIES.map((s) => (
                                    <Line key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2}
                                        dot={false} activeDot={{ r: 5, stroke: 'var(--surface-1)', strokeWidth: 2 }} isAnimationActive={false}>
                                        <LabelList dataKey={s.key} content={endLabel(s.key)} />
                                    </Line>
                                ))}
                            </LineChart>
                        </ResponsiveContainer>
                    </figure>
                    <figure aria-label={activity.title}>
                        <figcaption className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">{activity.title}</figcaption>
                        <ResponsiveContainer width="100%" height={height}>
                            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
                                <CartesianGrid vertical={false} stroke="var(--grid)" />
                                <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={16} />
                                <YAxis allowDecimals={false} {...axisProps} width={52} tickFormatter={(v) => `${v}${activity.unit}`} />
                                <Tooltip content={<WeekTooltip mode={mode} />} cursor={{ fill: 'var(--grid)' }} />
                                <Bar dataKey={activity.key} fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                            </BarChart>
                        </ResponsiveContainer>
                    </figure>
                </div>
            )}
        </div>
    );
};

export const TREND_WEEK_OPTIONS = [4, 12, 26] as const;
