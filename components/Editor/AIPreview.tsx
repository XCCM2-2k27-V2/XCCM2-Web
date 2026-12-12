"use client";

import React, { useEffect, useMemo } from "react";
import { Check, X, Sparkles, RefreshCw } from "lucide-react";
import { wordDiff } from "@/lib/editorContentUtils";

interface AIPreviewProps {
    original: string;
    proposed: string;
    onAccept: () => void;
    onReject: () => void;
    /** Demande une autre proposition pour la même sélection. */
    onRetry?: () => void;
    retrying?: boolean;
}

export function AIPreview({ original, proposed, onAccept, onReject, onRetry, retrying = false }: AIPreviewProps) {
    const tokens = useMemo(() => wordDiff(original, proposed), [original, proposed]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onReject();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onReject]);

    return (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-[#1a1a2e] text-gray-900 dark:text-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden border border-gray-200 dark:border-white/10">
                <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-200 dark:border-white/10 shrink-0">
                    <Sparkles className="w-5 h-5 text-[#99334C]" />
                    <div>
                        <h2 className="font-bold text-base">Proposition de l&apos;IA</h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            Vérifie le changement avant de l&apos;appliquer à ta sélection.
                        </p>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    <div>
                        <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
                            Changements
                        </p>
                        <div className="text-sm leading-relaxed bg-gray-100 dark:bg-gray-950 rounded-lg p-3 max-h-64 overflow-y-auto">
                            {tokens.map((tok, idx) => {
                                if (tok.type === "equal")
                                    return <span key={idx} className="text-gray-700 dark:text-gray-300">{tok.text} </span>;
                                if (tok.type === "added")
                                    return <span key={idx} className="bg-green-100 text-green-700 dark:bg-green-900/60 dark:text-green-300 rounded px-0.5">{tok.text} </span>;
                                return <span key={idx} className="bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300 line-through rounded px-0.5">{tok.text} </span>;
                            })}
                        </div>
                    </div>

                    <div>
                        <p className="text-xs font-semibold text-green-600 dark:text-green-400 uppercase tracking-wide mb-2">
                            Texte proposé
                        </p>
                        <p className="text-sm text-gray-800 dark:text-gray-200 bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900/30 rounded-lg p-3 whitespace-pre-wrap">
                            {proposed}
                        </p>
                    </div>
                </div>

                <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-200 dark:border-white/10 shrink-0">
                    <button
                        onClick={onReject}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
                    >
                        <X className="w-4 h-4" />
                        Refuser
                    </button>
                    {onRetry && (
                        <button
                            onClick={onRetry}
                            disabled={retrying}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-[#99334C]/40 text-[#99334C] dark:text-[#ff4d7d] hover:bg-[#99334C]/10 transition-colors disabled:opacity-50 disabled:cursor-wait"
                        >
                            <RefreshCw className={`w-4 h-4 ${retrying ? "animate-spin" : ""}`} />
                            Une autre proposition
                        </button>
                    )}
                    <button
                        onClick={onAccept}
                        disabled={retrying}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-[#99334C] hover:bg-[#7d2a3f] text-white transition-colors disabled:opacity-50"
                    >
                        <Check className="w-4 h-4" />
                        Accepter
                    </button>
                </div>
            </div>
        </div>
    );
}