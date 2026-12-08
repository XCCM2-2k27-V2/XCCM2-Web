/**
 * Exports CSV du suivi : mêmes chiffres que les écrans, une ligne par élément.
 * Pourcentages en nombres (sans « % ») pour rester calculables dans le tableur ; durées en minutes.
 */

import { toCsv, csvFilename, downloadCsv, type CsvColumn } from '@/lib/csv';
import type {
    AnalyticsData, StudentAnalytics, ExerciseAnalytics, AssignmentAnalytics, NotionMasteryRow, TrendPoint, StudentDetail,
} from './types';

const minutes = (s: number) => Math.round((s / 60) * 10) / 10;
const date = (iso: string | null) => (iso ? new Date(iso) : null);

const NOTION_STATUS: Record<string, string> = {
    difficult: 'Difficile', unread: 'Peu lue', in_progress: 'En cours', mastered: 'Maîtrisée', no_data: 'Pas de données',
    struggling: 'En difficulté',
};
const ASSIGNMENT_STATUS: Record<string, string> = { graded: 'Noté', pending: 'À corriger', missing: 'Non rendu', todo: 'À rendre' };

// ─────────────── Colonnes ───────────────

export const STUDENT_COLUMNS: CsvColumn<StudentAnalytics>[] = [
    { header: 'Nom', value: (s) => s.student.lastname },
    { header: 'Prénom', value: (s) => s.student.firstname },
    { header: 'E-mail', value: (s) => s.student.email },
    { header: 'Inscrit le', value: (s) => date(s.enrolled_at) },
    { header: 'Exercices réussis', value: (s) => s.exercisesCompleted },
    { header: 'Exercices tentés', value: (s) => s.exercisesAttempted },
    { header: 'Exercices au total', value: (s) => s.totalExercises },
    { header: 'Progression (%)', value: (s) => s.progress },
    { header: 'Score moyen exercices (%)', value: (s) => s.avgPercent },
    { header: 'Tentatives', value: (s) => s.totalSubmissions },
    { header: 'Réponses à corriger', value: (s) => s.pendingReviews },
    { header: 'Échecs répétés', value: (s) => s.repeatedFailures },
    { header: 'Notions lues', value: (s) => s.reading.notionsRead },
    { header: 'Notions au total', value: (s) => s.reading.totalNotions },
    { header: 'Couverture de lecture (%)', value: (s) => s.reading.coverage },
    { header: 'Temps de lecture (min)', value: (s) => minutes(s.reading.timeSpentS) },
    { header: 'Devoirs rendus', value: (s) => s.assignments.submitted },
    { header: 'Devoirs au total', value: (s) => s.assignments.total },
    { header: 'Devoirs non rendus (échéance passée)', value: (s) => s.assignments.missing },
    { header: 'Devoirs à corriger', value: (s) => s.assignments.pending },
    { header: 'Moyenne devoirs (%)', value: (s) => s.assignments.avgPercent },
    { header: 'Dernière activité', value: (s) => date(s.lastActivity) },
];

export const NOTION_COLUMNS: CsvColumn<NotionMasteryRow>[] = [
    { header: 'Position', value: (n) => n.position },
    { header: 'Partie', value: (n) => n.partTitle },
    { header: 'Chapitre', value: (n) => n.chapterTitle },
    { header: 'Notion', value: (n) => n.name },
    { header: 'Lecteurs', value: (n) => n.readers },
    { header: 'Inscrits', value: (n) => n.totalStudents },
    { header: 'Taux de lecture (%)', value: (n) => n.readingRate },
    { header: 'Temps moyen par lecteur (min)', value: (n) => minutes(n.avgReadingTimeS) },
    { header: 'Exercices rattachés', value: (n) => n.exercises },
    { header: 'Résultats notés', value: (n) => n.evaluated },
    { header: 'Taux de réussite (%)', value: (n) => n.successRate },
    { header: 'Score moyen (%)', value: (n) => n.avgPercent },
    { header: 'Réussite des lecteurs (%)', value: (n) => n.successRateReaders },
    { header: 'Réussite des non-lecteurs (%)', value: (n) => n.successRateNonReaders },
    { header: 'Statut', value: (n) => NOTION_STATUS[n.status] },
    { header: 'Étudiants en difficulté', value: (n) => n.strugglingStudents.map((s) => s.name).join(', ') },
    { header: 'Piste', value: (n) => n.hint },
];

