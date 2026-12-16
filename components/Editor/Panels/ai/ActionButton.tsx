"use client";

import React from 'react';
import { CheckCircle, Loader2, Wand2, X } from 'lucide-react';
import type { AIAction } from '@/services/courseAgentExecutor';

const LABELS: Record<string, string> = {
  create_structure: '🏗️ Créer la structure',
  write_content: '✍️ Écrire le contenu',
  create_exercise: '📝 Créer l\'exercice',
  suggest_improvements: '💡 Appliquer les suggestions',
};

/** Bouton d'une action proposée par l'IA (mode Chat), avec son état d'exécution. */
export function ActionButton({ action, onExecute }: { action: AIAction; onExecute: () => void }) {
  if (action.status === 'done') {
    return (
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg text-xs font-medium">
        <CheckCircle className="w-3.5 h-3.5" /> Exécuté
      </div>
    );
  }
  if (action.status === 'error') {
    return (
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-700 rounded-lg text-xs font-medium">
        <X className="w-3.5 h-3.5" /> {action.error || 'Erreur'}
      </div>
    );
  }
  if (action.status === 'executing') {
    return (
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg text-xs font-medium animate-pulse">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Exécution...
      </div>
    );
  }

  return (
    <button
      onClick={onExecute}
      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#99334C]/10 text-[#99334C] hover:bg-[#99334C] hover:text-white rounded-lg text-xs font-bold transition-all active:scale-95"
    >
      <Wand2 className="w-3.5 h-3.5" />
      {LABELS[action.type] || 'Exécuter'}
    </button>
  );
}
