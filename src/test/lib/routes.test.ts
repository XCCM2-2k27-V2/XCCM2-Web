import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { PAGES, API_ROUTES, apiUrl, API_BASE_URL, withQuery, mediaUrl } from '@/lib/routes';

/**
 * Le fichier de routage doit rester fidèle au code : chaque page déclarée
 * correspond à un dossier de app/ contenant page.tsx, et chaque page existe dans PAGES.
 */
const APP_DIR = path.join(__dirname, '../../../app');

/** Pages de app/, sous la forme /classrooms/[classId]/progress. */
function pageFiles(dir: string, prefix = ''): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) out.push(...pageFiles(path.join(dir, entry.name), `${prefix}/${entry.name}`));
        else if (entry.name === 'page.tsx') out.push(prefix || '/');
    }
    return out;
}

function declared(node: unknown): string[] {
    if (typeof node === 'string') return [node];
    if (typeof node === 'function') {
        const args = Array.from({ length: node.length }, (_, i) => `valeur${i}`);
        return [(node as (...a: string[]) => string)(...args)];
    }
    if (node && typeof node === 'object') return Object.values(node).flatMap(declared);
    return [];
}

function matches(url: string, pattern: string): boolean {
    const u = url.split('?')[0].split('/');
    const p = pattern.split('/');
    if (u.length !== p.length) return false;
    return p.every((part, i) => /^\[.+\]$/.test(part) || part === u[i]);
}

const pages = pageFiles(APP_DIR);

describe('fichier de routage du front', () => {
    it('chaque page déclarée existe dans app/', () => {
        const orphans = declared(PAGES).filter((url) => !pages.some((p) => matches(url, p)));
        expect(orphans).toEqual([]);
    });

    it('chaque page de app/ est déclarée', () => {
        const urls = declared(PAGES);
        const missing = pages.filter((p) => !urls.some((url) => matches(url, p)));
        expect(missing).toEqual([]);
    });

    it('toutes les routes de l’API commencent par /api/', () => {
        expect(declared(API_ROUTES).filter((url) => !url.startsWith('/api/'))).toEqual([]);
    });

    it('encode les paramètres et construit les adresses', () => {
        expect(API_ROUTES.projects.notion('Mon cours', 'P 1', 'C/1', 'A', 'N ?')).toBe(
            '/api/projects/Mon%20cours/parts/P%201/chapters/C%2F1/paragraphs/A/notions/N%20%3F'
        );
        expect(PAGES.classroomReader('c 1', 'd1')).toBe('/classrooms/c%201/reader/d1');
        expect(apiUrl(API_ROUTES.auth.login)).toBe(`${API_BASE_URL}/api/auth/login`);
        expect(API_ROUTES.auth.signIn('google', 'http://x/y?z=1')).toBe(
            '/api/auth/signin/google?callbackUrl=http%3A%2F%2Fx%2Fy%3Fz%3D1'
        );
        expect(withQuery(PAGES.classroom('c1'), '?tab=assignments')).toBe('/classrooms/c1?tab=assignments');
    });

    it("mediaUrl : rend telles quelles les adresses complètes (MinIO, Google) et complète les anciennes", () => {
        expect(mediaUrl('http://localhost:9000/xccm-uploads/profile_pictures/a.png')).toBe(
            'http://localhost:9000/xccm-uploads/profile_pictures/a.png'
        );
        expect(mediaUrl('https://lh3.googleusercontent.com/a/x')).toBe('https://lh3.googleusercontent.com/a/x');
        expect(mediaUrl('/uploads/profile_pictures/a.png')).toBe(apiUrl('/uploads/profile_pictures/a.png'));
        expect(mediaUrl(null)).toBeUndefined();
        expect(mediaUrl('')).toBeUndefined();
    });
});
