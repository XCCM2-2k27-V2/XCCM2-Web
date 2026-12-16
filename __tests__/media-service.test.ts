import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validateMediaFile, uploadMediaFile } from '@/services/mediaService';

vi.mock('@/services/authService', () => ({
    authService: {
        getAuthToken: vi.fn(() => 'jeton-test'),
    },
}));

const MB = 1024 * 1024;

function fakeFile(type: string, size: number): File {
    return { type, size, name: 'media' } as File;
}

describe('validateMediaFile', () => {
    it('accepte les formats et tailles autorisés', () => {
        expect(validateMediaFile(fakeFile('video/mp4', 100 * MB), 'video')).toBeNull();
        expect(validateMediaFile(fakeFile('audio/mpeg', 25 * MB), 'audio')).toBeNull();
    });

    it('refuse un type non supporté', () => {
        expect(validateMediaFile(fakeFile('video/avi', 1 * MB), 'video')).toContain('Format vidéo');
        expect(validateMediaFile(fakeFile('audio/aac', 1 * MB), 'audio')).toContain('Format audio');
    });

    it('refuse un fichier trop volumineux', () => {
        expect(validateMediaFile(fakeFile('video/mp4', 100 * MB + 1), 'video')).toContain('100 Mo');
        expect(validateMediaFile(fakeFile('audio/mpeg', 25 * MB + 1), 'audio')).toContain('25 Mo');
    });
});

describe('uploadMediaFile', () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
        fetchMock.mockReset();
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('envoie le fichier avec le jeton et renvoie l’URL publique', async () => {
        fetchMock.mockResolvedValue({
            ok: true,
            json: async () => ({ data: { url: 'https://cdn.example.com/video.mp4' } }),
        });

        const url = await uploadMediaFile(fakeFile('video/mp4', 1 * MB), 'video');

        expect(url).toBe('https://cdn.example.com/video.mp4');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [endpoint, options] = fetchMock.mock.calls[0];
        expect(endpoint).toContain('/api/upload?type=media');
        expect(options.method).toBe('POST');
        expect(options.headers.Authorization).toBe('Bearer jeton-test');
    });

    it('refuse un fichier invalide sans appeler l’API', async () => {
        await expect(uploadMediaFile(fakeFile('video/avi', 1 * MB), 'video')).rejects.toThrow(
            /Format vidéo/
        );
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('propage le message d’erreur de l’API', async () => {
        fetchMock.mockResolvedValue({
            ok: false,
            json: async () => ({ message: 'Fichier trop volumineux' }),
        });

        await expect(uploadMediaFile(fakeFile('audio/mpeg', 1 * MB), 'audio')).rejects.toThrow(
            'Fichier trop volumineux'
        );
    });
});
