"use client";

/**
 * Panneau IA de l'éditeur auteur : chat (actions à valider ou agent) et audit pédagogique.
 * La logique du chat est dans ai/useAIPanelChat, l'affichage dans les composants de ai/.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { authService } from '@/services/authService';
import type { PanelMode } from '@/hooks/useCourseAgent';
import type { AIPanelContext, AIPanelTab, SocraticData } from './ai/types';
import { useAIPanelChat } from './ai/useAIPanelChat';
import { PanelTabs, ModeToggle } from './ai/PanelTabs';
import { ChatMessageItem } from './ai/ChatMessageItem';
import { ChatSuggestions } from './ai/ChatSuggestions';
import { ChatInput } from './ai/ChatInput';
import { AuditTab } from './ai/AuditTab';

interface UnifiedAIPanelProps {
  currentContext: AIPanelContext | null;
  editorContent: string;
  socraticData: SocraticData;
  onStructureChanged?: () => void; // Callback pour rafraîchir la structure après action IA
  onContentChanged?: (content: string) => void; // Callback pour mettre à jour le contenu éditeur
  onAgentRunningChange?: (running: boolean) => void;
  project?: any;
  /** Nom du projet (URL) — disponible même sans granule sélectionné */
  authorProjectName?: string;
}

const UnifiedAIPanel: React.FC<UnifiedAIPanelProps> = ({
  currentContext,
  editorContent,
  socraticData,
  onStructureChanged,
  onContentChanged,
  onAgentRunningChange,
  project,
  authorProjectName,
}) => {
  const { isAuthenticated } = useAuth();

  // Projet résolu : URL > projectData > granule sélectionné
  const resolvedProjectName =
    authorProjectName ||
    project?.pr_name ||
    currentContext?.projectName ||
    '';

  // Panneau monté uniquement dans l'éditeur auteur → toujours mode auteur si projet ou session
  const isAuthorMode =
    !!resolvedProjectName ||
    isAuthenticated ||
    !!authService.getAuthToken();

  const [activeTab, setActiveTab] = useState<AIPanelTab>('chat');
  const [panelMode, setPanelMode] = useState<PanelMode>('chat');
  const [input, setInput] = useState('');

  const chat = useAIPanelChat({
    currentContext,
    editorContent,
    resolvedProjectName,
    isAuthorMode,
    panelMode,
    project,
    onStructureChanged,
    onContentChanged,
    onAgentRunningChange,
  });
  const busy = chat.isStreaming || chat.isAgentRunning;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.messages, chat.isStreaming]);

  const handleSubmit = async () => {
    if (!input.trim() || busy) return;
    const currentInput = input;
    setInput('');
    await chat.sendChatMessage(currentInput);
  };

  const handleAudit = async () => {
    if (!editorContent) {
      toast.error("Le contenu est vide !");
      return;
    }
    setActiveTab('audit');
    const context = currentContext ? {
      projectName: currentContext.projectName,
      partTitle: currentContext.partTitle,
      chapterTitle: currentContext.chapterTitle,
      paraName: currentContext.paraName,
      notionName: currentContext.notionName,
    } : undefined;
    await socraticData.analyzeContent(editorContent, context);
    chat.addAssistantMessage(
      "J'ai terminé l'analyse. Consultez l'onglet **Audit** pour voir les scores, la version améliorée et les granules suggérés."
    );
  };

  return (
    <div className="flex flex-col h-full bg-gray-50/50 dark:bg-gray-950/50">
      <PanelTabs activeTab={activeTab} onTabChange={setActiveTab} isAuthorMode={isAuthorMode} />

      {isAuthorMode && activeTab === 'chat' && (
        <ModeToggle mode={panelMode} onChange={setPanelMode} />
      )}

      <div className="flex-1 min-h-0 relative">
        <AnimatePresence mode="wait">
          {activeTab === 'chat' ? (
            <motion.div
              key="chat"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="flex flex-col h-full p-4"
            >
              <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
                {chat.messages.map((msg) => (
                  <ChatMessageItem
                    key={msg.id}
                    msg={msg}
                    panelMode={panelMode}
                    isPending={msg.id === chat.pendingMessageId}
                    isAgentLive={msg.id === chat.agentLiveMessageId}
                    copied={chat.copiedId === msg.id}
                    onCopy={() => chat.handleCopy(msg.id, msg.content)}
                    onExecuteAction={(index) => chat.executeAction(msg.id, index)}
                  />
                ))}
                <div ref={messagesEndRef} />
              </div>

              <ChatSuggestions
                isAuthorMode={isAuthorMode}
                panelMode={panelMode}
                onSend={chat.sendChatMessage}
                onAudit={handleAudit}
              />

              <ChatInput
                value={input}
                onChange={setInput}
                onSubmit={handleSubmit}
                onStop={chat.handleStop}
                busy={busy}
                isAuthorMode={isAuthorMode}
                panelMode={panelMode}
              />
            </motion.div>
          ) : (
            <motion.div
              key="audit"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="flex flex-col h-full p-4 overflow-y-auto custom-scrollbar"
            >
              <AuditTab
                socraticData={socraticData}
                onAudit={handleAudit}
                onApplyContent={onContentChanged}
                onCreateGranule={(request) => {
                  setActiveTab('chat');
                  chat.sendChatMessage(request);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Highlights indicator — shrink-0 pour ne jamais être écrasé par le flex-1 */}
      {socraticData.feedback.length > 0 && (
        <div className="shrink-0 px-4 py-2 bg-[#99334C]/5 border-t border-[#99334C]/10 flex items-center justify-between">
          <span className="text-[10px] font-medium text-[#99334C] flex items-center gap-1">
            <AlertCircle size={12} />
            {socraticData.feedback.length} zones d&apos;amélioration détectées
          </span>
          <button
            onClick={() => {
              setActiveTab('audit');
              // Lancer l'audit si pas encore fait
              if (!socraticData.bloomScore && editorContent) {
                handleAudit();
              }
            }}
            className="text-[10px] font-bold text-[#99334C] underline hover:text-[#802a3f] transition-colors"
          >
            Voir
          </button>
        </div>
      )}
    </div>
  );
};

export default UnifiedAIPanel;
