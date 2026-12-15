"use client";

import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, RotateCcw, X, Coffee, Brain } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { create } from 'zustand';

export type Phase = 'work' | 'shortBreak' | 'longBreak';

export const PHASES: Record<Phase, { label: string; duration: number; color: string; bg: string; icon: React.ReactNode }> = {
    work:       { label: 'Travail',        duration: 25 * 60, color: '#99334C', bg: 'bg-[#99334C]', icon: <Brain size={12} /> },
    shortBreak: { label: 'Pause courte',   duration:  5 * 60, color: '#10b981', bg: 'bg-emerald-500', icon: <Coffee size={12} /> },
    longBreak:  { label: 'Pause longue',   duration: 15 * 60, color: '#3b82f6', bg: 'bg-blue-500',    icon: <Coffee size={12} /> },
};

/** Phase suivante : une pause longue toutes les 4 sessions de travail. */
export function nextPhase(phase: Phase, sessionsDone: number): Phase {
    if (phase !== 'work') return 'work';
    return sessionsDone > 0 && sessionsDone % 4 === 0 ? 'longBreak' : 'shortBreak';
}

interface PomodoroState {
    phase: Phase;
    /** Secondes restantes quand le minuteur est arrêté. */
    remaining: number;
    /** Fin prévue (ms) quand il tourne : le temps reste juste même fenêtre fermée. */
    endsAt: number | null;
    sessions: number;
    setPhase: (phase: Phase) => void;
    toggle: (now?: number) => void;
    reset: () => void;
    /** Passe à la phase suivante si le temps est écoulé. Renvoie true si c'est le cas. */
    tick: (now?: number) => boolean;
}

/**
 * Minuteur partagé : il continue quand on ferme sa fenêtre ou qu'on passe
 * à la carte mentale (la barre d'outils est alors démontée).
 */
export const usePomodoroStore = create<PomodoroState>((set, get) => ({
    phase: 'work',
    remaining: PHASES.work.duration,
    endsAt: null,
    sessions: 0,
    setPhase: (phase) => set({ phase, remaining: PHASES[phase].duration, endsAt: null }),
    toggle: (now = Date.now()) => {
        const { endsAt, remaining } = get();
        if (endsAt) set({ endsAt: null, remaining: Math.max(0, Math.ceil((endsAt - now) / 1000)) });
        else set({ endsAt: now + remaining * 1000 });
    },
    reset: () => set((s) => ({ remaining: PHASES[s.phase].duration, endsAt: null })),
    tick: (now = Date.now()) => {
        const { endsAt, phase, sessions } = get();
        if (!endsAt || now < endsAt) return false;
        const done = phase === 'work' ? sessions + 1 : sessions;
        const next = nextPhase(phase, done);
        set({ phase: next, sessions: done, remaining: PHASES[next].duration, endsAt: null });
        return true;
    },
}));

/** Secondes restantes, recalculées chaque seconde quand le minuteur tourne. */
export function usePomodoroRemaining(): { remaining: number; running: boolean } {
    const { endsAt, remaining, tick } = usePomodoroStore();
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!endsAt) return;
        const id = setInterval(() => {
            const t = Date.now();
            if (tick(t)) beep();
            setNow(t);
        }, 1000);
        return () => clearInterval(id);
    }, [endsAt, tick]);
    if (!endsAt) return { remaining, running: false };
    return { remaining: Math.max(0, Math.ceil((endsAt - now) / 1000)), running: true };
}

export const formatClock = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

function beep() {
    try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        osc.connect(ctx.destination);
        osc.frequency.value = 880;
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
    } catch {}
}

interface PomodoroTimerProps {
    open: boolean;
    /** Élément sous lequel afficher la fenêtre (le bouton de la barre d'outils). */
    anchor: HTMLElement | null;
    onClose: () => void;
}

/**
 * Fenêtre du minuteur, affichée par-dessus la page (portail) : la barre
 * d'outils défile horizontalement et couperait une fenêtre positionnée dedans.
 */
