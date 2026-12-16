"use client";

import React from 'react';
import { Target } from 'lucide-react';

/**
 * Repère des objectifs d'apprentissage d'une partie ou d'un chapitre dans le sommaire
 * des lecteurs (parcours étudiant, P6) : nombre d'objectifs, libellés au survol.
 */
const ObjectivesBadge: React.FC<{ objectives?: { id: string; label: string }[] }> = ({ objectives }) => {
    if (!objectives?.length) return null;
    const labels = objectives.map(o => `• ${o.label}`).join('\n');
    return (
        <span
            title={`Objectifs :\n${labels}`}
            aria-label={`${objectives.length} objectif${objectives.length > 1 ? 's' : ''} : ${objectives.map(o => o.label).join(' ; ')}`}
            className="inline-flex items-center gap-0.5 ml-2 shrink-0 text-[10px] font-semibold text-[#99334C]/80"
        >
            <Target className="w-3 h-3" aria-hidden="true" />{objectives.length}
        </span>
    );
};

export default ObjectivesBadge;
