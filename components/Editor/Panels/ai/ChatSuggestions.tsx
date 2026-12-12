"use client";

import React from 'react';
import type { PanelMode } from '@/hooks/useCourseAgent';

const CHIP = 'text-[10px] px-2 py-1 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-full hover:border-[#99334C] transition-colors';

interface ChatSuggestionsProps {
  isAuthorMode: boolean;
  panelMode: PanelMode;
  onSend: (text: string) => void;
  onAudit: () => void;
}

/** Suggestions rapides liées au granule en cours. */
export function ChatSuggestions({ isAuthorMode, panelMode, onSend, onAudit }: ChatSuggestionsProps) {
  return (
    <div className="flex flex-wrap gap-2 mt-4">
      {isAuthorMode ? (
        <>
          {panelMode === 'agent' && (
            <button
              onClick={() => onSend("Construis un cours sur le sujet du projet avec parties, chapitres, intros et contenu pédagogique dans chaque notion")}
              className="text-[10px] px-2 py-1 bg-[#99334C]/10 border border-[#99334C]/30 text-[#99334C] rounded-full hover:bg-[#99334C] hover:text-white transition-colors font-bold"
            >
              🤖 Construire le cours
            </button>
          )}
          {panelMode === 'chat' && (
            <button onClick={() => onSend("Crée une structure de cours complète sur le sujet de la notion actuelle")} className={CHIP}>
              🏗️ Créer structure
            </button>
          )}
          <button onClick={() => onSend("Génère un QCM de 4 questions sur cette notion")} className={CHIP}>
            ❓ Créer QCM
          </button>
          <button onClick={() => onSend("Écris le contenu pédagogique pour cette notion")} className={CHIP}>
            ✍️ Écrire contenu
          </button>
          <button onClick={() => onSend("Peux-tu optimiser la clarté de ce paragraphe ?")} className={CHIP}>
            ✨ Optimiser
          </button>
        </>
      ) : (
        <>
          <button onClick={() => onSend("Peux-tu simplifier ce texte ?")} className={CHIP}>
            ✨ Simplifier
          </button>
          <button onClick={() => onSend("Explique-moi ce concept étape par étape")} className={CHIP}>
            📝 Expliquer
          </button>
        </>
      )}
      <button onClick={onAudit} className={CHIP}>
        🔍 Auditer
      </button>
    </div>
  );
}
