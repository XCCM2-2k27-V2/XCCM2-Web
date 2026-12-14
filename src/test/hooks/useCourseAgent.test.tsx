import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import UnifiedAIPanel from '@/components/Editor/Panels/UnifiedAIPanel';
import type { AgentExecutionStep, AIAction } from '@/services/courseAgentExecutor';

const mocks = vi.hoisted(() => ({
  executeAllActions: vi.fn(),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));
vi.mock('@/services/authService', () => ({
  authService: { getAuthToken: () => 'test-token' },
}));
vi.mock('@/services/courseAgentExecutor', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/courseAgentExecutor')>();
  return { ...actual, executeAllActions: mocks.executeAllActions };
});
vi.mock('@/services/socraticService', () => ({
  socraticService: { analyzeContent: vi.fn() },
}));
vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

function makeStep(
  id: string,
  title: string,
  status: 'pending' | 'done' | 'failed' = 'pending',
  actions: AIAction[] = [],
): AgentExecutionStep {
  return {
    id,
    type: 'structure' as const,
    title,
    status,
    actions,
    error: null,
  };
}

function makeAction(title: string): AIAction {
  return {
    type: 'create_structure',
    status: 'pending',
    data: {
      parts: [{
        title,
        intro: '<p>Introduction de section riche et suffisamment détaillée pour le test.</p>',
        chapters: [],
      }],
    },
  };
}

function makeExecution(status: 'planning' | 'running' | 'failed' | 'completed' | 'cancelled', steps: AgentExecutionStep[]) {
  return {
    id: 'execution-1',
    projectName: 'Python',
    prompt: 'Construis un cours sur Python',
    status,
    currentStep: steps.findIndex((step) => step.status !== 'done'),
    steps,
    error: null,
    completedAt: null,
  };
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderPanel() {
  return render(
    <UnifiedAIPanel
      currentContext={{
        projectName: 'Python',
        partTitle: 'Introduction',
        chapterTitle: 'Chapitre 1',
        paraName: 'Para 1',
        notionName: 'Notion 1',
      }}
      editorContent=""
      socraticData={{
        feedback: [],
        bloomScore: {},
        isAnalyzing: false,
        analyzeContent: vi.fn(async () => {}),
        onDismissFeedback: vi.fn(),
      }}
      project={{ pr_id: 'a'.repeat(24), pr_name: 'Python' }}
      authorProjectName="Python"
    />,
  );
}

async function submitCourseRequest() {
  fireEvent.click(screen.getByRole('button', { name: 'Agent' }));
  const input = screen.getByPlaceholderText("Décrivez le cours à construire (l'agent exécutera automatiquement)…");
  fireEvent.change(input, { target: { value: 'Construis un cours sur Python' } });
  fireEvent.submit(input.closest('form')!);
  await screen.findByText('Plan du cours');
}

function setFetchHandler(handler: (url: string, body: Record<string, unknown> | null) => Response | Promise<Response>) {
  const calls: Array<{ url: string; body: Record<string, unknown> | null }> = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    calls.push({ url, body });
    return handler(url, body);
  }));
  return calls;
}

beforeEach(() => {
  localStorage.clear();
  mocks.executeAllActions.mockReset();
  mocks.executeAllActions.mockResolvedValue({ succeeded: 1, failed: 0, summaries: ['Action insérée'] });
  vi.stubGlobal('fetch', vi.fn());
  Element.prototype.scrollIntoView = vi.fn();
});

