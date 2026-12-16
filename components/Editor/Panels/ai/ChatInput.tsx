"use client";

import React from 'react';
import { Send, Square } from 'lucide-react';
import type { PanelMode } from '@/hooks/useCourseAgent';

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  busy: boolean;
  inputDisabled?: boolean;
  isAuthorMode: boolean;
  panelMode: PanelMode;
}

/** Zone de saisie du chat, avec bouton d'arrêt pendant la génération. */
export function ChatInput({ value, onChange, onSubmit, onStop, busy, inputDisabled = false, isAuthorMode, panelMode }: ChatInputProps) {
  const placeholder = isAuthorMode
    ? (panelMode === 'agent'
      ? "Décrivez le cours à construire (l'agent exécutera automatiquement)…"
      : "Demandez à l'IA de créer, écrire, générer…")
    : "Posez une question à l'IA…";

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
      className="mt-4 relative"
    >
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-4 pr-20 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-[#99334C] outline-none text-sm transition-all shadow-sm"
        disabled={busy || inputDisabled}
      />
      <div className="absolute right-2 top-2 flex items-center gap-1">
        {busy ? (
          <button
            type="button"
            onClick={onStop}
            className="p-1.5 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
            title="Arrêter la génération"
          >
            <Square size={14} />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!value.trim()}
            className="p-1.5 bg-[#99334C] text-white rounded-lg hover:bg-[#802a3f] transition-colors disabled:opacity-50"
            title="Envoyer"
          >
            <Send size={16} />
          </button>
        )}
      </div>
    </form>
  );
}