export const PomodoroTimer: React.FC<PomodoroTimerProps> = ({ open, anchor, onClose }) => {
    const { phase, sessions, setPhase, toggle, reset } = usePomodoroStore();
    const { remaining, running } = usePomodoroRemaining();
    const cfg = PHASES[phase];
    const [pos, setPos] = useState<{ top: number; right: number } | null>(null);

    useLayoutEffect(() => {
        if (!open || !anchor) return;
        const place = () => {
            const r = anchor.getBoundingClientRect();
            setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
        };
        place();
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, [open, anchor]);

    // Échap ferme la fenêtre (le minuteur continue)
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (typeof document === 'undefined') return null;
    const progress = 1 - remaining / cfg.duration;
    const circumference = 2 * Math.PI * 28;

    return createPortal(
        <AnimatePresence>
            {open && pos && (
                <motion.div
                    role="dialog"
                    aria-label="Minuteur Pomodoro"
                    initial={{ opacity: 0, scale: 0.9, y: -10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -10 }}
                    transition={{ duration: 0.15 }}
                    style={{ position: 'fixed', top: pos.top, right: pos.right }}
                    className="z-[200] bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 p-4 w-56 select-none"
                >
                    <button onClick={onClose} aria-label="Fermer (le minuteur continue)" className="absolute top-2 right-2 p-1 text-gray-300 hover:text-gray-500 rounded transition-colors">
                        <X size={14} />
                    </button>

                    {/* Choix de la phase */}
                    <div className="flex gap-1 mb-3 mr-5">
                        {(Object.keys(PHASES) as Phase[]).map(p => (
                            <button
                                key={p}
                                onClick={() => setPhase(p)}
                                aria-pressed={phase === p}
                                className={`flex-1 text-[9px] font-bold uppercase px-1 py-1 rounded transition-colors ${phase === p ? `${PHASES[p].bg} text-white` : 'text-gray-400 hover:bg-gray-100'}`}
                            >
                                {p === 'work' ? 'Travail' : p === 'shortBreak' ? 'Courte' : 'Longue'}
                            </button>
                        ))}
                    </div>

                    {/* Anneau */}
                    <div className="flex flex-col items-center gap-2 my-2">
                        <div className="relative w-20 h-20">
                            <svg className="w-full h-full -rotate-90" viewBox="0 0 64 64">
                                <circle cx="32" cy="32" r="28" fill="none" stroke="#f3f4f6" strokeWidth="5" />
                                <circle
                                    cx="32" cy="32" r="28"
                                    fill="none"
                                    stroke={cfg.color}
                                    strokeWidth="5"
                                    strokeLinecap="round"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={circumference * (1 - progress)}
                                    className="transition-all duration-1000"
                                />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-xl font-bold text-gray-800 dark:text-gray-100 tabular-nums leading-none">{formatClock(remaining)}</span>
                                <span className="text-[9px] text-gray-400 font-medium mt-0.5">{cfg.label}</span>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                onClick={reset}
                                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                                title="Réinitialiser"
                            >
                                <RotateCcw size={14} />
                            </button>
                            <button
                                onClick={() => toggle()}
                                className="flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-white transition-colors"
                                style={{ backgroundColor: cfg.color }}
                            >
                                {running ? <Pause size={13} /> : <Play size={13} />}
                                {running ? 'Pause' : 'Démarrer'}
                            </button>
                        </div>
                    </div>

                    {/* Sessions */}
                    <div className="flex items-center justify-center gap-1.5 mt-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                        {[0, 1, 2, 3].map(i => (
                            <div key={i} className={`w-2 h-2 rounded-full transition-colors ${i < sessions % 4 ? 'bg-[#99334C]' : 'bg-gray-200'}`} />
                        ))}
                        <span className="text-[10px] text-gray-400 ml-1">{sessions} session{sessions !== 1 ? 's' : ''}</span>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body,
    );
};
