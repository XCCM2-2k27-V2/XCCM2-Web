"use client";

import React from 'react';
import { Bot, Check, Copy, ListChecks, Loader2, Sparkles } from 'lucide-react';
import type { PanelMode } from '@/hooks/useCourseAgent';
import { ActionButton } from './ActionButton';
import type { ChatMessage } from './types';
import { escapeHtml } from '@/lib/sanitizeHtml';

const TypingDots = () => (
  <span className="inline-flex gap-1 items-center h-4 py-0.5">
    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" />
    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:0.2s]" />
    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:0.4s]" />
  </span>
);

/** Markdown minimal (gras, italique, code) d'une réponse. */
export function renderContent(content: string) {
  if (!content) return null;
  const html = escapeHtml(content)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`(.*?)`/g, '<code class="bg-gray-100 dark:bg-gray-700 px-1 rounded text-xs">$1</code>')
    .replace(/\n/g, '<br/>');
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

interface ChatMessageItemProps {
  msg: ChatMessage;
  panelMode: PanelMode;
  /** Message en attente de la première réponse (points animés). */
  isPending: boolean;
  /** L'agent travaille sur ce message. */
  isAgentLive: boolean;
  copied: boolean;
  onCopy: () => void;
  onExecuteAction: (index: number) => void;
}

/** Une bulle du chat : texte, refus, sources, actions proposées. */
export function ChatMessageItem({
  msg, panelMode, isPending, isAgentLive, copied, onCopy, onExecuteAction,
}: ChatMessageItemProps) {
  const isAssistant = msg.role === 'assistant';
  return (
    <div className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${isAssistant ? 'bg-[#99334C] text-white' : 'bg-gray-200 text-gray-500'}`}>
        {isAssistant ? <Bot size={16} /> : <Sparkles size={16} />}
      </div>
      <div className="max-w-[85%] space-y-2">
        <div className={`p-3 rounded-2xl text-sm leading-relaxed relative group ${msg.role === 'user'
            ? 'bg-[#99334C] text-white rounded-tr-none'
            : 'bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm rounded-tl-none text-gray-800 dark:text-gray-200'
          }`}>
          {msg.content ? renderContent(msg.content) : (isPending ? <TypingDots /> : null)}
          {isAgentLive && (
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-100 dark:border-gray-700 text-xs font-medium text-[#99334C]">
              <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
              <span>Agent en cours…</span>
            </div>
          )}
          {isAssistant && msg.content && msg.id !== 'welcome' && (
            <button
              onClick={onCopy}
              className="absolute top-1.5 right-1.5 p-1 rounded-md bg-gray-100/80 dark:bg-gray-700/80 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 opacity-0 group-hover:opacity-100 transition-all"
              title="Copier"
            >
              {copied ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
            </button>
          )}
        </div>
        {isAssistant && msg.refused && (
          <div className="px-1 text-[11px] text-amber-600 dark:text-amber-400">
            Demande refusée : hors du cours ou du cadre pédagogique.
          </div>
        )}
        {isAssistant && msg.notInCourse && (
          <div className="px-1 text-[11px] text-amber-600 dark:text-amber-400">
            Ce sujet n&apos;est pas encore dans le cours : la réponse ne s&apos;appuie sur aucune notion existante.
          </div>
        )}
        {isAssistant && msg.sources && msg.sources.length > 0 && (
          <div className="px-1 text-[11px] text-gray-500 dark:text-gray-400">
            Sources : {msg.sources.map((s) => `${s.notionName} (${s.paraName})`).join(' · ')}
          </div>
        )}
        {panelMode === 'chat' && msg.actions && msg.actions.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-1">
            {msg.actions.map((action, i) => (
              <ActionButton key={i} action={action} onExecute={() => onExecuteAction(i)} />
            ))}
          </div>
        )}
        {panelMode === 'agent' && msg.actions && msg.actions.length > 0 && msg.isActionExecuted && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg text-xs font-medium">
            <ListChecks className="w-3.5 h-3.5" />
            {msg.actions.length} action(s) exécutée(s) par l&apos;agent
          </div>
        )}
      </div>
    </div>
  );
}
