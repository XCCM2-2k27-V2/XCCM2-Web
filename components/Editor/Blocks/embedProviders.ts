/**
 * Fournisseurs de contenus externes autorisés.
 * Toute autre URL est refusée : on ne stocke jamais d'iframe arbitraire.
 */

export type EmbedProvider = 'youtube' | 'vimeo' | 'dailymotion' | 'loom' | 'google-slides';

export interface EmbedProviderInfo {
    provider: EmbedProvider;
    providerLabel: string;
    embedUrl: string;
    aspectRatio: string;
    title: string;
}

export interface EmbedResolution {
    ok: true;
    value: EmbedProviderInfo;
}
export interface EmbedResolutionError {
    ok: false;
    error: string;
}

export const EMBED_PROVIDER_LABELS: Record<EmbedProvider, string> = {
    youtube: 'YouTube',
    vimeo: 'Vimeo',
    dailymotion: 'Dailymotion',
    loom: 'Loom',
    'google-slides': 'Google Slides',
};

/** Origines à autoriser dans la CSP frame-src. */
export const EMBED_FRAME_ORIGINS = [
    'https://www.youtube-nocookie.com',
    'https://www.youtube.com',
    'https://player.vimeo.com',
    'https://www.dailymotion.com',
    'https://geo.dailymotion.com',
    'https://www.loom.com',
    'https://docs.google.com',
];

/** Origines des miniatures (utilisées par les exports PDF/DOCX). */
export const EMBED_IMAGE_ORIGINS = [
    'https://i.ytimg.com',
    'https://i.vimeocdn.com',
    'https://s1.dmcdn.net',
    'https://cdn.loom.com',
    'https://lh3.googleusercontent.com',
];

function parseHttpUrl(raw: string): URL | null {
    try {
        const url = new URL(raw.trim());
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
        return url;
    } catch {
        return null;
    }
}

export function resolveEmbedUrl(raw: string): EmbedResolution | EmbedResolutionError {
    const url = parseHttpUrl(raw);
    if (!url) {
        return { ok: false, error: 'Adresse invalide : utilisez une URL http(s) complète.' };
    }

    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    const path = url.pathname;

    // YouTube
    if (host === 'youtu.be') {
        const id = path.slice(1).split('/')[0];
        if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
            return build('youtube', `https://www.youtube-nocookie.com/embed/${id}`, '16 / 9', 'Vidéo YouTube');
        }
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
        const v = url.searchParams.get('v');
        const shorts = path.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
        const embed = path.match(/^\/embed\/([A-Za-z0-9_-]{11})/);
        const id = embed?.[1] || shorts?.[1] || (v && /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null);
        if (id) {
            return build('youtube', `https://www.youtube-nocookie.com/embed/${id}`, '16 / 9', 'Vidéo YouTube');
        }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const match = path.match(/(?:video\/)?(\d{6,})/);
        if (match) {
            return build('vimeo', `https://player.vimeo.com/video/${match[1]}`, '16 / 9', 'Vidéo Vimeo');
        }
    }

    // Dailymotion
    if (host === 'dailymotion.com' || host === 'dai.ly') {
        const match = path.match(/(?:video\/|embed\/video\/)?([A-Za-z0-9]+)/);
        if (match && match[1] !== 'video' && match[1] !== 'embed') {
            return build('dailymotion', `https://www.dailymotion.com/embed/video/${match[1]}`, '16 / 9', 'Vidéo Dailymotion');
        }
    }

    // Loom
    if (host === 'loom.com') {
        const match = path.match(/(?:share|embed)\/([A-Za-z0-9]+)/);
        if (match) {
            return build('loom', `https://www.loom.com/embed/${match[1]}`, '16 / 9', 'Vidéo Loom');
        }
    }

    // Google Slides
    if (host === 'docs.google.com') {
        const published = path.match(/^\/presentation\/d\/e\/([A-Za-z0-9_-]+)/);
        const standard = path.match(/^\/presentation\/d\/([A-Za-z0-9_-]+)/);
        const id = published?.[1] || standard?.[1];
        if (id) {
            const base = published
                ? `https://docs.google.com/presentation/d/e/${id}/embed`
                : `https://docs.google.com/presentation/d/${id}/embed`;
            return build('google-slides', `${base}?start=false&loop=false&delayms=3000`, '16 / 9', 'Présentation Google Slides');
        }
    }

    return {
        ok: false,
        error: `Fournisseur non autorisé. Utilisez ${Object.values(EMBED_PROVIDER_LABELS).join(', ')}.`,
    };
}

function build(provider: EmbedProvider, embedUrl: string, aspectRatio: string, title: string): EmbedResolution {
    return {
        ok: true,
        value: {
            provider,
            providerLabel: EMBED_PROVIDER_LABELS[provider],
            embedUrl,
            aspectRatio,
            title,
        },
    };
}
