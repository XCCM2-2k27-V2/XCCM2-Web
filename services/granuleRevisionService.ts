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

/** Une personne qui a modifié un contenu après sa création. */
export interface Contributor {
    author: RevisionAuthor;
    /** Nombre de modifications enregistrées */
    edits: number;
    last_modified_at: string;
}

export interface BlameEntry {
    /** Dernier éditeur (null si la notion n'a jamais été modifiée depuis sa création) */
    author: RevisionAuthor | null;
    modified_at: string | null;
    /** Créateur de la notion */
    created_by?: RevisionAuthor | null;
    /** Toutes les personnes qui ont modifié la notion, de la plus récente à la plus ancienne */
    contributors?: Contributor[];
}

export type BlameMap = Record<string, BlameEntry>;

/** Auteur initial du cours et personnes qui l'ont modifié ensuite. */
export interface CourseAuthorship {
    original_author: RevisionAuthor | null;
    /** Nom d'auteur saisi dans les informations du cours */
    author_label: string | null;
    created_at: string | null;
    contributors: Contributor[];
}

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

    /** Historique complet d'une notion + son auteur d'origine (pour « Qui a fait quoi »). */
    async getHistory(prName: string, notionId: string): Promise<{ revisions: GranuleRevision[]; creator: RevisionAuthor | null }> {
        const res = await fetch(
            `${API_BASE}${API_ROUTES.projects.granuleRevisions(prName, notionId)}`,
            { headers: getAuthHeaders() }
        );
        if (!res.ok) throw new Error("Impossible de charger l'historique");
        const json = await res.json();
        return { revisions: (json.data.revisions ?? []) as GranuleRevision[], creator: (json.data.creator ?? null) as RevisionAuthor | null };
    },

    async getBlame(prName: string): Promise<BlameMap> {
        return (await this.getAuthorship(prName)).blame;
    },

    /** « Qui a fait quoi » : par notion (créateur, éditeurs) et pour tout le cours. */
    async getAuthorship(prName: string): Promise<{ blame: BlameMap; course: CourseAuthorship | null }> {
        const res = await fetch(
            `${API_BASE}${API_ROUTES.projects.blame(prName)}`,
            { headers: getAuthHeaders() }
        );
        if (!res.ok) return { blame: {}, course: null };
        const json = await res.json();
        return {
            blame: (json.data?.blame ?? {}) as BlameMap,
            course: (json.data?.project ?? null) as CourseAuthorship | null,
        };
    },
};