describe('Agent à étapes dans UnifiedAIPanel', () => {
  it('affiche le plan sans insérer avant validation', async () => {
    const plan = makeExecution('planning', [makeStep('step-1', 'Introduction')]);
    setFetchHandler((_url, body) => {
      if (body?.operation === 'createExecution') return jsonResponse({ execution: plan });
      if (body?.operation === 'plan') return jsonResponse({ execution: plan, plan: plan.steps });
      throw new Error('Opération inattendue');
    });
    renderPanel();

    await submitCourseRequest();

    expect(screen.getByText(/1\. Introduction/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Valider et lancer/ })).toBeInTheDocument();
    expect(mocks.executeAllActions).not.toHaveBeenCalled();
  });

  it('exécute les étapes séquentiellement et insère une fois par étape', async () => {
    const steps = [makeStep('step-1', 'Introduction'), makeStep('step-2', 'Conclusion')];
    const calls = setFetchHandler((_url, body) => {
      if (body?.operation === 'createExecution') return jsonResponse({ execution: makeExecution('planning', []) });
      if (body?.operation === 'plan') return jsonResponse({ execution: makeExecution('planning', steps), plan: steps });
      if (body?.operation === 'approvePlan') return jsonResponse({ execution: makeExecution('running', steps) });
      if (body?.operation === 'runStep' && calls.filter((call) => call.body?.operation === 'runStep').length === 1) {
        const finished = { ...steps[0], status: 'done' as const, actions: [makeAction('Introduction')] };
        return jsonResponse({
          step: finished,
          actions: finished.actions,
          execution: makeExecution('running', [finished, steps[1]]),
        });
      }
      if (body?.operation === 'runStep') {
        const finished = { ...steps[1], status: 'done' as const, actions: [makeAction('Conclusion')] };
        return jsonResponse({
          step: finished,
          actions: finished.actions,
          execution: makeExecution('completed', [
            { ...steps[0], status: 'done' as const, actions: [makeAction('Introduction')] },
            finished,
          ]),
        });
      }
      throw new Error('Opération inattendue');
    });
    renderPanel();
    await submitCourseRequest();

    fireEvent.click(screen.getByRole('button', { name: /Valider et lancer/ }));
    await waitFor(() => expect(mocks.executeAllActions).toHaveBeenCalledTimes(2));

    const operations = calls.map((call) => call.body?.operation);
    expect(operations).toEqual(['createExecution', 'plan', 'approvePlan', 'runStep', 'runStep']);
    expect(mocks.executeAllActions.mock.calls[0][0][0].data.parts[0].title).toBe('Introduction');
    expect(mocks.executeAllActions.mock.calls[1][0][0].data.parts[0].title).toBe('Conclusion');
  });

  it('affiche une erreur d’étape et permet de la réessayer', async () => {
    const pending = makeStep('step-1', 'Introduction');
    const calls = setFetchHandler((_url, body) => {
      if (body?.operation === 'createExecution') return jsonResponse({ execution: makeExecution('planning', []) });
      if (body?.operation === 'plan') return jsonResponse({ execution: makeExecution('planning', [pending]), plan: [pending] });
      if (body?.operation === 'approvePlan') return jsonResponse({ execution: makeExecution('running', [pending]) });
      if (body?.operation === 'runStep' && calls.filter((call) => call.body?.operation === 'runStep').length === 1) {
        const failed = { ...pending, status: 'failed' as const, error: 'Le contenu de cette étape est invalide.' };
        return jsonResponse({ step: failed, actions: [], execution: makeExecution('failed', [failed]) });
      }
      if (body?.operation === 'runStep') {
        const done = { ...pending, status: 'done' as const, actions: [makeAction('Introduction')] };
        return jsonResponse({ step: done, actions: done.actions, execution: makeExecution('completed', [done]) });
      }
      throw new Error('Opération inattendue');
    });
    renderPanel();
    await submitCourseRequest();
    fireEvent.click(screen.getByRole('button', { name: /Valider et lancer/ }));

    expect(await screen.findByText('Le contenu de cette étape est invalide.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer cette étape' }));
    await waitFor(() => expect(mocks.executeAllActions).toHaveBeenCalledTimes(1));
    expect(calls.filter((call) => call.body?.operation === 'runStep')).toHaveLength(2);
  });

  it('reprend à la première étape non done sans réinsérer les étapes terminées', async () => {
    const done = { ...makeStep('step-1', 'Déjà fait', 'done'), actions: [makeAction('Déjà fait')] };
    const pending = makeStep('step-2', 'À faire');
    const restored = makeExecution('running', [done, pending]);
    localStorage.setItem('xccm-agent:Python', restored.id);
    const calls = setFetchHandler((url, body) => {
      if (url.includes('?executionId=')) return jsonResponse({ execution: restored });
      if (body?.operation === 'runStep') {
        const finished = { ...pending, status: 'done' as const, actions: [makeAction('À faire')] };
        return jsonResponse({ step: finished, actions: finished.actions, execution: makeExecution('completed', [done, finished]) });
      }
      throw new Error('Opération inattendue');
    });
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Agent' }));

    fireEvent.click(await screen.findByRole('button', { name: /Reprendre/ }));
    await waitFor(() => expect(mocks.executeAllActions).toHaveBeenCalledTimes(1));

    expect(calls.filter((call) => call.body?.operation === 'runStep')).toHaveLength(1);
    expect(mocks.executeAllActions.mock.calls[0][0][0].data.parts[0].title).toBe('À faire');
  });

  it('supprime silencieusement un identifiant périmé', async () => {
    localStorage.setItem('xccm-agent:Python', 'expired-id');
    const calls = setFetchHandler((url) => url.includes('?executionId=')
      ? jsonResponse({ error: 'missing' }, 404)
      : jsonResponse({}));
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Agent' }));

    await waitFor(() => expect(localStorage.getItem('xccm-agent:Python')).toBeNull());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls.some((call) => call.url.includes('?executionId='))).toBe(true);
  });

  it('annule après le step en cours et ne lance pas le suivant', async () => {
    const steps = [makeStep('step-1', 'Introduction'), makeStep('step-2', 'Conclusion')];
    let resolveCurrentStep!: (response: Response) => void;
    const currentStepResponse = new Promise<Response>((resolve) => { resolveCurrentStep = resolve; });
    const calls = setFetchHandler((_url, body) => {
      if (body?.operation === 'createExecution') return jsonResponse({ execution: makeExecution('planning', []) });
      if (body?.operation === 'plan') return jsonResponse({ execution: makeExecution('planning', steps), plan: steps });
      if (body?.operation === 'approvePlan') return jsonResponse({ execution: makeExecution('running', steps) });
      if (body?.operation === 'runStep') return currentStepResponse;
      if (body?.operation === 'cancel') return jsonResponse({ execution: makeExecution('cancelled', steps) });
      throw new Error('Opération inattendue');
    });
    renderPanel();
    await submitCourseRequest();
    fireEvent.click(screen.getByRole('button', { name: /Valider et lancer/ }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Arrêter' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter' }));
    await act(async () => {
      const finished = { ...steps[0], status: 'done' as const, actions: [makeAction('Introduction')] };
      resolveCurrentStep(jsonResponse({
        step: finished,
        actions: finished.actions,
        execution: makeExecution('running', [finished, steps[1]]),
      }));
    });

    await waitFor(() => expect(calls.some((call) => call.body?.operation === 'cancel')).toBe(true));
    expect(calls.filter((call) => call.body?.operation === 'runStep')).toHaveLength(1);
    expect(calls.at(-1)?.body?.operation).toBe('cancel');
  });
});
