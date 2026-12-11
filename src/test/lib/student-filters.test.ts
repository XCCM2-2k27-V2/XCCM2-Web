import { describe, it, expect } from 'vitest';
import { matchesFilter, matchesSearch } from '@/app/classrooms/[classId]/analytics/studentFilters';
import type { StudentAnalytics } from '@/app/classrooms/[classId]/analytics/types';

const NOW = new Date('2026-12-09T12:00:00Z');
const make = (over: Partial<StudentAnalytics> = {}): StudentAnalytics => ({
    student: { user_id: 'a', firstname: 'Élodie', lastname: 'Mbarga', email: 'elodie@ecole.cm' },
    enrolled_at: '2026-11-01T00:00:00Z', exercisesAttempted: 0, exercisesCompleted: 0, totalExercises: 2,
    avgPercent: null, progress: 0, totalSubmissions: 0, pendingReviews: 0, repeatedFailures: 0,
    reading: { notionsRead: 0, totalNotions: 3, coverage: 0, timeSpentS: 0, lastReadAt: null },
    assignments: { total: 1, submitted: 0, graded: 0, pending: 0, missing: 0, passed: 0, avgPercent: null },
    lastActivity: '2026-12-08T10:00:00Z',
    ...over,
});

describe('filtres des étudiants', () => {
    it('sous le seuil : seulement si une moyenne existe', () => {
        expect(matchesFilter(make({ avgPercent: 49.9 }), 'below', 50, NOW)).toBe(true);
        expect(matchesFilter(make({ avgPercent: 50 }), 'below', 50, NOW)).toBe(false);
        expect(matchesFilter(make({ avgPercent: null }), 'below', 50, NOW)).toBe(false);
    });

    it('inactifs : jamais actif ou depuis 14 jours ou plus', () => {
        expect(matchesFilter(make({ lastActivity: null }), 'inactive', 50, NOW)).toBe(true);
        expect(matchesFilter(make({ lastActivity: '2026-11-25T12:00:00Z' }), 'inactive', 50, NOW)).toBe(true);
        expect(matchesFilter(make({ lastActivity: '2026-11-26T12:00:00Z' }), 'inactive', 50, NOW)).toBe(false);
    });

    it('échec répété, devoirs non rendus, à corriger', () => {
        expect(matchesFilter(make({ repeatedFailures: 1 }), 'repeated', 50, NOW)).toBe(true);
        expect(matchesFilter(make({ assignments: { ...make().assignments, missing: 1 } }), 'missing', 50, NOW)).toBe(true);
        expect(matchesFilter(make({ assignments: { ...make().assignments, pending: 1 } }), 'toGrade', 50, NOW)).toBe(true);
        expect(matchesFilter(make(), 'toGrade', 50, NOW)).toBe(false);
    });

    it('recherche sans accents ni casse, sur le nom, le prénom et l’e-mail, dans n’importe quel ordre', () => {
        const s = make();
        expect(matchesSearch(s, 'elodie')).toBe(true);
        expect(matchesSearch(s, 'MBARGA élo')).toBe(true);
        expect(matchesSearch(s, 'ecole.cm')).toBe(true);
        expect(matchesSearch(s, 'bruno')).toBe(false);
        expect(matchesSearch(s, '  ')).toBe(true);
    });
});
