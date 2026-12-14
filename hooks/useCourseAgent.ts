'use client';

import { useCallback, useRef, useState } from 'react';
import { authService } from '@/services/authService';
import {
  AIAction,
  AgentProgress,
  executeAllActions,
  normalizeStructurePayload,
} from '@/services/courseAgentExecutor';
import {
  buildExercisePreviewSteps,
  buildStructurePreviewSteps,
  detectAgentIntent,
  extractStructureParts,
  formatAgentLiveMessage,
} from '@/lib/agentUxHelpers';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');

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
  onStructureChanged?: () => void;
  onContentChanged?: (content: string) => void;
  onAgentRunningChange?: (running: boolean) => void;
}

export interface RunFullAgentOptions {
  /** Met à jour le contenu de la bulle assistant en direct */
  onLiveMessage?: (content: string) => void;
}

export function useCourseAgent(options: UseCourseAgentOptions) {
  const { project, onStructureChanged, onContentChanged, onAgentRunningChange } = options;

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<AgentProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stepsRef = useRef<string[]>([]);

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
      ? `${API_BASE_URL}/api/ai/agent`
      : `${API_BASE_URL}/api/ai/editor`;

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
          errorData.error
            || 'Délai dépassé (504). La génération Mistral est trop longue — essayez une structure plus petite.'
        );
      }
      throw new Error(errorData.error || `Erreur ${response.status}`);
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
    onActionResult?: (actionIndex: number, success: boolean, summary: string) => void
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
          signal: abortRef.current?.signal,
        }
      );

      onStructureChanged?.();
      return result;
    } finally {
      setIsRunning(false);
    }
  }, [project, onStructureChanged, onContentChanged, pushLiveStep]);

  const runFullAgent = useCallback(async (
    userPrompt: string,
    chatHistory: Array<{ role: string; content: string }>,
    context: AgentContext,
    agentOptions: RunFullAgentOptions = {}
  ) => {
    const { onLiveMessage } = agentOptions;
    abortRef.current = new AbortController();
    setIsRunning(true);
    onAgentRunningChange?.(true);
    stepsRef.current = [];
    let executionId: string | null = null;

    const checkpoint = async (payload: Record<string, unknown>) => {
      if (!executionId) return;
      try {
        await fetch(`${API_BASE_URL}/api/ai/agent`, {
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
        const createResponse = await fetch(`${API_BASE_URL}/api/ai/agent`, {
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

      const intent = detectAgentIntent(userPrompt);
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
        return { text, plan, actions, execution: null };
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

      return { text, plan, actions, execution };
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
  }, [runAgent, executeActions, pushLiveStep, onAgentRunningChange]);

  return {
    isRunning,
    progress,
    stop,
    runAgent,
    executeActions,
    runFullAgent,
    startAbortController: () => {
      abortRef.current = new AbortController();
      return abortRef.current;
    },
  };
}