export const EXERCISE_COLUMNS: CsvColumn<ExerciseAnalytics>[] = [
    { header: 'Exercice', value: (e) => e.title },
    { header: 'Type', value: (e) => e.type },
    { header: 'Barème (points)', value: (e) => e.maxPoints },
    { header: 'Seuil de réussite (%)', value: (e) => e.passThreshold },
    { header: 'Étudiants ayant tenté', value: (e) => e.studentsAttempted },
    { header: 'Inscrits', value: (e) => e.totalStudents },
    { header: 'Taux de réussite (%)', value: (e) => e.successRate },
    { header: 'Score moyen (%)', value: (e) => e.avgPercent },
    { header: 'Tentatives moyennes', value: (e) => e.avgAttempts },
    { header: 'Soumissions', value: (e) => e.totalSubmissions },
    { header: 'À corriger', value: (e) => e.pendingReviews },
];

export const ASSIGNMENT_COLUMNS: CsvColumn<AssignmentAnalytics>[] = [
    { header: 'Devoir', value: (a) => a.title },
    { header: 'Échéance', value: (a) => date(a.dueDate) },
    { header: 'Noté sur', value: (a) => a.maxPoints },
    { header: 'Remis', value: (a) => a.submitted },
    { header: 'Inscrits', value: (a) => a.totalStudents },
    { header: 'Notés', value: (a) => a.graded },
    { header: 'À corriger', value: (a) => a.pending },
    { header: 'Non rendus (échéance passée)', value: (a) => a.missing },
    { header: 'Taux de réussite (%)', value: (a) => a.successRate },
    { header: 'Moyenne (%)', value: (a) => a.avgPercent },
];

export const trendColumns = (mode: 'class' | 'student'): CsvColumn<TrendPoint>[] => [
    { header: 'Semaine du', value: (p) => p.weekStart },
    ...(mode === 'class' ? [{ header: 'Étudiants actifs', value: (p: TrendPoint) => p.activeStudents }] : []),
    { header: 'Temps de lecture (min)', value: (p) => minutes(p.readingTimeS) },
    { header: "Tentatives d'exercices", value: (p) => p.exerciseAttempts },
    { header: 'Score moyen des tentatives (%)', value: (p) => p.avgAttemptPercent },
    { header: 'Devoirs remis', value: (p) => p.assignmentsSubmitted },
    { header: 'Exercices réussis, cumul (%)', value: (p) => p.completionRate },
    { header: 'Notions lues, cumul (%)', value: (p) => p.readingCoverage },
];

type StudentNotion = StudentDetail['notions'][number];
type StudentExercise = StudentDetail['exercises'][number];
type StudentAssignment = StudentDetail['assignments'][number];

export const STUDENT_NOTION_COLUMNS: CsvColumn<StudentNotion>[] = [
    { header: 'Position', value: (n) => n.position },
    { header: 'Chapitre', value: (n) => n.chapterTitle },
    { header: 'Notion', value: (n) => n.name },
    { header: 'Lue', value: (n) => n.read },
    { header: 'Temps de lecture (min)', value: (n) => minutes(n.readingTimeS) },
    { header: 'Exercices rattachés', value: (n) => n.exercises },
    { header: 'Exercices réussis', value: (n) => n.passed },
    { header: 'Score moyen (%)', value: (n) => n.avgPercent },
    { header: 'Statut', value: (n) => NOTION_STATUS[n.status] },
    { header: 'Classe : taux de lecture (%)', value: (n) => n.classReadingRate },
    { header: 'Classe : taux de réussite (%)', value: (n) => n.classSuccessRate },
];

