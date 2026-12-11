'use client';

/**
 * Seuil de réussite de la classe (en %), modifiable par l'enseignant depuis le tableau de bord.
 * S'applique à tous les exercices qui n'ont pas leur propre seuil, et aux devoirs.
 */

import React, { useState } from 'react';
import { Pencil, Check, X, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { authService } from '@/services/authService';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();
const DEFAULT_THRESHOLD = 50;

export const PassThresholdControl = ({ classId, value, onSaved }: {
    classId: string;
    /** Valeur réglée sur la classe (null = défaut de 50 %). */
    value: number | null;
    onSaved: () => void;
}) => {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(String(value ?? DEFAULT_THRESHOLD));
    const [saving, setSaving] = useState(false);

    const save = async (next: number | null) => {
        if (next !== null && (!Number.isInteger(next) || next < 1 || next > 100)) {
            toast.error('Le seuil doit être un entier entre 1 et 100 %');
            return;
        }
        setSaving(true);
        try {
            const token = authService.getAuthToken();
            const res = await fetch(`${API_BASE_URL}/api/classrooms/${classId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ pass_threshold: next }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.message || 'Erreur');
            toast.success(next === null ? 'Seuil remis à 50 % (par défaut)' : `Seuil de réussite : ${next} %`);
            setEditing(false);
            onSaved();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Échec de l'enregistrement");
        } finally {
            setSaving(false);
        }
    };

    if (!editing) {
        return (
            <span className="inline-flex items-center gap-2 text-sm text-white/70">
                Seuil de réussite : <b className="text-white">{value ?? DEFAULT_THRESHOLD} %</b>
                {value === null && <span className="text-white/50">(par défaut)</span>}
                <button type="button" onClick={() => { setDraft(String(value ?? DEFAULT_THRESHOLD)); setEditing(true); }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-white/80 hover:text-white underline-offset-2 hover:underline">
                    <Pencil className="w-3 h-3" /> Modifier
                </button>
            </span>
        );
    }

    return (
        <form className="inline-flex flex-wrap items-center gap-2 text-sm text-white/80"
            onSubmit={(e) => { e.preventDefault(); save(Number(draft)); }}>
            <label htmlFor="pass-threshold">Seuil de réussite :</label>
            <input id="pass-threshold" type="number" min={1} max={100} step={1} value={draft} autoFocus
                onChange={(e) => setDraft(e.target.value)}
                className="w-16 px-2 py-1 rounded-lg bg-white/10 border border-white/30 text-white text-center focus:outline-none focus:ring-2 focus:ring-white/40" />
            <span>%</span>
            <button type="submit" disabled={saving} aria-label="Enregistrer"
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-60">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => setEditing(false)} aria-label="Annuler" className="p-1.5 rounded-lg hover:bg-white/10">
                <X className="w-3.5 h-3.5" />
            </button>
            {value !== null && (
                <button type="button" onClick={() => save(null)} disabled={saving} className="text-xs underline text-white/70 hover:text-white">
                    Revenir au défaut (50 %)
                </button>
            )}
            <span className="basis-full text-[11px] text-white/50">
                S&apos;applique aux devoirs et aux exercices sans seuil propre ; les statistiques sont recalculées aussitôt.
            </span>
        </form>
    );
};
