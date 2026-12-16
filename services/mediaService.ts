import { authService } from '@/services/authService';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');

export type MediaKind = 'video' | 'audio';

const MAX_SIZES: Record<MediaKind, number> = {
    // Doit rester cohérent avec les limites de /api/upload côté API.
    video: 100 * 1024 * 1024,
    audio: 25 * 1024 * 1024,
};

const ALLOWED_TYPES: Record<MediaKind, string[]> = {
    video: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'],
    audio: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/webm'],
};

export function validateMediaFile(file: File, kind: MediaKind): string | null {
    if (!ALLOWED_TYPES[kind].includes(file.type)) {
        return kind === 'video'
            ? 'Format vidéo non supporté. Utilisez MP4, WebM ou Ogg.'
            : 'Format audio non supporté. Utilisez MP3, WAV, Ogg ou M4A.';
    }
    if (file.size > MAX_SIZES[kind]) {
        return `Le fichier dépasse la limite de ${Math.round(MAX_SIZES[kind] / (1024 * 1024))} Mo.`;
    }
    return null;
}

/**
 * Envoie un média vers le stockage objet et renvoie son URL publique.
 */
export async function uploadMediaFile(file: File, kind: MediaKind): Promise<string> {
    const validationError = validateMediaFile(file, kind);
    if (validationError) throw new Error(validationError);

    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/api/upload?type=media`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${authService.getAuthToken() || ''}`,
        },
        body: formData,
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.data?.url) {
        throw new Error(payload?.message || "Échec de l'upload du média");
    }

    return payload.data.url as string;
}
