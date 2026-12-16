"use client";

import React from 'react';
import { Brain, MessageSquare, Zap } from 'lucide-react';
import type { PanelMode } from '@/hooks/useCourseAgent';
import type { AIPanelTab } from './types';

const tabClass = (active: boolean) =>
  `flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${active
    ? 'bg-white dark:bg-gray-700 text-[#99334C] shadow-sm'
    : 'text-gray-500 hover:text-gray-700'}`;

export function PanelTabs({
  activeTab, onTabChange, isAuthorMode,
}: { activeTab: AIPanelTab; onTabChange: (tab: AIPanelTab) => void; isAuthorMode: boolean }) {
  return (
    <div className="flex p-1 bg-gray-200/50 dark:bg-gray-800/50 rounded-xl mx-4 mt-2">
      <button onClick={() => onTabChange('chat')} className={tabClass(activeTab === 'chat')}>
        <MessageSquare size={16} />
        Chat {isAuthorMode && '+ IA'}
      </button>
      <button onClick={() => onTabChange('audit')} className={tabClass(activeTab === 'audit')}>
        <Brain size={16} />
        Audit
      </button>
    </div>
  );
}

/** Choix Chat (actions à valider) / Agent (exécution automatique), auteurs uniquement. */
export function ModeToggle({ mode, onChange }: { mode: PanelMode; onChange: (mode: PanelMode) => void }) {
  return (
    <div className="flex gap-1 mx-4 mt-2 p-0.5 bg-gray-100 dark:bg-gray-800/80 rounded-lg">
      <button
        type="button"
        onClick={() => onChange('chat')}
        className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all ${mode === 'chat'
          ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
          : 'text-gray-500 hover:text-gray-700'}`}
      >
        <MessageSquare size={14} />
        Chat
      </button>
      <button
        type="button"
        onClick={() => onChange('agent')}
        className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-all ${mode === 'agent'
          ? 'bg-[#99334C] text-white shadow-sm'
          : 'text-gray-500 hover:text-gray-700'}`}
      >
        <Zap size={14} />
        Agent
      </button>
    </div>
  );
}
