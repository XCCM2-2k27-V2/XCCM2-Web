'use client';

import { useCallback, useRef, useState } from 'react';
import { authService } from '@/services/authService';
import {
  AgentExecutionSnapshot,
  AIAction,
  AgentProgress,
  executeAllActions,
  normalizeStructurePayload,
} from '@/services/courseAgentExecutor';
import { API_ROUTES, apiUrl, withQuery } from '@/lib/routes';
import {
  buildExercisePreviewSteps,
  buildStructurePreviewSteps,
  detectAgentIntent,
  extractStructureParts,
  formatAgentLiveMessage,
} from '@/lib/agentUxHelpers';

export type PanelMode = 'chat' | 'agent';

export interface AgentContext {
  projectName?: string;
  partTitle?: string;
  chapterTitle?: string;
  paraName?: string;
  notionName?: string;
  notionContent?: string;
  audience?: string;
  level?: string;
  duration?: string;
  objectives?: string;
}

export interface UseCourseAgentOptions {
  project?: { pr_id?: string };
  projectName?: string;
  onStructureChanged?: () => void;
  onContentChanged?: (content: string) => void;
  onAgentRunningChange?: (running: boolean) => void;
}

export interface RunFullAgentOptions {
  /** Met à jour le contenu de la bulle assistant en direct */
  onLiveMessage?: (content: string) => void;
}

function executionStorageKey(projectName: string): string {
  return `xccm-agent:${projectName}`;
}

function responseError(status: number, message?: string): Error {
  if (status === 401) return new Error('Votre session a expiré. Reconnectez-vous.');
  if (status === 403) return new Error('Vous n’avez pas accès à cette exécution.');
  if (status === 404) return new Error('Cette exécution est introuvable.');
  if (status === 409) return new Error(message || 'Cette action n’est plus disponible pour cette exécution.');
  if (status === 503) return new Error('Le service IA est indisponible pour le moment. Réessayez plus tard.');
  if (status === 400 && message === 'Choisissez une notion') return new Error(message);
  if (status === 400) return new Error(message || 'La demande est invalide. Vérifiez les informations saisies.');
  return new Error(message || 'La requête de l’agent a échoué. Réessayez.');
}

