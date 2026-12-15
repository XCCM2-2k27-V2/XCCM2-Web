"use client";

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Target, Plus, Trash2, X, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { structureService, LearningObjective } from '@/services/structureService';

/** Limites appliquées aussi par l'API (learningObjectivesSchema). */
const MAX_OBJECTIVES = 20;
const MAX_LABEL = 300;

const newObjectiveId = () =>
    `obj-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Date.now().toString(36)}`;

interface ObjectivesDialogProps {
    isOpen: boolean;
    onClose: () => void;
    projectName: string;
    granule: { type: 'part' | 'chapter'; id: string; title: string } | null;
    initialObjectives: LearningObjective[];
    onSaved?: (type: 'part' | 'chapter', id: string, objectives: LearningObjective[]) => void;
}

/**
 * Objectifs d'apprentissage d'une partie ou d'un chapitre (parcours étudiant, P6).
 * Chaque objectif garde un identifiant stable : les exercices s'y rattachent par cet identifiant.
 */
const ObjectivesDialog: React.FC<ObjectivesDialogProps> = ({
    isOpen, onClose, projectName, granule, initialObjectives, onSaved,
}) => {
    const [objectives, setObjectives] = useState<LearningObjective[]>([]);
    const [draft, setDraft] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setObjectives(initialObjectives.map(o => ({ ...o })));
            setDraft('');
        }
    }, [isOpen, initialObjectives]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !isSaving) onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isOpen, isSaving, onClose]);

    if (!isOpen || !granule || typeof document === 'undefined') return null;

    const addObjective = () => {
        const label = draft.trim();
        if (!label) return;
        if (objectives.length >= MAX_OBJECTIVES) {
            toast.error(`${MAX_OBJECTIVES} objectifs au maximum`);
            return;
        }
        setObjectives(prev => [...prev, { id: newObjectiveId(), label: label.slice(0, MAX_LABEL) }]);
        setDraft('');
    };

    const updateLabel = (id: string, label: string) =>
        setObjectives(prev => prev.map(o => (o.id === id ? { ...o, label: label.slice(0, MAX_LABEL) } : o)));

    const removeObjective = (id: string) => setObjectives(prev => prev.filter(o => o.id !== id));

    const handleSave = async () => {
        // Un objectif en cours de saisie est ajouté, les libellés vidés sont retirés
        const pending = draft.trim() ? [{ id: newObjectiveId(), label: draft.trim().slice(0, MAX_LABEL) }] : [];
        const cleaned = [...objectives, ...pending]
            .map(o => ({ id: o.id, label: o.label.trim() }))
            .filter(o => o.label.length > 0);
        if (cleaned.length > MAX_OBJECTIVES) {
            toast.error(`${MAX_OBJECTIVES} objectifs au maximum`);
            return;
        }
        setIsSaving(true);
        try {
            await structureService.updateGranuleById(projectName, granule.id, { objectives: cleaned });
            onSaved?.(granule.type, granule.id, cleaned);
            toast.success(cleaned.length ? 'Objectifs enregistrés' : 'Objectifs supprimés');
            onClose();
        } catch (err: any) {
            toast.error(err?.message || "Impossible d'enregistrer les objectifs");
        } finally {
            setIsSaving(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={() => !isSaving && onClose()} />
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="objectives-dialog-title"
                className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800"
            >
                <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-gray-100 dark:border-gray-800">
                    <div className="flex items-start gap-3">
                        <div className="p-2 rounded-xl bg-[#99334C]/10 text-[#99334C]"><Target className="w-5 h-5" /></div>
                        <div>
                            <h2 id="objectives-dialog-title" className="text-base font-bold text-gray-900 dark:text-white">
                                Objectifs d&apos;apprentissage
                            </h2>
                            <p className="text-xs text-gray-500 mt-0.5">
                                {granule.type === 'part' ? 'Partie' : 'Chapitre'} : {granule.title}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} disabled={isSaving} aria-label="Fermer"
                        className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="px-6 py-4 space-y-3 max-h-[55vh] overflow-y-auto">
                    <p className="text-xs text-gray-500">
                        Ce que l&apos;étudiant doit savoir faire à la fin. Vous pourrez ensuite rattacher chaque exercice
                        aux objectifs qu&apos;il évalue.
                    </p>

                    {objectives.length === 0 && (
                        <p className="text-sm text-gray-400 italic py-2">Aucun objectif pour l&apos;instant.</p>
                    )}

                    <ul className="space-y-2">
                        {objectives.map((o, i) => (
                            <li key={o.id} className="flex items-center gap-2">
                                <span className="w-6 text-xs font-bold text-[#99334C] text-right shrink-0">{i + 1}.</span>
                                <input
                                    value={o.label}
                                    onChange={e => updateLabel(o.id, e.target.value)}
                                    aria-label={`Objectif ${i + 1}`}
                                    className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg dark:bg-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#99334C]/30"
                                />
                                <button onClick={() => removeObjective(o.id)} aria-label={`Supprimer l'objectif ${i + 1}`}
                                    className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </li>
                        ))}
                    </ul>

                    <div className="flex items-center gap-2 pt-1">
                        <input
                            value={draft}
                            onChange={e => setDraft(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addObjective(); } }}
                            placeholder="Ex. : Savoir déclarer une variable"
                            aria-label="Nouvel objectif"
                            maxLength={MAX_LABEL}
                            className="flex-1 px-3 py-2 text-sm border border-dashed border-gray-300 dark:border-gray-700 rounded-lg dark:bg-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#99334C]/30"
                        />
                        <button onClick={addObjective} disabled={!draft.trim()}
                            className="flex items-center gap-1 px-3 py-2 text-sm font-semibold rounded-lg bg-[#99334C]/10 text-[#99334C] hover:bg-[#99334C]/20 disabled:opacity-40">
                            <Plus className="w-4 h-4" /> Ajouter
                        </button>
                    </div>
                </div>

                <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-100 dark:border-gray-800">
                    <button onClick={onClose} disabled={isSaving}
                        className="px-4 py-2 text-sm font-semibold rounded-xl border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">
                        Annuler
                    </button>
                    <button onClick={handleSave} disabled={isSaving}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-[#99334C] text-white hover:bg-[#7a283d] disabled:opacity-60">
                        {isSaving && <Loader2 className="w-4 h-4 animate-spin" />} Enregistrer
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ObjectivesDialog;
