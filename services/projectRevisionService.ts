// services/projectRevisionService.ts — Module 8 : versions de projet

import { authenticatedFetch, getAuthToken } from '@/lib/apiHelper';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

export interface ProjectRevisionSummary {
    id: string;
    label: string | null;
    created_at: string;
    creator?: { firstname: string; lastname: string };
}

export interface SnapshotNotion {
    notion_id: string;
    notion_name: string;
    notion_number: number;
    notion_content: string;
}
export interface SnapshotParagraph {
    para_id: string;
    para_name: string;
    para_number: number;
    para_intro?: string | null;
    notions: SnapshotNotion[];
}
export interface SnapshotChapter {
    chapter_id: string;
    chapter_title: string;
    chapter_number: number;
    chapter_intro?: string | null;
    paragraphs: SnapshotParagraph[];
}
export interface SnapshotPart {
    part_id: string;
    part_title: string;
    part_number: number;
    part_intro?: string | null;
    chapters: SnapshotChapter[];
}
export interface ProjectSnapshot {
    project: Record<string, unknown>;
    structure: SnapshotPart[];
}

export interface RevisionListResult {
    revisions: ProjectRevisionSummary[];
    max: number;
    retention_days: number | null;
    role?: 'OWNER' | 'EDITOR' | 'COMMENTATOR' | 'VIEWER';
}

function base(projectName: string) {
    return `${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/revisions`;
}

async function call<T>(url: string, options: RequestInit, errorLabel: string): Promise<T> {
    if (!getAuthToken()) throw new Error('Non authentifié');
    const response = await authenticatedFetch(url, options);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(result?.message || `${errorLabel} (${response.status})`);
    }
    return result.data as T;
}

export const projectRevisionService = {
    list(projectName: string) {
        return call<RevisionListResult>(base(projectName), {}, 'Erreur chargement des versions');
    },

    async create(projectName: string, label?: string) {
        const data = await call<{ revision: ProjectRevisionSummary }>(
            base(projectName),
            { method: 'POST', body: JSON.stringify(label ? { label } : {}) },
            'Erreur création de version'
        );
        return data.revision;
    },

    async get(projectName: string, revisionId: string) {
        const data = await call<{ revision: ProjectRevisionSummary & { snapshot: ProjectSnapshot } }>(
            `${base(projectName)}/${revisionId}`,
            {},
            'Erreur chargement de la version'
        );
        return data.revision;
    },

    async rename(projectName: string, revisionId: string, label: string | null) {
        const data = await call<{ revision: ProjectRevisionSummary }>(
            `${base(projectName)}/${revisionId}`,
            { method: 'PATCH', body: JSON.stringify({ label }) },
            'Erreur renommage de la version'
        );
        return data.revision;
    },

    remove(projectName: string, revisionId: string) {
        return call<unknown>(`${base(projectName)}/${revisionId}`, { method: 'DELETE' }, 'Erreur suppression de la version');
    },

    restore(projectName: string, revisionId: string) {
        return call<{ backup_revision_id?: string }>(
            `${base(projectName)}/${revisionId}/restore`,
            { method: 'POST' },
            'Erreur restauration de la version'
        );
    },

    updateSettings(projectName: string, settings: { max_revisions?: number | null; revision_retention_days?: number | null }) {
        return call<{ max: number; retention_days: number | null }>(
            base(projectName),
            { method: 'PATCH', body: JSON.stringify(settings) },
            'Erreur mise à jour de la conservation'
        );
    },
};

// ── Comparaison de deux versions ────────────────────────────────────────────

export type GranuleKind = 'part' | 'chapter' | 'paragraph' | 'notion';

export interface FlatGranule {
    id: string;
    kind: GranuleKind;
    title: string;
    path: string;
    content: string;
}

export interface GranuleChange {
    id: string;
    kind: GranuleKind;
    status: 'added' | 'removed' | 'modified' | 'renamed';
    path: string;
    titleBefore?: string;
    titleAfter?: string;
    contentBefore: string;
    contentAfter: string;
}

