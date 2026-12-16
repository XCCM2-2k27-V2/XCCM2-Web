"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { useTranslations } from "next-intl";

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

/**
 * Écran d'erreur par défaut.
 * Une classe React ne peut pas utiliser de hook : le texte traduit est donc rendu
 * par ce petit composant fonction, monté uniquement quand une erreur est interceptée.
 */
function DefaultFallback({ onRetry }: { onRetry: () => void }) {
    const t = useTranslations("shared.errorBoundary");
    return (
        <div role="alert" style={{ padding: "2rem", textAlign: "center" }}>
            <h2>{t("title")}</h2>
            <p style={{ color: "#666" }}>{t("hint")}</p>
            <button type="button" onClick={onRetry}>
                {t("retry")}
            </button>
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

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("[ErrorBoundary]", error, info.componentStack);
    }

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) return this.props.fallback;
            return <DefaultFallback onRetry={() => this.setState({ hasError: false, error: null })} />;
        }
        return this.props.children;
    }
}

export default ErrorBoundary;
