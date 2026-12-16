import React, { useMemo } from 'react';
import { Link2 } from 'lucide-react';
import type { Part } from '@/services/structureService';
import { countMentionSources, mentionSourceLabel, mentionSources, type GranuleType } from '@/lib/notionMentions';

interface Props {
  structure: Part[];
  notionId: string;
  /** Ouvre la notion, ou le granule dont l'introduction mentionne la notion. */
  onOpen: (type: GranuleType, id: string) => void;
}

/** Rétroliens : textes du projet qui mentionnent la notion ouverte (rien s'il n'y en a pas). */
export default function NotionBacklinks({ structure, notionId, onOpen }: Props) {
  const backlinks = useMemo(() => mentionSources(structure, new Set([notionId])), [structure, notionId]);
  if (backlinks.length === 0) return null;

  return (
    <nav aria-labelledby="backlinks-title" className="mt-8 mb-10 border-t border-gray-200 dark:border-gray-700 pt-4">
      <h2 id="backlinks-title" className="flex items-center gap-2 mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
        Mentionnée par {countMentionSources(backlinks)}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {backlinks.map((source) => (
          <li key={source.id}>
            <button
              type="button"
              onClick={() => onOpen(source.type, source.id)}
              title={`Ouvrir « ${source.name} »`}
              className="px-3 py-1 rounded-full text-sm font-medium text-[#99334C] bg-[#99334C]/5 border border-[#99334C]/20 hover:bg-[#99334C]/10 dark:text-[#f0a3b6] dark:bg-[#99334C]/20 dark:border-[#99334C]/40 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#99334C]"
            >
              {mentionSourceLabel(source)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
