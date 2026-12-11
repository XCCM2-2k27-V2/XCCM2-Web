import { describe, it, expect } from 'vitest';
import { toCsv, formatCsvValue, csvFilename } from '@/lib/csv';
import { buildClassCsv, buildStudentCsv } from '@/app/classrooms/[classId]/analytics/exports';
import type { AnalyticsData, StudentDetail } from '@/app/classrooms/[classId]/analytics/types';

const lines = (csv: string) => csv.replace(/^﻿/, '').trimEnd().split('\r\n');

describe('formatCsvValue', () => {
    it('utilise la virgule décimale, oui/non et des cellules vides pour les valeurs absentes', () => {
        expect(formatCsvValue(52.5)).toBe('52,5');
        expect(formatCsvValue(true)).toBe('oui');
        expect(formatCsvValue(null)).toBe('');
        expect(formatCsvValue(Number.NaN)).toBe('');
        expect(formatCsvValue(new Date(2026, 11, 9, 8, 5))).toBe('09/12/2026 08:05');
    });

    it('neutralise les formules (injection CSV) sans toucher aux nombres négatifs', () => {
        expect(formatCsvValue('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
        expect(formatCsvValue('+33 6')).toBe(`'+33 6`);
        expect(formatCsvValue('@cmd')).toBe(`'@cmd`);
        expect(formatCsvValue(-3)).toBe('-3');
    });
});

describe('toCsv', () => {
    it('commence par le BOM, sépare par « ; » et protège guillemets, points-virgules et retours à la ligne', () => {
        const csv = toCsv([{ header: 'Nom', value: (r: { n: string }) => r.n }, { header: 'Note', value: () => 12.5 }], [
            { n: 'Dupont; Jean' }, { n: 'Il a dit "bonjour"' }, { n: 'deux\nlignes' },
        ]);
        expect(csv.startsWith('﻿')).toBe(true);
        expect(lines(csv.replace('deux\nlignes', 'deux lignes'))).toEqual([
            'Nom;Note', '"Dupont; Jean";12,5', '"Il a dit ""bonjour""";12,5', '"deux lignes";12,5',
        ]);
        expect(csv).toContain('"deux\nlignes"');
    });

    it('nomme les fichiers sans accents ni espaces', () => {
        expect(csvFilename('suivi', 'Classe démo', 'Maîtrise par notion')).toMatch(/^suivi-classe-demo-maitrise-par-notion-\d{4}-\d{2}-\d{2}\.csv$/);
    });
});

describe('exports du suivi', () => {
    const student = {
        student: { user_id: 'a', firstname: 'Alice', lastname: 'Test', email: 'a@x' }, enrolled_at: '2026-12-01T10:00:00Z',
        exercisesAttempted: 2, exercisesCompleted: 1, totalExercises: 3, avgPercent: 46.7, progress: 33, totalSubmissions: 4,
        pendingReviews: 0, repeatedFailures: 0,
        reading: { notionsRead: 4, totalNotions: 5, coverage: 80, timeSpentS: 1740, lastReadAt: null },
        assignments: { total: 2, submitted: 2, graded: 1, pending: 1, missing: 0, passed: 1, avgPercent: 70 },
        lastActivity: null,
    };
    const data = { students: [student], notions: [], exercises: [], assignments: [], trends: { weeks: [], class: [], students: {} } } as unknown as AnalyticsData;

    it('exporte une ligne par étudiant avec les mêmes chiffres que l’écran', () => {
        const [header, row] = lines(buildClassCsv(data, 'students'));
        const cells = Object.fromEntries(header.split(';').map((h, i) => [h, row.split(';')[i]]));
        expect(cells).toMatchObject({
            Nom: 'Test', Prénom: 'Alice', 'Score moyen exercices (%)': '46,7', 'Couverture de lecture (%)': '80',
            'Temps de lecture (min)': '29', 'Moyenne devoirs (%)': '70', 'Dernière activité': '',
        });
    });

    it('exporte la fiche étudiant (statuts en clair)', () => {
        const detail = {
            notions: [{ position: '1.1.1.1', chapterTitle: 'C', name: 'N', read: true, readingTimeS: 90, exercises: 1, passed: 0,
                avgPercent: 40, status: 'struggling', classReadingRate: 100, classSuccessRate: 50 }],
        } as unknown as StudentDetail;
        const [, row] = lines(buildStudentCsv(detail, 'notions'));
        expect(row).toBe('1.1.1.1;C;N;oui;1,5;1;0;40;En difficulté;100;50');
    });
});
