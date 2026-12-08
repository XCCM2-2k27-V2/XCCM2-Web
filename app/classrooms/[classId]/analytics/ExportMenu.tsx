'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download, ChevronDown } from 'lucide-react';

/** Menu « Exporter (CSV) » : une entrée par tableau exportable. */
export const ExportMenu = ({ items }: { items: { label: string; onSelect: () => void }[] }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent | KeyboardEvent) => {
            if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', close);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', close);
        };
    }, [open]);

    return (
        <div ref={ref} className="relative">
            <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-white/20 text-white text-sm font-semibold hover:bg-white/10 transition-colors">
                <Download className="w-4 h-4" /> Exporter (CSV) <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {open && (
                <div role="menu" className="absolute left-0 lg:left-auto lg:right-0 mt-2 w-56 max-w-[calc(100vw-2rem)] z-30 rounded-xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-xl py-1">
                    {items.map((item) => (
                        <button key={item.label} type="button" role="menuitem"
                            onClick={() => { item.onSelect(); setOpen(false); }}
                            className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800">
                            {item.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
