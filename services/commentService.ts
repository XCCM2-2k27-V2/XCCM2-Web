// services/commentService.ts

import { authenticatedFetch, getAuthToken } from '@/lib/apiHelper';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

export interface Comment {
    comment_id: string;
    content: string;
    status: 'OPEN' | 'RESOLVED';
    parent_comment_id?: string | null;
    granule_type?: 'part' | 'chapter' | 'paragraph' | 'notion' | null;
    granule_id?: string | null;
    anchor_text?: string | null;
    anchor_start?: number | null;
    anchor_end?: number | null;
    mentions?: string[];
    replies?: Comment[];
    created_at: string;
    updated_at?: string;
    author_id: string;
    author: {
        user_id: string;
        firstname: string;
        lastname: string;
        email: string;
    };
}

export interface CommentFilters {
    status?: 'all' | 'open' | 'resolved';
    granule_type?: 'part' | 'chapter' | 'paragraph' | 'notion';
    granule_id?: string;
}

export interface AddCommentPayload {
    content: string;
    parent_comment_id?: string;
    granule_type?: 'part' | 'chapter' | 'paragraph' | 'notion';
    granule_id?: string;
    anchor_text?: string;
    anchor_start?: number;
    anchor_end?: number;
    mentions?: string[];
}

class CommentService {
    async getComments(projectName: string, filters: CommentFilters = {}): Promise<{ comments: Comment[]; role?: string }> {
        if (!getAuthToken()) throw new Error('Non authentifié');

        const search = new URLSearchParams();
        if (filters.status) search.set('status', filters.status);
        if (filters.granule_type && filters.granule_id) {
            search.set('granule_type', filters.granule_type);
            search.set('granule_id', filters.granule_id);
        }

        const response = await authenticatedFetch(
            `${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/comments${search.toString() ? `?${search.toString()}` : ''}`
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`Erreur récupération commentaires (${response.status})${text ? ': ' + text : ''}`);
        }

        const result = await response.json();
        return {
            comments: result.data?.comments ?? [],
            role: result.data?.role,
        };
    }

    async addComment(projectName: string, payload: AddCommentPayload): Promise<Comment> {
        if (!getAuthToken()) throw new Error('Non authentifié');

        const response = await authenticatedFetch(
            `${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/comments`,
            {
                method: 'POST',
                body: JSON.stringify(payload),
            }
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`Erreur ajout commentaire (${response.status})${text ? ': ' + text : ''}`);
        }

        const result = await response.json();
        return result.data.comment;
    }

    async updateComment(
        projectName: string,
        commentId: string,
        payload: { content?: string; status?: 'OPEN' | 'RESOLVED'; mentions?: string[] }
    ): Promise<Comment> {
        if (!getAuthToken()) throw new Error('Non authentifié');

        const response = await authenticatedFetch(
            `${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/comments/${commentId}`,
            {
                method: 'PATCH',
                body: JSON.stringify(payload),
            }
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`Erreur mise à jour commentaire (${response.status})${text ? ': ' + text : ''}`);
        }

        const result = await response.json();
        return result.data.comment;
    }

    async deleteComment(projectName: string, commentId: string): Promise<void> {
        if (!getAuthToken()) throw new Error('Non authentifié');

        const response = await authenticatedFetch(
            `${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/comments/${commentId}`,
            { method: 'DELETE' }
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`Erreur suppression commentaire (${response.status})${text ? ': ' + text : ''}`);
        }
    }
}

export const commentService = new CommentService();
