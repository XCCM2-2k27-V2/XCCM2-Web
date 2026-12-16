/**
 * Adresse de retour après connexion (?redirect=) : seulement un chemin interne,
 * sinon la page de connexion servirait de redirection ouverte vers un autre site.
 */
import { describe, it, expect } from 'vitest';
import { safeRedirectPath } from '@/lib/routes';

describe('safeRedirectPath', () => {
    it('garde un chemin interne avec ses paramètres', () => {
        expect(safeRedirectPath('/lms-link?request=abc')).toBe('/lms-link?request=abc');
        expect(safeRedirectPath('/edit')).toBe('/edit');
    });

    it('refuse les adresses vers un autre site', () => {
        for (const value of ['https://pirate.test', '//pirate.test', '/\\pirate.test', '/\\/pirate.test', 'javascript:alert(1)', 'edit', '/%0a', '/\tpirate']) {
            expect(safeRedirectPath(value === '/%0a' ? '/\n//pirate.test' : value)).toBeNull();
        }
    });

    it('ignore une valeur absente', () => {
        expect(safeRedirectPath(null)).toBeNull();
        expect(safeRedirectPath('')).toBeNull();
    });
});
