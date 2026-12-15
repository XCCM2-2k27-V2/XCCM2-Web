"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '@/lib/apiHelper';
import type { PlaylistItem } from './useLinearNavigation';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();
const storageKey = (docId: string) => `xccm:reader-position:${docId}`;

interface UseResumePositionProps {
    /** Lecteur de classe : position lue dans le journal de lecture (API). Absent : lecteur public (localStorage). */
    classId?: string | null;
    docId?: string | null;
    playlist: PlaylistItem[];
    currentIndex: number;
    goToId: (id: string, type?: 'notion' | 'exercises') => void;
}

/** Dernière notion lue par l'étudiant connecté dans un cours de la classe. */
async function fetchClassroomPosition(classId: string, docId: string): Promise<string | null> {
    try {
        const res = await authenticatedFetch(
            `${API_BASE_URL}/api/classrooms/${encodeURIComponent(classId)}/reading-position?doc_id=${encodeURIComponent(docId)}`
        );
        if (!res.ok) return null;
        const json = await res.json();
        return json?.data?.position?.notion_id ?? null;
    } catch {
        return null;
    }
}

function readLocalPosition(docId: string): string | null {
    try {
        return window.localStorage.getItem(storageKey(docId));
    } catch {
        return null;
    }
}

/**
 * Reprise de lecture (parcours étudiant, P6) : à l'ouverture, ramène l'étudiant à la dernière
 * notion lue, sauf s'il a déjà commencé à naviguer. Ne modifie pas la navigation linéaire :
 * le saut passe par goToId, comme un clic dans le sommaire.
 */
export function useResumePosition({ classId, docId, playlist, currentIndex, goToId }: UseResumePositionProps) {
    const [resumedNotionName, setResumedNotionName] = useState<string | null>(null);
    const attempted = useRef(false);
    const currentIndexRef = useRef(currentIndex);
    currentIndexRef.current = currentIndex;

    useEffect(() => {
        if (attempted.current || !docId || playlist.length === 0) return;
        attempted.current = true;
        let cancelled = false;

        (async () => {
            const notionId = classId ? await fetchClassroomPosition(classId, docId) : readLocalPosition(docId);
            // L'étudiant a déjà bougé pendant le chargement : on ne le déplace pas
            if (cancelled || !notionId || currentIndexRef.current !== 0) return;
            const index = playlist.findIndex(item => item.type === 'notion' && item.data.notion_id === notionId);
            if (index <= 0) return;
            const item = playlist[index];
            goToId(notionId, 'notion');
            setResumedNotionName(item.type === 'notion' ? item.data.notion_name : null);
        })();

        return () => { cancelled = true; };
    }, [classId, docId, playlist, goToId]);

    // Lecteur public : on mémorise la notion lue dans le navigateur
    const current = playlist[currentIndex];
    const currentNotionId = current?.type === 'notion' ? current.data.notion_id : null;
    useEffect(() => {
        if (classId || !docId || !currentNotionId) return;
        try {
            window.localStorage.setItem(storageKey(docId), currentNotionId);
        } catch {
            /* stockage indisponible (navigation privée…) : pas de reprise, sans erreur */
        }
    }, [classId, docId, currentNotionId]);

    const dismissResume = useCallback(() => setResumedNotionName(null), []);

    return { resumedNotionName, dismissResume };
}
