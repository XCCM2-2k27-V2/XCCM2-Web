// services/documentService.ts
import { authenticatedFetch } from '@/lib/apiHelper';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

export interface Document {
  doc_id: string;
  doc_name: string;
  url_content: string;
  pages: number;
  doc_size: number;
  published_at: string;
  consult: number;
  downloaded: number;
  pr_source?: string;
  author?: string;
  category?: string;
  level?: string;
  description?: string;
  tags?: string[];
  cover_image?: string | null;
  likes?: number;
  isLiked?: boolean;
}

// Types pour le document avec structure complete
export interface DocumentWithStructure {
  document: Document;
  project: {
    pr_id: string;
    pr_name: string;
    description?: string;
    category?: string;
    level?: string;
    author?: string;
    language?: string;
    tags?: string[];
    styles?: Record<string, unknown>;
  };
  structure: Part[];
}

export interface Part {
  part_id: string;
  part_title: string;
  part_number: number;
  part_intro?: string;
  /** Objectifs d'apprentissage de la partie (P6) */
  objectives?: { id: string; label: string }[];
  chapters: Chapter[];
}

export interface Chapter {
  chapter_id: string;
  chapter_title: string;
  chapter_number: number;
  /** Objectifs d'apprentissage du chapitre (P6) */
  objectives?: { id: string; label: string }[];
  paragraphs: Paragraph[];
}

export interface Paragraph {
  para_id: string;
  para_name: string;
  para_number: number;
  notions: Notion[];
}

export interface Notion {
  notion_id: string;
  notion_name: string;
  notion_number: number;
  notion_content: string;
}

class DocumentService {
  async getPublishedDocuments(page: number = 1, limit: number = 20): Promise<{ documents: Document[], hasMore: boolean }> {
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}/api/documents?page=${page}&limit=${limit}`,
        {
          method: 'GET'
        }
      );

      if (!response.ok) {
        throw new Error('Erreur recuperation documents');
      }

      const result = await response.json();
      // API may return { data: { documents: [...], hasMore } } or { data: [...] }
      const raw = result.data?.documents ?? (Array.isArray(result.data) ? result.data : null) ?? [];
      return {
        documents: Array.isArray(raw) ? raw : [],
        hasMore: result.data?.hasMore ?? false,
      };
    } catch (error) {
      console.error('getPublishedDocuments error:', error);
      throw error;
    }
  }

  async getDocumentById(docId: string): Promise<DocumentWithStructure> {
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}/api/documents/${docId}`,
        {
          method: 'GET'
        }
      );

      if (!response.ok) {
        throw new Error('Document non trouve');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('getDocumentById error:', error);
      throw error;
    }
  }

  async downloadDocument(docId: string): Promise<{ url: string; doc_name: string }> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/documents/${docId}/download`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          }
        }
      );

      if (!response.ok) {
        throw new Error('Erreur lors du telechargement');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('downloadDocument error:', error);
      throw error;
    }
  }

  async toggleLike(docId: string): Promise<{ likes: number, isLiked: boolean }> {
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}/api/documents/${docId}/like`,
        {
          method: 'POST'
        }
      );

      if (!response.ok) {
        throw new Error('Erreur lors du like');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('toggleLike error:', error);
      throw error;
    }
  }

  async getMyPublishedDocuments(): Promise<{ documents: Document[] }> {
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}/api/documents/me`,
        {
          method: 'GET'
        }
      );

      if (!response.ok) {
        throw new Error('Erreur lors de la récupération de vos documents');
      }

      const result = await response.json();
      return {
        documents: result.data || []
      };
    } catch (error) {
      console.error('getMyPublishedDocuments error:', error);
      throw error;
    }
  }

  async unpublishDocument(docId: string): Promise<boolean> {
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}/api/documents/${docId}`,
        {
          method: 'DELETE'
        }
      );

      if (!response.ok) {
        throw new Error('Erreur lors de la dépublication');
      }

      const result = await response.json();
      return result.success;
    } catch (error) {
      console.error('unpublishDocument error:', error);
      throw error;
    }
  }
}

export const documentService = new DocumentService();
