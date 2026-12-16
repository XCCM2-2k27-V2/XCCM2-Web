"use client";

/**
 * Panneau IA de l'éditeur auteur : chat (actions à valider ou agent) et audit pédagogique.
 * La logique du chat est dans ai/useAIPanelChat, l'affichage dans les composants de ai/.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ListChecks, Loader2, Square, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { authService } from '@/services/authService';
import type { AgentContext, PanelMode } from '@/hooks/useCourseAgent';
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
  const [agentAudience, setAgentAudience] = useState('');
  const [agentLevel, setAgentLevel] = useState('');
  const [agentDuration, setAgentDuration] = useState('');
  const [agentObjectives, setAgentObjectives] = useState('');

  const agentContext: AgentContext = {
    projectName: resolvedProjectName || currentContext?.projectName,
    partTitle: currentContext?.partTitle,
    chapterTitle: currentContext?.chapterTitle,
    paraName: currentContext?.paraName,
    notionName: currentContext?.notionName,
    notionContent: editorContent,
    audience: agentAudience,
    level: agentLevel,
    duration: agentDuration,
    objectives: agentObjectives,
  };

  const chat = useAIPanelChat({
    currentContext,
    editorContent,
    resolvedProjectName,
    isAuthorMode,
    panelMode,
    project,
    agentFraming: {
      audience: agentAudience,
      level: agentLevel,
      duration: agentDuration,
      objectives: agentObjectives,
    },
    onStructureChanged,
    onContentChanged,
    onAgentRunningChange,
  });

  const activeExecution = chat.activeExecution;
  const hasActivePlan =
    panelMode === 'agent' &&
    !!activeExecution &&
    ['planning', 'running', 'failed'].includes(activeExecution.status);
  const busy = chat.isStreaming || chat.isAgentRunning || chat.isWorkflowBusy;

  const { loadStoredExecution } = chat;
  useEffect(() => {
    if (panelMode === 'agent' && resolvedProjectName) {
      void loadStoredExecution?.();
    }
  }, [panelMode, resolvedProjectName, loadStoredExecution]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.messages, chat.isStreaming]);

  const handleSubmit = async () => {
    if (!input.trim() || busy || hasActivePlan) return;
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

      {isAuthorMode && activeTab === 'chat' && panelMode === 'agent' && (
        <div className="mx-4 mt-2 grid grid-cols-2 gap-2">
          <input
            value={agentAudience}
            onChange={(e) => setAgentAudience(e.target.value)}
            placeholder="Public cible"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 outline-none"
          />
          <input
            value={agentLevel}
            onChange={(e) => setAgentLevel(e.target.value)}
            placeholder="Niveau"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 outline-none"
          />
          <input
            value={agentDuration}
            onChange={(e) => setAgentDuration(e.target.value)}
            placeholder="Durée"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 outline-none"
          />
          <input
            value={agentObjectives}
            onChange={(e) => setAgentObjectives(e.target.value)}
            placeholder="Objectifs"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 outline-none"
          />
        </div>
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
                {panelMode === 'agent' && activeExecution && (
                  <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 space-y-3" aria-label="Plan d’exécution">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          {chat.isRestoredExecution ? 'Exécution à reprendre' : 'Plan du cours'}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {activeExecution.status === 'planning' ? 'En attente de validation' :
                            activeExecution.status === 'running' ? 'En cours' :
                              activeExecution.status === 'failed' ? 'Une étape a échoué' :
                                activeExecution.status === 'completed' ? 'Terminé' : 'Annulé'}
                        </p>
                      </div>
                      {chat.isWorkflowBusy && activeExecution.status === 'running' && (
                        <span className="flex items-center gap-1.5 text-xs text-[#99334C]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {chat.progress?.current && chat.progress.total
                            ? `Étape ${chat.progress.current} sur ${chat.progress.total}`
                            : chat.progress?.message || 'Préparation…'}
                        </span>
                      )}
                    </div>

                    <ol className="space-y-2">
                      {activeExecution.steps.map((step, index) => (
                        <li key={step.id} className="rounded-lg border border-gray-100 dark:border-gray-700 p-2.5">
                          <div className="flex items-start gap-2">
                            <span className={`mt-0.5 shrink-0 ${step.status === 'done' ? 'text-green-600' : step.status === 'failed' ? 'text-red-600' : 'text-gray-400'}`}>
                              {step.status === 'done' ? <CheckCircle2 size={16} /> : step.status === 'failed' ? <AlertCircle size={16} /> : <ListChecks size={16} />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-gray-800 dark:text-gray-200">
                                {index + 1}. {step.title}
                                <span className="ml-1.5 font-normal text-gray-500">
                                  {step.type === 'structure' ? 'Cours' : 'Exercices'} · {step.status === 'done' ? 'Terminée' : step.status === 'failed' ? 'Échec' : 'À faire'}
                                </span>
                              </p>
                              {step.error && <p className="mt-1 text-xs text-red-700 dark:text-red-300">{step.error}</p>}
                              {step.status === 'failed' && activeExecution.status === 'failed' && !chat.isWorkflowBusy && (
                                <button
                                  type="button"
                                  onClick={() => void chat.retryFailedStep?.(agentContext)}
                                  className="mt-2 text-xs font-semibold text-[#99334C] hover:underline"
                                >
                                  Réessayer cette étape
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>

                    {chat.workflowError && (
                      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                        {chat.workflowError}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {activeExecution.status === 'planning' && !chat.isRestoredExecution && !chat.isStreaming && !chat.isAgentRunning && (
                        <button
                          type="button"
                          onClick={() => void chat.approveAndRunPlan?.(agentContext)}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#99334C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#802a3f] disabled:opacity-50"
                        >
                          <CheckCircle2 size={14} /> Valider et lancer
                        </button>
                      )}
                      {chat.isRestoredExecution && ['planning', 'running', 'failed'].includes(activeExecution.status) && !busy && (
                        <button
                          type="button"
                          onClick={() => void chat.approveAndRunPlan?.(agentContext)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#99334C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#802a3f]"
                        >
                          <CheckCircle2 size={14} /> Reprendre
                        </button>
                      )}
                      {!chat.isRestoredExecution && activeExecution.status === 'running' && !busy && (
                        <button
                          type="button"
                          onClick={() => void chat.approveAndRunPlan?.(agentContext)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#99334C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#802a3f]"
                        >
                          <CheckCircle2 size={14} /> Reprendre
                        </button>
                      )}
                      {activeExecution.status === 'running' && chat.isWorkflowBusy && (
                        <button
                          type="button"
                          onClick={() => void chat.cancelPlan?.()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Square size={13} /> Arrêter
                        </button>
                      )}
                      {activeExecution.status === 'planning' && chat.isAgentRunning && (
                        <button
                          type="button"
                          onClick={chat.handleStop}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Square size={13} /> Arrêter
                        </button>
                      )}
                      {['planning', 'running', 'failed'].includes(activeExecution.status) && !busy && (
                        <button
                          type="button"
                          onClick={() => void chat.cancelPlan?.()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                        >
                          <X size={14} /> {chat.isRestoredExecution ? 'Abandonner' : 'Annuler'}
                        </button>
                      )}
                    </div>
                  </section>
                )}
                {panelMode === 'agent' && chat.workflowError && !activeExecution && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                    {chat.workflowError}
                  </div>
                )}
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
                inputDisabled={hasActivePlan}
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
