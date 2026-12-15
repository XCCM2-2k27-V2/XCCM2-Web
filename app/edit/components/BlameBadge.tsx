import React from 'react';
import { History } from 'lucide-react';
import type { BlameMap } from '@/services/granuleRevisionService';

interface BlameBadgeProps {
  entry: BlameMap[string] | undefined;
  onOpenHistory: () => void;
}

/** Dernier auteur d'une notion et date de sa modification, avec accès à l'historique. */
export default function BlameBadge({ entry, onOpenHistory }: BlameBadgeProps) {
  if (!entry) return null;
  const { author, modified_at } = entry;

  return (
    <div className="flex items-center justify-between px-1 pb-2 pt-1">
      <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
        {author.profile_picture ? (
          <img src={author.profile_picture} alt="" className="w-4 h-4 rounded-full object-cover" />
        ) : (
          <div className="w-4 h-4 rounded-full bg-[#99334C] flex items-center justify-center text-white text-[8px] font-bold">
            {author.firstname[0]}
            {author.lastname[0]}
          </div>
        )}
        <span>
          Modifié par{' '}
          <span className="text-gray-300 font-medium">
            {author.firstname} {author.lastname}
          </span>
          {' · '}
          {new Date(modified_at).toLocaleString('fr-FR', {
            day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
          })}
        </span>
      </div>
      <button
        onClick={onOpenHistory}
        className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-[#99334C] transition-colors"
      >
        <History className="w-3 h-3" />
        Historique
      </button>
    </div>
  );
}
