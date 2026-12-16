"use client";

import React, { useMemo } from 'react';
import { Link2, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Part } from '@/services/documentService';
import { mentionSources } from '@/lib/notionMentions';

interface Props {
    structure: Part[];
    notionId: string;
    lockedIds: ReadonlySet<string>;
    onOpen: (notionId: string) => void;
}

/**
 * « Mentionnée par », côté étudiant : notions du cours qui mentionnent la notion lue (rien
 * s'il n'y en a pas). Calculé sur le cours affiché, car l'API réserve `mentioned_by` aux
 * membres du projet. Les introductions sont écartées : les lecteurs ne les affichent pas.
 */
export default function NotionBacklinks({ structure, notionId, lockedIds, onOpen }: Props) {
    const t = useTranslations('reader.mentions');
    const sources = useMemo(
        () => mentionSources(structure, new Set([notionId])).filter(({ type }) => type === 'notion'),
        [structure, notionId],
    );
    if (sources.length === 0) return null;

    return (
        <nav aria-labelledby="reader-backlinks-title" className="mt-10 border-t border-gray-200 dark:border-gray-700 pt-4 print:hidden">
            <h2 id="reader-backlinks-title" className="flex items-center gap-2 mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                {t('mentionedBy', { count: sources.length })}
            </h2>
            <ul className="flex flex-wrap gap-2">
                {sources.map(({ id, name }) => {
                    const locked = lockedIds.has(id);
                    return (
                        <li key={id}>
                            <button
                                type="button"
                                onClick={() => onOpen(id)}
                                aria-disabled={locked || undefined}
                                title={t(locked ? 'locked' : 'goTo', { name })}
                                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium text-[#99334C] bg-[#99334C]/5 border border-[#99334C]/20 dark:text-[#f0a3b6] dark:bg-[#99334C]/20 dark:border-[#99334C]/40 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#99334C] ${locked ? 'opacity-60 cursor-not-allowed' : 'hover:bg-[#99334C]/10'}`}
                            >
                                {locked && <Lock className="w-3 h-3" aria-hidden="true" />}
                                {name}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
