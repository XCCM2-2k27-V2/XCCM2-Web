/**
 * Filtres de la liste des étudiants du tableau de bord.
 * Mêmes seuils que la fiche étudiant et les alertes de décrochage (inactivité : 14 jours).
 */

import type { StudentAnalytics } from './types';

export const INACTIVITY_DAYS = 14;

export type StudentFilter = 'all' | 'below' | 'repeated' | 'missing' | 'inactive' | 'toGrade';

export const STUDENT_FILTERS: { id: StudentFilter; label: string; title: string }[] = [
    { id: 'all', label: 'Tous', title: 'Tous les étudiants' },
    { id: 'below', label: 'Sous le seuil', title: 'Moyenne aux exercices inférieure au seuil de réussite' },
    { id: 'repeated', label: 'Échec répété', title: 'Au moins 3 tentatives sans réussite sur un exercice' },
    { id: 'missing', label: 'Devoirs non rendus', title: "Au moins un devoir non rendu après l'échéance" },
    { id: 'inactive', label: `Inactifs (${INACTIVITY_DAYS} j)`, title: `Aucune activité depuis ${INACTIVITY_DAYS} jours ou plus` },
    { id: 'toGrade', label: 'À corriger', title: 'Réponses ou devoirs en attente de correction' },
];

export function matchesFilter(s: StudentAnalytics, filter: StudentFilter, threshold: number, now = new Date()): boolean {
    switch (filter) {
        case 'all': return true;
        case 'below': return s.avgPercent !== null && s.avgPercent < threshold;
        case 'repeated': return s.repeatedFailures > 0;
        case 'missing': return s.assignments.missing > 0;
        case 'inactive':
            return !s.lastActivity || now.getTime() - new Date(s.lastActivity).getTime() >= INACTIVITY_DAYS * 86400000;
        case 'toGrade': return s.pendingReviews + s.assignments.pending > 0;
    }
}

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Recherche sur le prénom, le nom et l'e-mail, sans tenir compte des accents ni de la casse. */
export function matchesSearch(s: StudentAnalytics, query: string): boolean {
    const q = normalize(query.trim());
    if (!q) return true;
    const haystack = normalize(`${s.student.firstname} ${s.student.lastname} ${s.student.lastname} ${s.student.firstname} ${s.student.email}`);
    return q.split(/\s+/).every((word) => haystack.includes(word));
}
