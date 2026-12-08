import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const { recordActivity } = vi.hoisted(() => ({ recordActivity: vi.fn() }));
vi.mock('@/services/classroomService', () => ({ classroomService: { recordActivity } }));

import { useActivityTracker, HEARTBEAT_MS, IDLE_MS } from '@/app/classrooms/[classId]/reader/hooks/useActivityTracker';

const CLASS_ID = 'class-1';
const DOC_ID = 'doc-1';

type Props = { notionId: string | null; enabled?: boolean };
const setup = (initial: Props) =>
    renderHook((p: Props) => useActivityTracker({ classId: CLASS_ID, docId: DOC_ID, ...p }), { initialProps: initial });

/** Avance le temps en simulant une interaction chaque seconde (lecteur actif). */
async function readActively(ms: number) {
    for (let t = 0; t < ms; t += 1000) {
        window.dispatchEvent(new Event('mousemove'));
        await act(async () => { vi.advanceTimersByTime(1000); });
    }
}

const payloads = () => recordActivity.mock.calls.map((c) => c[1]);

beforeEach(() => {
    vi.useFakeTimers();
    recordActivity.mockReset();
    recordActivity.mockResolvedValue(true);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('useActivityTracker', () => {
    it("n'envoie rien tant que le suivi est désactivé", () => {
        setup({ notionId: 'n1', enabled: false });
        expect(recordActivity).not.toHaveBeenCalled();
    });

    it('ouvre une visite document et une visite notion au chargement', () => {
        setup({ notionId: 'n1' });
        const types = payloads().map((p) => p.type);
        expect(types).toEqual(['DOCUMENT_OPEN', 'NOTION_READ']);
        expect(payloads()[1]).toMatchObject({ notion_id: 'n1', doc_id: DOC_ID, duration_delta_s: 0 });
    });

    it('envoie le temps actif toutes les 30 s', async () => {
        setup({ notionId: 'n1' });
        recordActivity.mockClear();
        await readActively(HEARTBEAT_MS);
        const sent = payloads();
        expect(sent).toHaveLength(2);
        sent.forEach((p) => expect(p.duration_delta_s).toBe(30));
    });

    it("ne compte pas le temps d'inactivité", async () => {
        setup({ notionId: 'n1' });
        recordActivity.mockClear();
        // Aucune interaction : le chronomètre s'arrête après IDLE_MS.
        await act(async () => { vi.advanceTimersByTime(IDLE_MS + 2 * HEARTBEAT_MS); });
        const total = payloads()
            .filter((p) => p.type === 'NOTION_READ')
            .reduce((s, p) => s + p.duration_delta_s, 0);
        expect(total).toBeLessThanOrEqual(IDLE_MS / 1000);
    });

    it("ne compte pas le temps quand l'onglet est caché", async () => {
        setup({ notionId: 'n1' });
        recordActivity.mockClear();
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        await readActively(HEARTBEAT_MS);
        expect(recordActivity).not.toHaveBeenCalled();
    });

    it("clôt la visite de l'ancienne notion au changement de notion", async () => {
        const { rerender } = setup({ notionId: 'n1' });
        await readActively(5000);
        recordActivity.mockClear();
        rerender({ notionId: 'n2' });
        const sent = payloads();
        expect(sent[0]).toMatchObject({ type: 'NOTION_READ', notion_id: 'n1', duration_delta_s: 5 });
        expect(recordActivity.mock.calls[0][2]).toEqual({ keepalive: true });
        expect(sent[1]).toMatchObject({ type: 'NOTION_READ', notion_id: 'n2', duration_delta_s: 0 });
        expect(sent[0].visit_id).not.toBe(sent[1].visit_id);
    });

    it("s'arrête si le serveur n'enregistre pas (enseignant)", async () => {
        recordActivity.mockResolvedValue(false);
        setup({ notionId: 'n1' });
        await act(async () => {});
        recordActivity.mockClear();
        await readActively(HEARTBEAT_MS);
        expect(recordActivity).not.toHaveBeenCalled();
    });

    it("garde le temps non envoyé en cas d'erreur réseau", async () => {
        setup({ notionId: 'n1' });
        recordActivity.mockClear();
        recordActivity.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(true);
        await readActively(HEARTBEAT_MS);
        await readActively(HEARTBEAT_MS);
        const notionSends = payloads().filter((p) => p.type === 'NOTION_READ');
        const docSends = payloads().filter((p) => p.type === 'DOCUMENT_OPEN');
        const total = [...notionSends, ...docSends].reduce((s, p) => s + p.duration_delta_s, 0);
        // 60 s par visite ont été envoyés ; seul l'envoi échoué (30 s) doit être renvoyé.
        expect(total).toBe(150);
    });
});
