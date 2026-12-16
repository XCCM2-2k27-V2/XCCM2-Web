import { getAuthHeaders } from "@/lib/apiHelper";
import { API_ROUTES } from "@/lib/routes";

export interface RevisionAuthor {
    user_id: string;
    firstname: string;
    lastname: string;
    profile_picture: string | null;
}

export interface GranuleRevision {
    id: string;
    content_before: string;
    content_after: string;
    created_at: string;
    author: RevisionAuthor;
}

export interface BlameEntry {
    author: RevisionAuthor;
    modified_at: string;
}

export type BlameMap = Record<string, BlameEntry>;

// Base locale conservée : chaîne vide par défaut (appel relatif), contrairement à API_BASE_URL de '@/lib/routes'.
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

export const granuleRevisionService = {
    async getRevisions(prName: string, notionId: string): Promise<GranuleRevision[]> {
        const res = await fetch(
            `${API_BASE}${API_ROUTES.projects.granuleRevisions(prName, notionId)}`,
            { headers: getAuthHeaders() }
        );
        if (!res.ok) throw new Error("Impossible de charger l'historique");
        const json = await res.json();
        return json.data.revisions as GranuleRevision[];
    },

    async getBlame(prName: string): Promise<BlameMap> {
        const res = await fetch(
            `${API_BASE}${API_ROUTES.projects.blame(prName)}`,
            { headers: getAuthHeaders() }
        );
        if (!res.ok) return {};
        const json = await res.json();
        return (json.data.blame ?? {}) as BlameMap;
    },
};
