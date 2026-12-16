import React from 'react';
import { History } from 'lucide-react';
import type { BlameMap } from '@/services/granuleRevisionService';
import AuthorAvatar, { authorName, shortDate } from './AuthorAvatar';

interface BlameBadgeProps {
  entry: BlameMap[string] | undefined;
  onOpenHistory: () => void;
}

/**
 * Auteurs d'une notion : son créateur (auteur initial) et les personnes qui l'ont
 * modifiée ensuite, avec la dernière modification ; accès à l'historique détaillé.
 */
export default function BlameBadge({ entry, onOpenHistory }: BlameBadgeProps) {
  const creator = entry?.created_by ?? null;
  const editors = (entry?.contributors ?? []).filter((c) => c.author.user_id !== creator?.user_id);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2 pt-1 text-[11px] text-gray-400">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {creator && (
          <span className="inline-flex items-center gap-1.5">
            <AuthorAvatar author={creator} ring="ring-2 ring-[#99334C]/40" />
            Écrit par <span className="font-medium text-gray-600 dark:text-gray-300">{authorName(creator)}</span>
          </span>
        )}
        {editors.length > 0 && (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span aria-hidden="true">·</span> Modifié ensuite par
            {editors.map((c, i) => (
              <span
                key={c.author.user_id}
                className="inline-flex items-center gap-1"
                title={`${c.edits} modification${c.edits > 1 ? 's' : ''} · dernière le ${shortDate(c.last_modified_at)}`}
              >
                <AuthorAvatar author={c.author} ring="ring-2 ring-sky-400/50" />
                <span className="font-medium text-sky-700 dark:text-sky-300">{authorName(c.author)}</span>
                {i < editors.length - 1 && <span aria-hidden="true">,</span>}
              </span>
            ))}
          </span>
        )}
        {entry?.author && entry.modified_at ? (
          <span>
            <span aria-hidden="true">· </span>dernière modification par {authorName(entry.author)} le {shortDate(entry.modified_at)}
          </span>
        ) : (
          <span>{creator ? '· aucune modification depuis sa création' : 'Aucune modification enregistrée pour cette notion'}</span>
        )}
      </div>
      <button
        onClick={onOpenHistory}
        className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-[#99334C] transition-colors"
        title="Voir qui a écrit quoi et chaque modification"
      >
        <History className="w-3 h-3" />
        Historique et auteurs
      </button>
    </div>
  );
}
