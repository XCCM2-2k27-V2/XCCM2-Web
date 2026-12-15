"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MoreHorizontal, Sparkles } from 'lucide-react';

export type AIStyle = 'simple' | 'formal' | 'summary' | 'detailed' | 'correct' | 'english' | 'example';

export const AI_ACTIONS: ReadonlyArray<readonly [AIStyle, string]> = [
    ['simple', 'Simplifier'],
    ['formal', 'Reformuler'],
    ['detailed', 'Développer'],
    ['summary', 'Résumer'],
    ['correct', 'Corriger'],
    ['english', 'Traduire (EN)'],
    ['example', 'Exemple'],
];

/** Hauteur du menu ouvert (titre, 7 actions et message éventuel), pour choisir le côté où l'ouvrir. */
const MENU_HEIGHT = 340;

interface AIActionsMenuProps {
    onAction: (style: AIStyle) => void;
    busy?: boolean;
    /** Si défini, les actions sont désactivées et ce texte explique pourquoi. */
    disabledReason?: string;
}

/** Bouton « ⋯ » de la barre de sélection : ouvre la liste verticale des actions IA. */
export const AIActionsMenu: React.FC<AIActionsMenuProps> = ({ onAction, busy = false, disabledReason }) => {
    const [open, setOpen] = useState(false);
    const [openUp, setOpenUp] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const focusMenu = useRef(false);

    useEffect(() => {
        if (!open) return;
        if (focusMenu.current) {
            (menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? menuRef.current)?.focus();
        }
        const onPointer = (e: MouseEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const onEscape = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            setOpen(false);
            if (focusMenu.current) triggerRef.current?.focus();
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onEscape);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onEscape);
        };
    }, [open]);

    const toggle = (e: React.MouseEvent) => {
        // detail = 0 : ouverture au clavier. À la souris, le focus reste dans l'éditeur.
        focusMenu.current = e.detail === 0;
        // Vers le haut si la place le permet, pour ne pas cacher le texte sélectionné
        setOpenUp((triggerRef.current?.getBoundingClientRect().top ?? 0) > MENU_HEIGHT);
        setOpen((v) => !v);
    };

    const onMenuKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Tab') return setOpen(false);
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
        if (!items.length) return;
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = {
            ArrowDown: (i + 1) % items.length,
            ArrowUp: (i <= 0 ? items.length : i) - 1,
            Home: 0,
            End: items.length - 1,
        }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        items[next].focus();
    };

    return (
        // preventDefault : un clic dans le menu ne doit pas faire perdre la sélection de l'éditeur
        <div ref={rootRef} className="relative flex" onMouseDown={(e) => e.preventDefault()}>
            <button
                ref={triggerRef}
                type="button"
                onClick={toggle}
                disabled={busy}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label="Actions IA"
                title={busy ? "L'IA prépare une proposition…" : 'Actions IA'}
                className={`p-2 rounded-full transition-colors text-[#99334C] dark:text-[#ff4d7d] disabled:cursor-wait ${open ? 'bg-[#99334C]/15' : 'hover:bg-[#99334C]/10'}`}
            >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <MoreHorizontal size={16} />}
            </button>

            {open && !busy && (
                <div
                    ref={menuRef}
                    role="menu"
                    aria-label="Actions IA"
                    tabIndex={-1}
                    onKeyDown={onMenuKeyDown}
                    className={`absolute right-0 w-52 p-1.5 rounded-xl outline-none bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl ${openUp ? 'bottom-full mb-2' : 'top-full mt-2'}`}
                >
                    <div className="px-3 py-1.5 flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
                        <Sparkles size={12} />Avec l&apos;IA
                    </div>
                    {disabledReason && (
                        <p className="px-3 pb-2 text-xs text-gray-600 dark:text-gray-300">{disabledReason}</p>
                    )}
                    {AI_ACTIONS.map(([style, label]) => (
                        <button
                            key={style}
                            type="button"
                            role="menuitem"
                            disabled={!!disabledReason}
                            title={disabledReason}
                            onClick={() => {
                                setOpen(false);
                                onAction(style);
                            }}
                            className="block w-full px-3 py-2 text-left text-sm rounded-lg text-gray-700 dark:text-gray-200 enabled:hover:bg-[#99334C]/10 enabled:hover:text-[#99334C] dark:enabled:hover:text-[#ff4d7d] focus-visible:outline-none focus-visible:bg-[#99334C]/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
