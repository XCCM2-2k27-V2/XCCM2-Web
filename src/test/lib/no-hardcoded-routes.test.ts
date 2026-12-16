import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * Garde-fou du fichier de routage : aucune route ne doit être écrite en dur.
 * Une page ou une route d'API s'utilise via '@/lib/routes' (PAGES, PAGE_PREFIXES, API_ROUTES).
 *
 * EN_ATTENTE : fichiers modifiés par des branches encore ouvertes, que leurs auteurs
 * migreront dans leur branche (pour éviter des conflits). Retirer un fichier de la
 * liste dès qu'il est migré : le test vérifie alors qu'il reste propre.
 */
const EN_ATTENTE = new Set([
    'app/book-reader/page.tsx',
    'app/classrooms/[classId]/page.tsx',
    'app/edit/hooks/useEditorState.ts',
    'app/edit/XCCM2Editor.tsx',
    'app/preview/page.tsx',
    'components/Editor/Panels/ExercisePanel.tsx',
    'components/Editor/ShareOverlay.tsx',
    'hooks/useCourseAgent.ts',
    'hooks/useRealtimeSync.ts',
    'services/commentService.ts',
    'services/documentService.ts',
    'services/exerciseService.ts',
    'services/exportService.ts',
    'services/invitationService.ts',
    'services/structureService.ts',
]);

const ROOT = path.join(__dirname, '../../..');
const DIRS = ['app', 'components', 'hooks', 'services', 'lib', 'context', 'utils', 'extensions'];

/** Premiers segments des pages du front (dossiers de app/ qui contiennent une page). */
const PAGE_ROOTS = fs
    .readdirSync(path.join(ROOT, 'app'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('(') && !d.name.startsWith('_') && d.name !== 'api')
    .map((d) => d.name);

/** '/api/…' n'importe où, ou '/<page>' au début d'une chaîne ou après ${…} (ex. `${base}/login`). */
const HARDCODED = new RegExp(
    `/api/|['"\`}]/(${PAGE_ROOTS.map((r) => r.replace(/[-]/g, '\\-')).join('|')})(['"\`/?#$])`
);

function sourceFiles(dir: string): string[] {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return [];
    return fs.readdirSync(abs, { withFileTypes: true }).flatMap((entry) => {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return sourceFiles(rel);
        if (!/\.(ts|tsx)$/.test(entry.name) || /\.(test|spec)\.|\.d\.ts$/.test(entry.name)) return [];
        return [rel];
    });
}

describe('aucune route en dur (fichier de routage)', () => {
    const files = [...DIRS.flatMap(sourceFiles), 'middleware.ts'].filter((f) => f !== 'lib/routes.ts');

    it('les fichiers migrés utilisent @/lib/routes', () => {
        const offenders: string[] = [];
        for (const file of files) {
            if (EN_ATTENTE.has(file)) continue;
            fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').forEach((line, i) => {
                const code = line.replace(/\/\/.*$/, '');
                if (/^\s*(\*|\/\*)/.test(line) || /matcher/.test(line)) return; // commentaires, config.matcher (doit rester littéral)
                if (HARDCODED.test(code)) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
            });
        }
        expect(offenders).toEqual([]);
    });

    it('la liste EN_ATTENTE ne contient que des fichiers existants', () => {
        expect([...EN_ATTENTE].filter((f) => !fs.existsSync(path.join(ROOT, f)))).toEqual([]);
    });
});
