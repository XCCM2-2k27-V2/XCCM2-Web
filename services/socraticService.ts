import { authService } from './authService';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface SuggestedGranule {
    type: 'part' | 'chapter' | 'paragraph' | 'notion';
    title: string;
    description: string;
    rationale: string;
}

export interface SocraticAuditResult {
    clarityScore: number;
    bloomLevel: string;
    engagementScore: number;
    suggestions: string[];
    recommendedBlocks: string[];
    improvedContent?: string;
    suggestedGranules?: SuggestedGranule[];
}

export interface AuditContext {
    projectName?: string;
    partTitle?: string;
    chapterTitle?: string;
    paraName?: string;
    notionName?: string;
}

/** Passage du cours utilisé pour répondre (en-tête X-Sources ou champ `sources` du JSON) */
export interface ChatSource {
    notionName: string;
    paraName: string;
}

export interface SendMessageOptions {
    onChunk: (fullText: string) => void;
    signal?: AbortSignal;
}

export interface SendMessageResult {
    sources: ChatSource[];
    refused: boolean;
}

/** Lit l'en-tête X-Sources ; un en-tête absent ou illisible donne une liste vide. */
export function parseSourcesHeader(headers: Headers): ChatSource[] {
    try {
        const raw = headers.get('X-Sources');
        if (!raw) return [];
        const parsed = JSON.parse(decodeURIComponent(raw));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export const socraticService = {
    auditContent: async (content: string, context?: AuditContext): Promise<SocraticAuditResult> => {
        const token = authService.getAuthToken();
        if (!token) throw new Error('Non authentifié');

        const res = await fetch(`${API_URL}/api/ai/audit`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ content, context })
        });

        if (!res.ok) {
            let errorData;
            try {
                errorData = await res.json();
            } catch {
                const textBody = await res.text();
                throw new Error(`Erreur HTTP ${res.status}: ${textBody.substring(0, 50)}...`);
            }
            throw new Error(errorData.message || `Erreur lors de l'audit pédagogique (${res.status})`);
        }

        const data = await res.json();
        return data.data;
    },

    /** Chat socratique en flux : appelle onChunk avec le texte cumulé, renvoie sources et refus. */
    sendMessage: async (
        messages: { role: string; content: string }[],
        context: Record<string, unknown>,
        { onChunk, signal }: SendMessageOptions
    ): Promise<SendMessageResult> => {
        const token = authService.getAuthToken();
        if (!token) throw new Error('Non authentifié');

        const res = await fetch(`${API_URL}/api/ai/socratic`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ messages, context }),
            signal,
        });

        if (!res.ok) {
            const errorData = await res.json().catch(() => null);
            throw new Error(errorData?.error || `Erreur serveur (${res.status})`);
        }

        const sources = parseSourcesHeader(res.headers);
        const refused = res.headers.get('X-Refused') === '1';

        if (res.body) {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let full = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                full += decoder.decode(value, { stream: true });
                onChunk(full);
            }
        }
        return { sources, refused };
    }
};