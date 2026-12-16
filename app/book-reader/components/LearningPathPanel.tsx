"use client";

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Target, RotateCcw, History, Hourglass, X, ChevronDown, ChevronUp } from 'lucide-react';
import type { Part } from '@/services/documentService';
import type { LearningPathProgress } from '@/services/exerciseService';

interface LearningPathPanelProps {
    structure: Part[];
    /** Notion affichée (ou dont on fait les exercices) */
    currentNotionId: string | null;
    progress: LearningPathProgress | null;
    pendingReviewCount: number;
    /** Nom de la notion où la lecture a repris, le temps d'afficher le bandeau */
    resumedNotionName: string | null;
    onDismissResume: () => void;
    onRestart: () => void;
    onGoToNotion: (notionId: string) => void;
}

/**
 * Repères du parcours étudiant (P6), au-dessus du contenu du lecteur : reprise de lecture,
 * objectifs de la partie et du chapitre en cours, notions à réviser, copies en attente.
 */
const LearningPathPanel: React.FC<LearningPathPanelProps> = ({
    structure, currentNotionId, progress, pendingReviewCount,
    resumedNotionName, onDismissResume, onRestart, onGoToNotion,
}) => {
    const t = useTranslations('learningPath.panel');
    const [objectivesOpen, setObjectivesOpen] = useState(false);

    // notion → nom, partie et chapitre
    const notionIndex = useMemo(() => {
        const map = new Map<string, { name: string; partIndex: number; chapterIndex: number }>();
        structure.forEach((part, partIndex) => part.chapters?.forEach((chapter, chapterIndex) =>
            chapter.paragraphs?.forEach(para => para.notions?.forEach(notion =>
                map.set(notion.notion_id, { name: notion.notion_name, partIndex, chapterIndex })))));
        return map;
    }, [structure]);

    const current = currentNotionId ? notionIndex.get(currentNotionId) : undefined;
    const currentPart = current ? structure[current.partIndex] : undefined;
    const currentChapter = current ? currentPart?.chapters?.[current.chapterIndex] : undefined;
    const objectives = [
        ...(currentPart?.objectives ?? []).map(o => ({ ...o, scope: currentPart!.part_title })),
        ...(currentChapter?.objectives ?? []).map(o => ({ ...o, scope: currentChapter!.chapter_title })),
    ];

    const toReview = (progress?.notionsToReview ?? [])
        .map(n => ({ id: n.notion_id, name: notionIndex.get(n.notion_id)?.name }))
        .filter((n): n is { id: string; name: string } => !!n.name);

    if (!resumedNotionName && objectives.length === 0 && toReview.length === 0 && pendingReviewCount === 0) return null;

    return (
        <div className="space-y-2 mb-6">
            {resumedNotionName && (
                <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#99334C]/5 border border-[#99334C]/20 text-sm">
                    <History className="w-4 h-4 text-[#99334C] shrink-0" aria-hidden="true" />
                    <p className="flex-1 text-gray-700 dark:text-gray-300">
                        {t.rich('resumed', { notion: resumedNotionName, strong: (c) => <strong>{c}</strong> })}
                    </p>
                    <button onClick={() => { onRestart(); onDismissResume(); }}
                        className="text-xs font-semibold text-[#99334C] hover:underline whitespace-nowrap">
                        {t('restart')}
                    </button>
                    <button onClick={onDismissResume} aria-label={t('close')} className="p-1 text-gray-400 hover:text-gray-600">
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                </div>
            )}

            {toReview.length > 0 && (
                <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm">
                    <p className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                        <RotateCcw className="w-4 h-4" aria-hidden="true" /> {t('toReviewTitle')}
                    </p>
                    <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5 mb-2">
                        {t('toReviewText')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {toReview.map(n => (
                            <button key={n.id} onClick={() => onGoToNotion(n.id)}
                                className="px-3 py-1 rounded-lg bg-white dark:bg-gray-900 border border-amber-300 dark:border-amber-700 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-100">
                                {t('reviewNotion', { notion: n.name })}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {pendingReviewCount > 0 && (
                <p className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-700 dark:text-indigo-300">
                    <Hourglass className="w-3.5 h-3.5" aria-hidden="true" />
                    {t('pending', { count: pendingReviewCount })}
                </p>
            )}

            {objectives.length > 0 && (
                <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                    <button onClick={() => setObjectivesOpen(o => !o)} aria-expanded={objectivesOpen}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300">
                        <Target className="w-4 h-4 text-[#99334C]" aria-hidden="true" />
                        <span className="flex-1 text-left">{t('objectivesTitle', { count: objectives.length })}</span>
                        {objectivesOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                    </button>
                    {objectivesOpen && (
                        <ul className="px-4 pb-3 space-y-1">
                            {objectives.map(o => (
                                <li key={`${o.scope}-${o.id}`} className="flex gap-2 text-sm text-gray-600 dark:text-gray-400">
                                    <span className="text-[#99334C]">•</span>
                                    <span>{o.label} <span className="text-xs text-gray-400">({o.scope})</span></span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
};

export default LearningPathPanel;
