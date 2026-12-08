'use client';

/**
 * Étudiants à risque de décrochage (aperçu) et envoi des alertes en notifications.
 * Règles côté API (lib/analytics/dropout.ts) ; une même alerte n'est pas renvoyée avant 7 jours.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, BellRing, ChevronRight, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { authService } from '@/services/authService';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

interface DropoutRisk {
    studentId: string;
    name: string;
    signals: string[];
    inactiveDays: number | null;
    reasons: string;
}

const headers = () => {
    const token = authService.getAuthToken();
    return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

export const DropoutAlerts = ({ classId, refreshKey }: { classId: string; refreshKey?: unknown }) => {
    const router = useRouter();
    const [risks, setRisks] = useState<DropoutRisk[] | null>(null);
    const [remindStudents, setRemindStudents] = useState(false);
    const [sending, setSending] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/classrooms/${classId}/analytics/alerts`, { headers: headers() });
            const json = await res.json();
            if (res.ok) setRisks(json.data.risks);
        } catch {
            setRisks(null);
        }
    }, [classId]);

    useEffect(() => { load(); }, [load, refreshKey]);

    const send = async () => {
        setSending(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/classrooms/${classId}/analytics/alerts`, {
                method: 'POST', headers: headers(), body: JSON.stringify({ remindStudents }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || 'Erreur');
            const { sent, skipped } = json.data;
            const parts = [`${sent.teacher} alerte(s) dans vos notifications`];
            if (remindStudents) parts.push(`${sent.students} rappel(s) aux étudiants`);
            if (skipped > 0) parts.push(`${skipped} déjà envoyée(s) cette semaine`);
            toast.success(parts.join(' · '));
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Échec de l'envoi");
        } finally {
            setSending(false);
        }
    };

    if (!risks || risks.length === 0) return null;

    return (
        <section aria-labelledby="dropout-title" className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-900/10 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <h2 id="dropout-title" className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    {risks.length} étudiant{risks.length > 1 ? 's' : ''} à risque de décrochage
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 cursor-pointer"
                        title="Un message d'encouragement, envoyé uniquement aux étudiants inactifs">
                        <input type="checkbox" checked={remindStudents} onChange={(e) => setRemindStudents(e.target.checked)} className="accent-[#99334C]" />
                        Envoyer aussi un rappel aux étudiants inactifs
                    </label>
                    <button type="button" onClick={send} disabled={sending}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#99334C] text-white hover:bg-[#7d2a3e] disabled:opacity-60">
                        {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BellRing className="w-3.5 h-3.5" />}
                        Envoyer les alertes
                    </button>
                </div>
            </div>
            <ul className="grid gap-2 md:grid-cols-2">
                {risks.map((r) => (
                    <li key={r.studentId}>
                        <button type="button" onClick={() => router.push(`/classrooms/${classId}/analytics/${r.studentId}`)}
                            className="w-full text-left flex items-center gap-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 px-3 py-2 hover:border-gray-300 dark:hover:border-gray-600">
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-gray-900 dark:text-white">{r.name}</span>
                                <span className="block text-xs text-gray-600 dark:text-gray-400">{r.reasons}</span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        </button>
                    </li>
                ))}
            </ul>
            <p className="mt-3 text-[11px] text-gray-500">
                À risque : inactif depuis 14 jours (ou jamais actif une semaine après l&apos;inscription), ou au moins deux signaux
                parmi moyenne sous le seuil, échec répété et devoir non rendu. Une même alerte n&apos;est pas renvoyée avant 7 jours.
            </p>
        </section>
    );
};
