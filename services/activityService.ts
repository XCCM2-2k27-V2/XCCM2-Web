// services/activityService.ts — Module 8 : journal d'activité du projet (qui a fait quoi)

import { authenticatedFetch, getAuthToken } from '@/lib/apiHelper';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

export interface ActivityUser {
  user_id: string;
  firstname: string;
  lastname: string;
  profile_picture?: string | null;
}

export type ActivityType = 'notion_edit' | 'version' | 'comment' | 'member_joined';

export interface ActivityGranule {
  type: 'part' | 'chapter' | 'paragraph' | 'notion' | string;
  id: string;
  name: string;
  path: string;
}

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  at: string;
  author: ActivityUser | null;
  granule?: ActivityGranule | null;
  // notion_edit
  revision_id?: string;
  added?: number;
  removed?: number;
  addedPreview?: string;
  removedPreview?: string;
  // version
  version?: { id: string; label: string | null };
  // comment
  comment?: { id: string; excerpt: string; status: 'OPEN' | 'RESOLVED'; is_reply: boolean; anchor_text?: string | null };
  // member_joined
  role?: 'EDITOR' | 'COMMENTATOR' | 'VIEWER';
}

export interface ActivityContributor extends ActivityUser {
  role: 'OWNER' | 'EDITOR' | 'COMMENTATOR' | 'VIEWER';
}

export interface ActivityQuery {
  from?: string;
  to?: string;
  author?: string;
  type?: ActivityType;
  limit?: number;
}

export const activityService = {
  async list(projectName: string, query: ActivityQuery = {}): Promise<{ events: ActivityEvent[]; contributors: ActivityContributor[] }> {
    if (!getAuthToken()) throw new Error('Non authentifié');
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    const qs = params.toString();
    const response = await authenticatedFetch(
      `${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/activity${qs ? `?${qs}` : ''}`,
      {}
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result?.message || `Erreur chargement de l'activité (${response.status})`);
    return result.data;
  },
};

/** Regroupe les modifications de notions par auteur : { notion_id → [{ author, edits, added, removed }] }. */
export function editorsByNotion(events: ActivityEvent[]) {
  const map = new Map<string, Map<string, { author: ActivityUser; edits: number; added: number; removed: number; lastAt: string }>>();
  for (const e of events) {
    if (e.type !== 'notion_edit' || !e.granule?.id || !e.author) continue;
    const perNotion = map.get(e.granule.id) ?? new Map();
    const entry = perNotion.get(e.author.user_id) ?? { author: e.author, edits: 0, added: 0, removed: 0, lastAt: e.at };
    entry.edits++;
    entry.added += e.added ?? 0;
    entry.removed += e.removed ?? 0;
    if (e.at > entry.lastAt) entry.lastAt = e.at;
    perNotion.set(e.author.user_id, entry);
    map.set(e.granule.id, perNotion);
  }
  return map;
}