export const STUDENT_EXERCISE_COLUMNS: CsvColumn<StudentExercise>[] = [
    { header: 'Exercice', value: (e) => e.title },
    { header: 'Type', value: (e) => e.type },
    { header: 'Notion', value: (e) => e.notionName },
    { header: 'Barème (points)', value: (e) => e.maxPoints },
    { header: 'Seuil (%)', value: (e) => e.passThreshold },
    { header: 'Tentatives', value: (e) => e.attempts },
    { header: 'Meilleur (%)', value: (e) => e.bestPercent },
    { header: 'Dernier (%)', value: (e) => e.latestPercent },
    { header: 'Réussi', value: (e) => (e.passed === null ? null : e.passed) },
    { header: 'Échec répété', value: (e) => e.repeatedFailure },
    { header: 'Dernière tentative', value: (e) => date(e.lastAttemptAt) },
    { header: 'Classe : taux de réussite (%)', value: (e) => e.classSuccessRate },
];

export const STUDENT_ASSIGNMENT_COLUMNS: CsvColumn<StudentAssignment>[] = [
    { header: 'Devoir', value: (a) => a.title },
    { header: 'Échéance', value: (a) => date(a.dueDate) },
    { header: 'Remis le', value: (a) => date(a.submittedAt) },
    { header: 'En retard', value: (a) => a.late },
    { header: 'Noté sur', value: (a) => a.maxPoints },
    { header: 'Note (%)', value: (a) => a.percent },
    { header: 'Statut', value: (a) => ASSIGNMENT_STATUS[a.status] },
];

// ─────────────── Exports prêts à l'emploi ───────────────

export type ClassExportKind = 'students' | 'notions' | 'exercises' | 'assignments' | 'trends';

export const CLASS_EXPORTS: { kind: ClassExportKind; label: string }[] = [
    { kind: 'students', label: 'Étudiants' },
    { kind: 'notions', label: 'Maîtrise par notion' },
    { kind: 'exercises', label: 'Exercices' },
    { kind: 'assignments', label: 'Devoirs' },
    { kind: 'trends', label: 'Évolution hebdomadaire' },
];

export function buildClassCsv(data: AnalyticsData, kind: ClassExportKind): string {
    switch (kind) {
        case 'students': return toCsv(STUDENT_COLUMNS, data.students);
        case 'notions': return toCsv(NOTION_COLUMNS, data.notions);
        case 'exercises': return toCsv(EXERCISE_COLUMNS, data.exercises);
        case 'assignments': return toCsv(ASSIGNMENT_COLUMNS, data.assignments);
        case 'trends': return toCsv(trendColumns('class'), data.trends.class);
    }
}

export function exportClassCsv(data: AnalyticsData, kind: ClassExportKind, className: string): void {
    const label = CLASS_EXPORTS.find((e) => e.kind === kind)!.label;
    downloadCsv(csvFilename('suivi', className, label), buildClassCsv(data, kind));
}

export type StudentExportKind = 'notions' | 'exercises' | 'assignments' | 'trends';

export const STUDENT_EXPORTS: { kind: StudentExportKind; label: string }[] = [
    { kind: 'notions', label: 'Notions' },
    { kind: 'exercises', label: 'Exercices' },
    { kind: 'assignments', label: 'Devoirs' },
    { kind: 'trends', label: 'Évolution hebdomadaire' },
];

export function buildStudentCsv(detail: StudentDetail, kind: StudentExportKind): string {
    switch (kind) {
        case 'notions': return toCsv(STUDENT_NOTION_COLUMNS, detail.notions);
        case 'exercises': return toCsv(STUDENT_EXERCISE_COLUMNS, detail.exercises);
        case 'assignments': return toCsv(STUDENT_ASSIGNMENT_COLUMNS, detail.assignments);
        case 'trends': return toCsv(trendColumns('student'), detail.trends.student);
    }
}

export function exportStudentCsv(detail: StudentDetail, kind: StudentExportKind): void {
    const s = detail.summary.student;
    const label = STUDENT_EXPORTS.find((e) => e.kind === kind)!.label;
    downloadCsv(csvFilename('suivi', s.lastname, s.firstname, label), buildStudentCsv(detail, kind));
}
