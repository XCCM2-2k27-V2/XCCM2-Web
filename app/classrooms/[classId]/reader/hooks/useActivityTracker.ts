"use client";

import { useCallback, useEffect, useRef } from 'react';
import { classroomService, type ActivityPayload } from '@/services/classroomService';

/** Intervalle d'envoi du temps actif accumulé. */
export const HEARTBEAT_MS = 30_000;
/** Au-delà de ce délai sans interaction, le chronomètre s'arrête. */
export const IDLE_MS = 120_000;
/** Pas de comptage du temps actif. */
const TICK_MS = 1_000;

const INTERACTION_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'wheel', 'touchstart'] as const;

interface Visit {
    id: string;
    type: ActivityPayload['type'];
    notionId?: string;
    /** Secondes actives pas encore envoyées. */
    pending: number;
}

/** UUID v4 ; crypto.randomUUID n'existe que dans un contexte sécurisé (https ou localhost). */
function newVisitId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
}

interface UseActivityTrackerOptions {
    classId: string;
    docId: string;
    /** Notion affichée ; null quand l'étape courante n'est pas une notion (exercices). */
    notionId: string | null;
    /** Désactive le suivi tant que le document n'est pas chargé. */
    enabled?: boolean;
}

/**
 * Suivi de lecture dans le lecteur de classe (Suivi et analyse des apprentissages).
 *
 * - Une visite DOCUMENT_OPEN couvre tout le temps passé dans le cours.
 * - Une visite NOTION_READ est ouverte à chaque notion affichée.
 * - Seul le temps actif compte : onglet visible et interaction dans les 2 dernières minutes.
 * - Le temps est envoyé toutes les 30 s, au changement de notion et à la fermeture de la page.
 * - Si le serveur répond que l'activité n'est pas enregistrée (enseignant), le suivi s'arrête.
 * Les erreurs réseau sont silencieuses : le suivi ne doit jamais gêner la lecture.
 */
export function useActivityTracker({ classId, docId, notionId, enabled = true }: UseActivityTrackerOptions) {
    const stoppedRef = useRef(false);
    const lastInteractionRef = useRef(Date.now());
    const docVisitRef = useRef<Visit | null>(null);
    const notionVisitRef = useRef<Visit | null>(null);

    const send = useCallback(
        async (visit: Visit, keepalive = false) => {
            if (stoppedRef.current) return;
            const delta = visit.pending;
            visit.pending = 0;
            try {
                const recorded = await classroomService.recordActivity(
                    classId,
                    {
                        visit_id: visit.id,
                        type: visit.type,
                        doc_id: docId,
                        ...(visit.notionId ? { notion_id: visit.notionId } : {}),
                        duration_delta_s: delta,
                    },
                    { keepalive }
                );
                if (!recorded) stoppedRef.current = true;
            } catch {
                // Réessai au prochain envoi ; le serveur plafonne de toute façon le temps ajouté.
                visit.pending += delta;
            }
        },
        [classId, docId]
    );

    const flushAll = useCallback(
        (keepalive: boolean) => {
            for (const visit of [notionVisitRef.current, docVisitRef.current]) {
                if (visit && visit.pending > 0) void send(visit, keepalive);
            }
        },
        [send]
    );

    // Visite du document.
    useEffect(() => {
        if (!enabled || !classId || !docId) return;
        stoppedRef.current = false;
        const visit: Visit = { id: newVisitId(), type: 'DOCUMENT_OPEN', pending: 0 };
        docVisitRef.current = visit;
        void send(visit);
        return () => {
            if (visit.pending > 0) void send(visit, true);
            docVisitRef.current = null;
        };
    }, [enabled, classId, docId, send]);

    // Visite de la notion affichée.
    useEffect(() => {
        if (!enabled || !classId || !docId || !notionId) return;
        const visit: Visit = { id: newVisitId(), type: 'NOTION_READ', notionId, pending: 0 };
        notionVisitRef.current = visit;
        void send(visit);
        return () => {
            if (visit.pending > 0) void send(visit, true);
            if (notionVisitRef.current === visit) notionVisitRef.current = null;
        };
    }, [enabled, classId, docId, notionId, send]);

    // Comptage du temps actif, envois périodiques et envoi à la fermeture.
    useEffect(() => {
        if (!enabled) return;

        const markActive = () => {
            lastInteractionRef.current = Date.now();
        };
        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') flushAll(true);
            else markActive();
        };
        const onPageHide = () => flushAll(true);

        const tick = window.setInterval(() => {
            if (stoppedRef.current) return;
            const visible = document.visibilityState === 'visible';
            const active = Date.now() - lastInteractionRef.current < IDLE_MS;
            if (!visible || !active) return;
            if (docVisitRef.current) docVisitRef.current.pending += TICK_MS / 1000;
            if (notionVisitRef.current) notionVisitRef.current.pending += TICK_MS / 1000;
        }, TICK_MS);
        const heartbeat = window.setInterval(() => flushAll(false), HEARTBEAT_MS);

        INTERACTION_EVENTS.forEach((e) => window.addEventListener(e, markActive, { passive: true }));
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);
        markActive();

        return () => {
            window.clearInterval(tick);
            window.clearInterval(heartbeat);
            INTERACTION_EVENTS.forEach((e) => window.removeEventListener(e, markActive));
            document.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener('pagehide', onPageHide);
        };
    }, [enabled, flushAll]);
}
