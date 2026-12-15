'use client';

import React, { Component, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface Props {
    children: ReactNode;
    /** Optional custom fallback UI */
    fallback?: ReactNode;
    /** If true, only a small inline error chip is shown instead of full-screen */
    inline?: boolean;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

/**
 * Variante compacte (une seule ligne) de l'écran d'erreur.
 * Une classe React ne peut pas utiliser de hook : les textes traduits sont rendus par
 * ces composants fonction, montés uniquement quand une erreur a été interceptée.
 */
function InlineFallback({ onRetry }: { onRetry: () => void }) {
    const t = useTranslations('shared.errorBoundary');
    return (
        <div
            role="alert"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm"
        >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('inline')}</span>
            <button
                type="button"
                onClick={onRetry}
                className="ml-1 underline hover:no-underline font-medium"
            >
                {t('retry')}
            </button>
        </div>
    );
}

/** Écran d'erreur complet : titre, explication, détail technique (dev seulement) et actions. */
function FullFallback({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
    const t = useTranslations('shared.errorBoundary');
    return (
        <div role="alert" className="min-h-[300px] flex items-center justify-center p-8">
            <div className="max-w-md w-full text-center">
                <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <AlertTriangle className="w-8 h-8 text-red-500" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
                    {t('fullTitle')}
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                    {t('fullText')}
                </p>
                {process.env.NODE_ENV === 'development' && error && (
                    <pre className="text-left text-xs bg-gray-100 dark:bg-gray-800 rounded-lg p-4 mb-6 overflow-auto max-h-40 text-red-600">
                        {error.message}
                    </pre>
                )}
                <div className="flex gap-3 justify-center">
                    <button
                        type="button"
                        onClick={onRetry}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#99334C] text-white font-semibold hover:bg-[#7a283d] transition-all"
                    >
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        {t('retry')}
                    </button>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 transition-all"
                    >
                        {t('reload')}
                    </button>
                </div>
            </div>
        </div>
    );
}

export class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('[ErrorBoundary] Uncaught error:', error, info.componentStack);
    }

    private reset = () => {
        this.setState({ hasError: false, error: null });
    };

    render() {
        if (!this.state.hasError) return this.props.children;
        if (this.props.fallback) return this.props.fallback;

        if (this.props.inline) return <InlineFallback onRetry={this.reset} />;

        return <FullFallback error={this.state.error} onRetry={this.reset} />;
    }
}

export default ErrorBoundary;