async function postAgentOperation(payload: Record<string, unknown>) {
  let response: Response;
  try {
    response = await fetch(apiUrl(API_ROUTES.ai.agent), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authService.getAuthToken() || ''}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Connexion impossible au serveur. Vérifiez votre réseau puis réessayez.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw responseError(response.status, data.error);
  return data;
}

export function useCourseAgent(options: UseCourseAgentOptions) {
  const { project, projectName, onStructureChanged, onContentChanged, onAgentRunningChange } = options;

  const [isRunning, setIsRunning] = useState(false);
  const [isWorkflowBusy, setIsWorkflowBusy] = useState(false);
  const [progress, setProgress] = useState<AgentProgress | null>(null);
  const [activeExecution, setActiveExecution] = useState<AgentExecutionSnapshot | null>(null);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [isRestoredExecution, setIsRestoredExecution] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const stepsRef = useRef<string[]>([]);
  const activeExecutionRef = useRef<AgentExecutionSnapshot | null>(null);
  const workflowBusyRef = useRef(false);
  const cancelRequestedRef = useRef(false);

  const updateExecution = useCallback((execution: AgentExecutionSnapshot | null) => {
    activeExecutionRef.current = execution;
    setActiveExecution(execution);
  }, []);

  const removeStoredExecution = useCallback(() => {
    if (!projectName || typeof window === 'undefined') return;
    try {
      localStorage.removeItem(executionStorageKey(projectName));
    } catch {
      // Le suivi serveur reste disponible même si le stockage local est bloqué.
    }
  }, [projectName]);

  const loadStoredExecution = useCallback(async () => {
    if (!projectName || typeof window === 'undefined') return null;
    let executionId: string | null = null;
    try {
      executionId = localStorage.getItem(executionStorageKey(projectName));
    } catch {
      return null;
    }
    if (!executionId) {
      updateExecution(null);
      setIsRestoredExecution(false);
      return null;
    }

    try {
      const response = await fetch(
        apiUrl(withQuery(API_ROUTES.ai.agent, `executionId=${encodeURIComponent(executionId)}`)),
        { headers: { Authorization: `Bearer ${authService.getAuthToken() || ''}` } },
      );
      if (response.status === 403 || response.status === 404) {
        removeStoredExecution();
        updateExecution(null);
        setIsRestoredExecution(false);
        return null;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw responseError(response.status, data.error);

      const execution = data.execution as AgentExecutionSnapshot;
      if (execution.status === 'completed' || execution.status === 'cancelled') {
        removeStoredExecution();
        updateExecution(null);
        setIsRestoredExecution(false);
        return null;
      }
      updateExecution(execution);
      setIsRestoredExecution(true);
      setWorkflowError(null);
      return execution;
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : 'Impossible de reprendre cette exécution.');
      return null;
    }
  }, [projectName, removeStoredExecution, updateExecution]);

  const pushLiveStep = useCallback((
    line: string,
    onLiveMessage?: (content: string) => void,
    replaceLast = false
  ) => {
    if (replaceLast && stepsRef.current.length > 0) {
      stepsRef.current[stepsRef.current.length - 1] = line;
    } else {
      stepsRef.current.push(line);
    }
    const content = formatAgentLiveMessage(stepsRef.current);
    setProgress({ phase: 'planning', message: line, steps: [...stepsRef.current] });
    onLiveMessage?.(content);
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRunning(false);
    setProgress({ phase: 'error', message: 'Agent interrompu' });
  }, []);

  const runAgent = useCallback(async (
    userPrompt: string,
    chatHistory: Array<{ role: string; content: string }>,
    context: AgentContext,
    mode: PanelMode
  ): Promise<{ text: string; plan?: string; actions: AIAction[] }> => {
    const endpoint = mode === 'agent'
      ? apiUrl(API_ROUTES.ai.agent)
      : apiUrl(API_ROUTES.ai.editor);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authService.getAuthToken() || ''}`,
      },
      body: JSON.stringify({
        messages: [...chatHistory, { role: 'user', content: userPrompt }],
        ...(mode === 'agent' ? { userText: userPrompt } : {}),
        context,
      }),
      signal: abortRef.current?.signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Erreur serveur' }));
      if (response.status === 504) {
        throw new Error(
          errorData.message || errorData.error
            || 'Délai dépassé (504). La génération Mistral est trop longue — essayez une structure plus petite.'
        );
      }
      // Texte lisible dans `message` (429, 503…) ; `error` est l'ancien format.
      throw new Error(errorData.message || errorData.error || `Erreur ${response.status}`);
    }

    const data = await response.json();
    return {
      text: data.text || '',
      plan: data.plan,
      actions: (data.actions || []).map((a: AIAction) => ({ ...a, status: 'pending' as const })),
    };
  }, []);

  const executeActions = useCallback(async (
    actions: AIAction[],
    projectName: string,
    onLiveMessage?: (content: string) => void,
    onActionResult?: (actionIndex: number, success: boolean, summary: string) => void,
    signalOverride?: AbortSignal | null,
  ) => {
    if (!actions.length) return { succeeded: 0, failed: 0, summaries: [] as string[] };

    setIsRunning(true);

    try {
      const result = await executeAllActions(
        actions,
        projectName,
        project,
        {
          onProgress: (p) => {
            setProgress(p);
            if (p.steps?.length) {
              stepsRef.current = p.steps;
              onLiveMessage?.(formatAgentLiveMessage(p.steps));
            } else if (p.message) {
              pushLiveStep(p.message, onLiveMessage);
            }
          },
          onContentChanged,
          onActionResult,
          signal: signalOverride === undefined ? abortRef.current?.signal : signalOverride || undefined,
        }
      );

      onStructureChanged?.();
      return result;
    } finally {
      setIsRunning(false);
    }
  }, [project, onStructureChanged, onContentChanged, pushLiveStep]);

  const runExecutionLoop = useCallback(async (
    initialExecution: AgentExecutionSnapshot,
    context: AgentContext,
  ) => {
    if (workflowBusyRef.current) return;
    workflowBusyRef.current = true;
    cancelRequestedRef.current = false;
    setIsWorkflowBusy(true);
    setWorkflowError(null);
    let execution = initialExecution;

    try {
      while (true) {
        if (cancelRequestedRef.current) {
          const cancelled = await postAgentOperation({
            operation: 'cancel',
            executionId: execution.id,
          });
          execution = cancelled.execution as AgentExecutionSnapshot;
          updateExecution(execution);
          removeStoredExecution();
          setIsRestoredExecution(false);
          break;
        }

        const nextStepIndex = execution.steps.findIndex((step) => step.status !== 'done');
        const nextStep = nextStepIndex >= 0 ? execution.steps[nextStepIndex] : null;
        if (nextStep) {
          setProgress({
            phase: nextStep.type,
            message: `Étape ${nextStepIndex + 1} sur ${execution.steps.length} : ${nextStep.title}`,
            current: nextStepIndex + 1,
            total: execution.steps.length,
          });
        }

        const result = await postAgentOperation({
          operation: 'runStep',
          executionId: execution.id,
          context,
        });
        if (cancelRequestedRef.current) {
          const cancelled = await postAgentOperation({
            operation: 'cancel',
            executionId: execution.id,
          });
          execution = cancelled.execution as AgentExecutionSnapshot;
          updateExecution(execution);
          removeStoredExecution();
          setIsRestoredExecution(false);
          break;
        }
        execution = result.execution as AgentExecutionSnapshot;
        updateExecution(execution);
        const finishedStep = result.step as AgentExecutionSnapshot['steps'][number] | null;
        const actions = (result.actions || []) as AIAction[];

        if (finishedStep?.status === 'done' && actions.length) {
          const insertion = await executeActions(
            actions,
            projectName || context.projectName || '',
            undefined,
            undefined,
            null,
          );
          if (insertion.failed > 0) {
            setWorkflowError(insertion.summaries.find(Boolean) || 'Une action n’a pas pu être insérée dans le cours.');
            break;
          }
        }

        if (cancelRequestedRef.current) continue;
        if (execution.status === 'completed' || execution.status === 'cancelled') {
          removeStoredExecution();
          setIsRestoredExecution(false);
          break;
        }
        if (finishedStep?.status === 'failed' || execution.status === 'failed' || !finishedStep) {
          break;
        }
      }
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : 'L’exécution a échoué. Réessayez.');
    } finally {
      workflowBusyRef.current = false;
      setIsWorkflowBusy(false);
    }
  }, [executeActions, projectName, removeStoredExecution, updateExecution]);

  const approveAndRunPlan = useCallback(async (context: AgentContext) => {
    let execution = activeExecutionRef.current;
    if (!execution) return;
    setWorkflowError(null);
    try {
      if (execution.status === 'planning') {
        const approved = await postAgentOperation({
          operation: 'approvePlan',
          executionId: execution.id,
        });
        execution = approved.execution as AgentExecutionSnapshot;
        updateExecution(execution);
      }
      if (execution.status === 'completed' || execution.status === 'cancelled') return;
      await runExecutionLoop(execution, context);
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : 'Impossible de lancer le plan.');
    }
  }, [runExecutionLoop, updateExecution]);

  const retryFailedStep = useCallback(async (context: AgentContext) => {
    const execution = activeExecutionRef.current;
    if (!execution || execution.status !== 'failed') return;
    await runExecutionLoop(execution, context);
  }, [runExecutionLoop]);

  const cancelPlan = useCallback(async () => {
    const execution = activeExecutionRef.current;
    if (!execution) return;
    cancelRequestedRef.current = true;
    if (workflowBusyRef.current) return;

    setWorkflowError(null);
    try {
      const cancelled = await postAgentOperation({
        operation: 'cancel',
        executionId: execution.id,
      });
      updateExecution(cancelled.execution as AgentExecutionSnapshot);
      removeStoredExecution();
      setIsRestoredExecution(false);
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : 'Impossible d’annuler cette exécution.');
    }
  }, [removeStoredExecution, updateExecution]);

  const runFullAgent = useCallback(async (
    userPrompt: string,
    chatHistory: Array<{ role: string; content: string }>,
    context: AgentContext,
    agentOptions: RunFullAgentOptions = {}
  ) => {
    const { onLiveMessage } = agentOptions;
    const intent = detectAgentIntent(userPrompt);

    if (intent.wantsCourse) {
      setWorkflowError(null);
      setIsRunning(true);
      workflowBusyRef.current = true;
      cancelRequestedRef.current = false;
      setIsWorkflowBusy(true);
      onAgentRunningChange?.(true);
      let executionId: string | null = null;
      try {
        const created = await postAgentOperation({
          operation: 'createExecution',
          projectId: project?.pr_id,
          projectName: context.projectName,
          prompt: userPrompt,
          steps: [],
        });
        const initialExecution = created.execution as AgentExecutionSnapshot;
        executionId = initialExecution.id;
        updateExecution(initialExecution);
        setIsRestoredExecution(false);
        if (projectName && typeof window !== 'undefined') {
          try {
            localStorage.setItem(executionStorageKey(projectName), executionId);
          } catch {
            // Le plan reste utilisable pendant la session si le stockage local est bloqué.
          }
        }

        const planned = await postAgentOperation({
          operation: 'plan',
          executionId,
          userText: userPrompt,
          context,
        });
        const execution = planned.execution as AgentExecutionSnapshot;
        updateExecution(execution);
        if (cancelRequestedRef.current) {
          const cancelled = await postAgentOperation({ operation: 'cancel', executionId });
          updateExecution(cancelled.execution as AgentExecutionSnapshot);
          removeStoredExecution();
          setIsRestoredExecution(false);
          return {
            text: 'Plan annulé.',
            plan: '',
            actions: [] as AIAction[],
            execution: null,
            workflowExecution: cancelled.execution as AgentExecutionSnapshot,
          };
        }
        return {
          text: 'Plan prêt à valider.',
          plan: execution.steps.map((step) => step.title).join('\n'),
          actions: [] as AIAction[],
          execution: null,
          workflowExecution: execution,
        };
      } catch (error) {
        if (executionId) {
          removeStoredExecution();
          updateExecution(null);
        }
        throw error;
      } finally {
        workflowBusyRef.current = false;
        setIsWorkflowBusy(false);
        setIsRunning(false);
        onAgentRunningChange?.(false);
      }
    }

    abortRef.current = new AbortController();
    setIsRunning(true);
    onAgentRunningChange?.(true);
    stepsRef.current = [];
    let executionId: string | null = null;

    const checkpoint = async (payload: Record<string, unknown>) => {
      if (!executionId) return;
      try {
        await fetch(apiUrl(API_ROUTES.ai.agent), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authService.getAuthToken() || ''}`,
          },
          body: JSON.stringify({ operation: 'checkpoint', executionId, ...payload }),
          signal: abortRef.current?.signal,
        });
      } catch (err) {
        console.warn('[Agent] checkpoint failed:', err);
      }
    };

    pushLiveStep('⏳ Analyse de votre demande…', onLiveMessage);

    try {
      try {
        const createResponse = await fetch(apiUrl(API_ROUTES.ai.agent), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authService.getAuthToken() || ''}`,
          },
          body: JSON.stringify({
            operation: 'createExecution',
            projectId: project?.pr_id,
            projectName: context.projectName,
            prompt: userPrompt,
            steps: [{ label: 'Analyse de la demande', status: 'running' }],
          }),
        });
        if (createResponse.ok) {
          const created = await createResponse.json();
          executionId = created.execution?.id || null;
          if (executionId) localStorage.setItem(`xccm-agent:${context.projectName}`, executionId);
        }
      } catch (err) {
        console.warn('[Agent] impossible de créer le suivi:', err);
      }

      const genLabel = intent.wantsCourse && intent.wantsExercises
        ? '⏳ Génération du cours et des exercices avec Mistral…'
        : intent.wantsExercises
          ? '⏳ Génération d\'exercices avec Mistral (QCM, QRO, textes à trous…)…'
          : '⏳ Génération de la structure avec Mistral (parties, chapitres, intros, contenus)…';

      pushLiveStep(genLabel, onLiveMessage, true);

      const { text, plan, actions } = await runAgent(userPrompt, chatHistory, context, 'agent');

      pushLiveStep('✅ Réponse Mistral reçue', onLiveMessage);

      if (!actions.length) {
        pushLiveStep(
          intent.wantsExercises && !intent.wantsCourse
            ? '⚠️ Aucun exercice généré — précisez les types (QCM, QRO, textes à trous…)'
            : '⚠️ Aucune structure générée — précisez le sujet du cours',
          onLiveMessage
        );
        return { text, plan, actions, execution: null, workflowExecution: null };
      }

      const structureAction = actions.find((a) => a.type === 'create_structure');
      if (structureAction) {
        const parts = extractStructureParts(structureAction.data as Record<string, unknown>);
        const previewSteps = buildStructurePreviewSteps(parts);
        for (const line of previewSteps) {
          pushLiveStep(line, onLiveMessage);
        }
      } else if (actions[0]?.type === 'create_structure') {
        const normalized = normalizeStructurePayload(
          actions[0]?.data as Record<string, unknown>
        );
        if (normalized.length) {
          for (const line of buildStructurePreviewSteps(normalized)) {
            pushLiveStep(line, onLiveMessage);
          }
        }
      }

      const exercisePreview = buildExercisePreviewSteps(actions);
      for (const line of exercisePreview) {
        pushLiveStep(line, onLiveMessage);
      }

      const projectName = context.projectName;
      if (!projectName) throw new Error('Aucun projet actif');

      const injectLabel = structureAction && exercisePreview.length
        ? '⏳ Injection du cours puis génération d\'exercices…'
        : exercisePreview.length
          ? '⏳ Génération d\'exercices…'
          : '⏳ Injection dans le projet…';
      pushLiveStep(injectLabel, onLiveMessage);

      const execution = await executeActions(
        actions,
        projectName,
        onLiveMessage,
        async (actionIndex, success, summary) => {
          await checkpoint({
            status: 'running',
            currentStep: Math.min(actionIndex + 1, 3),
            steps: [
              { label: 'Analyse de la demande', status: 'done' },
              { label: 'Génération du cours', status: 'done' },
              { label: 'Insertion des actions', status: success ? 'done' : 'error' },
            ],
            result: { actionIndex, success, summary },
            error: success ? null : summary,
          });
        }
      );

      const exCount = actions.filter((a) => a.type === 'create_exercise').length;
      pushLiveStep(
        `✅ **Terminé** — ${execution.succeeded} action(s) réussie(s)`
        + (exCount ? `, ${exCount} exercice(s)` : '')
        + (execution.failed ? `, ${execution.failed} échec(s)` : ''),
        onLiveMessage
      );
      await checkpoint({
        status: execution.failed ? 'failed' : 'completed',
        currentStep: Math.min(actions.length, 3),
        steps: [
          { label: 'Analyse de la demande', status: 'done' },
          { label: 'Génération du cours', status: 'done' },
          { label: 'Insertion des actions', status: execution.failed ? 'error' : 'done' },
        ],
        result: execution,
        error: execution.failed ? `${execution.failed} action(s) en échec` : null,
      });

      return { text, plan, actions, execution, workflowExecution: null };
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { text: '', actions: [], execution: null, aborted: true };
      }
      const msg = error instanceof Error ? error.message : 'Erreur agent';
      pushLiveStep(`❌ ${msg}`, onLiveMessage);
      setProgress({ phase: 'error', message: msg });
      await checkpoint({
        status: 'failed',
        currentStep: 1,
        steps: [{ label: 'Analyse de la demande', status: 'error' }],
        error: msg,
      });
      throw error;
    } finally {
      setIsRunning(false);
      onAgentRunningChange?.(false);
      abortRef.current = null;
    }
  }, [runAgent, executeActions, pushLiveStep, onAgentRunningChange, project, projectName, removeStoredExecution, updateExecution]);

  return {
    isRunning,
    isWorkflowBusy,
    progress,
    activeExecution,
    workflowError,
    isRestoredExecution,
    stop,
    runAgent,
    executeActions,
    runFullAgent,
    loadStoredExecution,
    approveAndRunPlan,
    retryFailedStep,
    cancelPlan,
    startAbortController: () => {
      abortRef.current = new AbortController();
      return abortRef.current;
    },
  };
}
