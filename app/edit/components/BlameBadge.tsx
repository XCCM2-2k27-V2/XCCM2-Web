import React from 'react';
import { History } from 'lucide-react';
import type { BlameMap } from '@/services/granuleRevisionService';

interface BlameBadgeProps {
  entry: BlameMap[string] | undefined;
  onOpenHistory: () => void;
}

/** Dernier auteur d'une notion et date de sa modification, avec accès à l'historique. */
export default function BlameBadge({ entry, onOpenHistory }: BlameBadgeProps) {
  return (
    <div className="flex items-center justify-between px-1 pb-2 pt-1">
      {!entry ? (
        <span className="text-[11px] text-gray-400">Aucune modification enregistrée pour cette notion</span>
      ) : (
      <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
        {entry.author.profile_picture ? (
          <img src={entry.author.profile_picture} alt="" className="w-4 h-4 rounded-full object-cover" />
        ) : (
          <div className="w-4 h-4 rounded-full bg-[#99334C] flex items-center justify-center text-white text-[8px] font-bold">
            {entry.author.firstname[0]}
            {entry.author.lastname[0]}
          </div>
        )}
        <span>
          Modifié par{' '}
          <span className="text-gray-300 font-medium">
            {entry.author.firstname} {entry.author.lastname}
          </span>
          {' · '}
          {new Date(entry.modified_at).toLocaleString('fr-FR', {
            day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
          })}
        </span>
      </div>
      )}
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
