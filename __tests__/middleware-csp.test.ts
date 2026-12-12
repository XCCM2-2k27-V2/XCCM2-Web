import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '../middleware';

describe('middleware — CSP des contenus externes', () => {
    it('ajoute frame-src et media-src aux réponses publiques', async () => {
        const response = await middleware(new NextRequest('http://localhost:3000/preview'));
        const csp = response.headers.get('Content-Security-Policy') ?? '';

        expect(csp).toContain('frame-src');
        expect(csp).toContain('https://www.youtube-nocookie.com');
        expect(csp).toContain('https://player.vimeo.com');
        expect(csp).toContain('media-src');
        expect(csp).toContain("object-src 'none'");
        expect(csp).not.toContain('frame-src *');
    });
});