/** Aplati l'arbre d'un snapshot (ou de la structure courante de l'éditeur). */
export function flattenStructure(structure: SnapshotPart[]): Map<string, FlatGranule> {
    const map = new Map<string, FlatGranule>();
    for (const part of structure || []) {
        const partPath = part.part_title;
        map.set(part.part_id, { id: part.part_id, kind: 'part', title: part.part_title, path: partPath, content: part.part_intro || '' });
        for (const chapter of part.chapters || []) {
            const chapterPath = `${partPath} › ${chapter.chapter_title}`;
            map.set(chapter.chapter_id, { id: chapter.chapter_id, kind: 'chapter', title: chapter.chapter_title, path: chapterPath, content: chapter.chapter_intro || '' });
            for (const para of chapter.paragraphs || []) {
                const paraPath = `${chapterPath} › ${para.para_name}`;
                map.set(para.para_id, { id: para.para_id, kind: 'paragraph', title: para.para_name, path: paraPath, content: para.para_intro || '' });
                for (const notion of para.notions || []) {
                    map.set(notion.notion_id, {
                        id: notion.notion_id,
                        kind: 'notion',
                        title: notion.notion_name,
                        path: `${paraPath} › ${notion.notion_name}`,
                        content: notion.notion_content || '',
                    });
                }
            }
        }
    }
    return map;
}

/** Liste les granules ajoutés, supprimés, renommés ou modifiés entre deux versions. */
export function compareStructures(before: SnapshotPart[], after: SnapshotPart[]): GranuleChange[] {
    const a = flattenStructure(before);
    const b = flattenStructure(after);

    // Une restauration recrée les granules avec de nouveaux identifiants : un granule
    // sans correspondant par identifiant est rapproché d'un granule de même type et même chemin.
    const pairs = new Map<string, string>(); // id après → id avant
    const unmatchedBefore = new Map<string, string>(); // "type|chemin" → id avant
    for (const [id, item] of a) {
        if (b.has(id)) pairs.set(id, id);
        else unmatchedBefore.set(`${item.kind}|${item.path}`, id);
    }
    for (const [id, item] of b) {
        if (pairs.has(id)) continue;
        const key = `${item.kind}|${item.path}`;
        const oldId = unmatchedBefore.get(key);
        if (oldId) {
            pairs.set(id, oldId);
            unmatchedBefore.delete(key);
        }
    }
    const pairedBefore = new Set(pairs.values());

    const changes: GranuleChange[] = [];
    for (const [id, item] of b) {
        const oldId = pairs.get(id);
        const old = oldId ? a.get(oldId) : undefined;
        if (!old) {
            changes.push({ id, kind: item.kind, status: 'added', path: item.path, titleAfter: item.title, contentBefore: '', contentAfter: item.content });
        } else if (old.content !== item.content) {
            changes.push({ id, kind: item.kind, status: 'modified', path: item.path, titleBefore: old.title, titleAfter: item.title, contentBefore: old.content, contentAfter: item.content });
        } else if (old.title !== item.title) {
            changes.push({ id, kind: item.kind, status: 'renamed', path: item.path, titleBefore: old.title, titleAfter: item.title, contentBefore: old.content, contentAfter: item.content });
        }
    }
    for (const [id, item] of a) {
        if (!pairedBefore.has(id)) {
            changes.push({ id, kind: item.kind, status: 'removed', path: item.path, titleBefore: item.title, contentBefore: item.content, contentAfter: '' });
        }
    }
    return changes;
}

/** État actuel du projet, lu en base (plus fiable que la structure gardée en mémoire par l'éditeur). */
export async function fetchCurrentStructure(projectName: string): Promise<SnapshotPart[]> {
    if (!getAuthToken()) throw new Error('Non authentifié');
    const response = await authenticatedFetch(`${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/structure`, {});
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result?.message || `Erreur chargement du projet (${response.status})`);
    const data = result.data;
    return (Array.isArray(data) ? data : data?.structure || data?.parts || []) as SnapshotPart[];
}
