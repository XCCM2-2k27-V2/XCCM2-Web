"use client";

import { API_ROUTES, apiUrl } from '@/lib/routes';
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { parseSourcesHeader, type ChatSource } from '@/services/socraticService';
import { authService } from '@/services/authService';
import { executeAIAction, type AIAction } from '@/services/courseAgentExecutor';
import { useCourseAgent, type PanelMode } from '@/hooks/useCourseAgent';
import { formatCourseCreatedSummary } from '@/lib/agentUxHelpers';
import type { AIPanelContext, ChatMessage } from './types';

const AUTHOR_WELCOME =
  "Bonjour ! Je suis votre assistant IA XCCM. **Mode Chat** : je propose des actions à valider. **Mode Agent** : je construis le cours automatiquement. Essayez : *« Construis un cours sur l'informatique quantique »*";
const STUDENT_WELCOME =
  "Bonjour ! Je suis votre coach pédagogique XCCM. Je vous accompagne dans votre apprentissage via une approche socratique. Que souhaitez-vous approfondir aujourd'hui ?";

interface UseAIPanelChatOptions {
  currentContext: AIPanelContext | null;
  editorContent: string;
  resolvedProjectName: string;
  isAuthorMode: boolean;
  panelMode: PanelMode;
  project?: any;
  agentFraming?: {
    audience?: string;
    level?: string;
    duration?: string;
    objectives?: string;
  };
  onStructureChanged?: () => void;
  onContentChanged?: (content: string) => void;
  onAgentRunningChange?: (running: boolean) => void;
}

/**
 * État et logique du chat du panneau IA : envoi (éditeur ou agent), lecture des sources
 * et refus, exécution des actions proposées, arrêt, copie.
 */
