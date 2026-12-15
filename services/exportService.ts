// services/exportService.ts
import { ApiError, getFriendlyErrorMessage, toApiError } from '@/lib/apiHelper';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

/** imscc : paquet Common Cartridge pour Moodle (module 9). */
export type ExportFormat = 'pdf' | 'docx' | 'imscc';

export interface ExportLayoutOptions {
  pageSize: 'A4' | 'Letter';
  orientation: 'portrait' | 'landscape';
  margins: 'narrow' | 'normal' | 'wide';
}

export const DEFAULT_EXPORT_LAYOUT: ExportLayoutOptions = {
  pageSize: 'A4',
  orientation: 'portrait',
  margins: 'normal',
};

class ExportService {
  private getAuthToken(): string | null {
    if (typeof window === 'undefined') return null;
    const value = `; ${document.cookie}`;
    const parts = value.split(`; auth_token=`);
    if (parts.length === 2) return parts.pop()?.split(';').shift() || null;
    return null;
  }

  async exportProject(
    projectName: string,
    format: ExportFormat = 'pdf',
    layout: ExportLayoutOptions = DEFAULT_EXPORT_LAYOUT
  ): Promise<Blob> {
    const token = this.getAuthToken();
    if (!token) {
      throw new ApiError(getFriendlyErrorMessage(401), { status: 401, technicalMessage: 'Non authentifié' });
    }

    const params = new URLSearchParams({
      format,
      pageSize: layout.pageSize,
      orientation: layout.orientation,
      margins: layout.margins,
    });

    let response: Response;
    try {
      response = await fetch(
        `${API_BASE_URL}/api/projects/${encodeURIComponent(projectName)}/export?${params.toString()}`,
        { method: 'GET', headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (error) {
      throw toApiError(error);
    }

    if (!response.ok) {
      let data: any = null;
      try { data = await response.json(); } catch { /* réponse non JSON */ }
      const serverMessage =
        typeof data?.message === 'string' && data.message.length <= 140 ? data.message : null;
      throw new ApiError(serverMessage ?? getFriendlyErrorMessage(response.status), {
        status: response.status,
        technicalMessage: `HTTP ${response.status}: ${data?.error ?? data?.message ?? ''}`,
      });
    }

    return await response.blob();
  }

  async downloadFile(blob: Blob, fileName: string): Promise<void> {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }

  async exportAndDownload(
    projectName: string,
    format: ExportFormat = 'pdf',
    layout: ExportLayoutOptions = DEFAULT_EXPORT_LAYOUT
  ): Promise<void> {
    try {
      const blob = await this.exportProject(projectName, format, layout);
      const fileName = `${projectName.replace(/[^a-z0-9]/gi, "_")}.${format}`;
      await this.downloadFile(blob, fileName);
    } catch (error) {
      console.error('exportAndDownload error:', error);
      throw error;
    }
  }
}

export const exportService = new ExportService();