export function useAIPanelChat({
  currentContext,
  editorContent,
  resolvedProjectName,
  isAuthorMode,
  panelMode,
  project,
  agentFraming,
  onStructureChanged,
  onContentChanged,
  onAgentRunningChange,
}: UseAIPanelChatOptions) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([{
    id: 'welcome',
    role: 'assistant',
    content: AUTHOR_WELCOME,
  }]);

  const {
    isRunning: isAgentRunning,
    isWorkflowBusy = false,
    progress = null,
    activeExecution = null,
    workflowError = null,
    isRestoredExecution = false,
    stop: stopAgent,
    runFullAgent,
    startAbortController,
    loadStoredExecution,
    approveAndRunPlan,
    retryFailedStep,
    cancelPlan,
  } = useCourseAgent({
    project,
    projectName: resolvedProjectName,
    onStructureChanged,
    onContentChanged,
    onAgentRunningChange,
  });

  // Met à jour le message d'accueil si le mode auteur devient actif (ex. chargement projet)
  useEffect(() => {
    setMessages(prev => prev.map(m =>
      m.id === 'welcome' ? { ...m, content: isAuthorMode ? AUTHOR_WELCOME : STUDENT_WELCOME } : m
    ));
  }, [isAuthorMode]);

  const abortControllerRef = useRef<AbortController | null>(null);
  const streamingMessageIdRef = useRef<string | null>(null);
  const agentLiveMessageIdRef = useRef<string | null>(null);

  // ═══════ STOP GENERATION ═══════
  const handleStop = useCallback(() => {
    if (activeExecution && ['planning', 'running', 'failed'].includes(activeExecution.status)) {
      void cancelPlan?.();
      setIsStreaming(false);
      toast.success('Arrêt demandé');
      return;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    stopAgent();
    setIsStreaming(false);
    toast.success('Génération arrêtée');
  }, [activeExecution, cancelPlan, stopAgent]);

  // ═══════ COPY MESSAGE ═══════
  const handleCopy = useCallback(async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(messageId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error('Impossible de copier');
    }
  }, []);

  // ═══════ CHAT / AGENT ═══════
  const sendChatMessage = useCallback(async (userText: string) => {
    if (!userText.trim() || isStreaming || isAgentRunning || isWorkflowBusy) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: userText.trim(),
    };

    const assistantMessage: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: '',
    };

    streamingMessageIdRef.current = assistantMessage.id;
    agentLiveMessageIdRef.current = assistantMessage.id;
    setMessages(prev => [...prev, userMessage, assistantMessage]);
    setIsStreaming(true);

    const isEditorMode = true; // UnifiedAIPanel = éditeur auteur uniquement (jamais tuteur étudiant)
    const useAgent = panelMode === 'agent' && !!resolvedProjectName;

    const chatHistory = messages.filter(m => m.id !== 'welcome').map(m => ({
      role: m.role,
      content: m.content,
    }));

    const context = {
      notionContent: editorContent,
      partTitle: currentContext?.partTitle,
      chapterTitle: currentContext?.chapterTitle,
      paraName: currentContext?.paraName,
      notionName: currentContext?.notionName,
      projectName: resolvedProjectName || currentContext?.projectName,
      ...(panelMode === 'agent' && agentFraming ? agentFraming : {}),
    };

    try {
      abortControllerRef.current = startAbortController();

      if (useAgent) {
        const updateLiveMessage = (content: string) => {
          setMessages(prev => prev.map(m =>
            m.id === assistantMessage.id ? { ...m, content } : m
          ));
        };

        const result = await runFullAgent(userText.trim(), chatHistory, context, {
          onLiveMessage: updateLiveMessage,
        });

        if (result.aborted) return;

        const noActionsHint = !result.workflowExecution && result.actions.length === 0
          ? '⚠️ Aucune structure générée. Précisez le sujet : *« Construis un cours sur … »*'
          : '';

        setMessages(prev => prev.map(m => {
          if (m.id !== assistantMessage.id) return m;

          let finalContent: string;
          if (result.workflowExecution) {
            finalContent = 'Plan prêt. Consultez les étapes ci-dessous, puis validez pour lancer la génération.';
          } else if (result.execution?.succeeded && result.actions.length > 0) {
            finalContent = formatCourseCreatedSummary(result.actions, result.execution.stats);
          } else if (noActionsHint) {
            finalContent = noActionsHint;
          } else {
            finalContent = m.content || result.text || result.plan || '❌ Échec de la création du cours.';
          }

          return {
            ...m,
            content: finalContent,
            plan: result.plan,
            actions: result.actions.map((a, i) => ({
              ...a,
              status: result.execution && i < result.execution.succeeded ? 'done' as const : result.execution?.failed ? 'error' as const : 'done' as const,
            })),
            isActionExecuted: !!result.execution?.succeeded,
          };
        }));

        if (result.execution?.succeeded) {
          toast.success('Le cours a été créé avec succès');
        } else if (result.execution?.failed) {
          toast.error(result.execution.summaries?.find(s => s.includes('Erreur') || s.includes('Impossible')) || 'Échec de construction du cours');
        }
        return;
      }

      const endpoint = isEditorMode
        ? apiUrl(API_ROUTES.ai.editor)
        : apiUrl(API_ROUTES.ai.socratic);

      const body: Record<string, unknown> = {
        messages: [...chatHistory, { role: 'user', content: userText.trim() }],
        context,
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authService.getAuthToken() || ''}`,
        },
        body: JSON.stringify(body),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Erreur serveur' }));
        // Les réponses d'erreur de l'API portent leur texte lisible dans `message`
        // (limite de débit 429, assistant indisponible 503…) ; `error` est l'ancien format.
        throw new Error(errorData.message || errorData.error || `Erreur ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('application/json')) {
        const data = await response.json();
        const aiContent = data.text || data.message || '';
        const actions: AIAction[] = data.actions || [];
        const sources: ChatSource[] = Array.isArray(data.sources) ? data.sources : [];

        setMessages(prev => prev.map(m =>
          m.id === assistantMessage.id
            ? {
                ...m,
                content: aiContent,
                actions: actions.length > 0 ? actions : undefined,
                sources: sources.length > 0 ? sources : undefined,
                notInCourse: data.notInCourse === true,
                refused: data.refused === true,
              }
            : m
        ));
      } else if (response.body) {
        // Mode socratique (flux texte) : sources et refus arrivent dans les en-têtes
        const sources = parseSourcesHeader(response.headers);
        const refused = response.headers.get('X-Refused') === '1';
        setMessages(prev => prev.map(m =>
          m.id === assistantMessage.id
            ? { ...m, sources: sources.length > 0 ? sources : undefined, refused }
            : m
        ));
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          fullText += decoder.decode(value, { stream: true });
          setMessages(prev => prev.map(m =>
            m.id === assistantMessage.id ? { ...m, content: fullText } : m
          ));
        }
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const msg = error instanceof Error ? error.message : 'Erreur inconnue';
      console.error('Chat error:', error);
      setMessages(prev => prev.map(m =>
        m.id === assistantMessage.id
          ? { ...m, content: `❌ Erreur : ${msg}. Vérifiez que le serveur est bien démarré.` }
          : m
      ));
    } finally {
      setIsStreaming(false);
      streamingMessageIdRef.current = null;
      agentLiveMessageIdRef.current = null;
      abortControllerRef.current = null;
    }
  }, [messages, isStreaming, isAgentRunning, isWorkflowBusy, isAuthorMode, resolvedProjectName, currentContext, editorContent, panelMode, agentFraming, runFullAgent, startAbortController]);

  // ═══════ EXECUTE AI ACTIONS (mode Chat — manuel) ═══════
  const executeAction = useCallback(async (messageId: string, actionIndex: number) => {
    setMessages(prev => prev.map(m => {
      if (m.id !== messageId || !m.actions) return m;
      const newActions = [...m.actions];
      newActions[actionIndex] = { ...newActions[actionIndex], status: 'executing' };
      return { ...m, actions: newActions };
    }));

    try {
      const msg = messages.find(m => m.id === messageId);
      if (!msg?.actions) return;
      const action = msg.actions[actionIndex];
      const projectName = resolvedProjectName || currentContext?.projectName;
      if (!projectName) throw new Error('Aucun projet actif');

      await executeAIAction(action, projectName, project, { onContentChanged });
      onStructureChanged?.();

      setMessages(prev => prev.map(m => {
        if (m.id !== messageId || !m.actions) return m;
        const newActions = [...m.actions];
        newActions[actionIndex] = { ...newActions[actionIndex], status: 'done' };
        return { ...m, actions: newActions, isActionExecuted: true };
      }));
      toast.success('Action exécutée');
    } catch (error: unknown) {
      const errMsg = error instanceof Error ? error.message : 'Erreur';
      setMessages(prev => prev.map(m => {
        if (m.id !== messageId || !m.actions) return m;
        const newActions = [...m.actions];
        newActions[actionIndex] = { ...newActions[actionIndex], status: 'error', error: errMsg };
        return { ...m, actions: newActions };
      }));
      toast.error(errMsg);
    }
  }, [messages, resolvedProjectName, currentContext, onStructureChanged, onContentChanged, project]);

  return {
    messages,
    isStreaming,
    isAgentRunning,
    isWorkflowBusy,
    progress,
    activeExecution,
    workflowError,
    isRestoredExecution,
    copiedId,
    pendingMessageId: (isStreaming || isAgentRunning) ? streamingMessageIdRef.current : null,
    agentLiveMessageId: isAgentRunning ? agentLiveMessageIdRef.current : null,
    sendChatMessage,
    executeAction,
    handleStop,
    handleCopy,
    loadStoredExecution,
    approveAndRunPlan,
    retryFailedStep,
    cancelPlan,
    addAssistantMessage: (content: string) =>
      setMessages(prev => [...prev, { id: `audit-${Date.now()}`, role: 'assistant', content }]),
  };
}
