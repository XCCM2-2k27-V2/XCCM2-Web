/**
 * Types des réponses de l'API d'analyse (tableau de bord de la classe et fiche étudiant),
 * partagés par les pages, les composants et les exports CSV.
 */

import type { ClassTrends, TrendPoint } from './TrendCharts';
import type { NotionMasteryRow } from './NotionMastery';

export type { ClassTrends, TrendPoint, NotionMasteryRow };

// ─────────────── Tableau de bord de la classe ───────────────
export interface StudentAnalytics {
    student: { user_id: string; firstname: string; lastname: string; email: string };
    enrolled_at: string;
    exercisesAttempted: number;
    exercisesCompleted: number;
    totalExercises: number;
    /** Moyenne des meilleurs % (null si aucun exercice noté). */
    avgPercent: number | null;
    progress: number;
    totalSubmissions: number;
    pendingReviews: number;
    repeatedFailures: number;
    reading: {
        notionsRead: number;
        totalNotions: number;
        coverage: number;
        timeSpentS: number;
        lastReadAt: string | null;
    };
    assignments: {
        total: number;
        submitted: number;
        graded: number;
        pending: number;
        missing: number;
        passed: number;
        avgPercent: number | null;
    };
    /** Dernière activité : lecture, exercice ou devoir. */
    lastActivity: string | null;
}

export interface AssignmentAnalytics {
    id: string;
    title: string;
    dueDate: string | null;
    maxPoints: number;
    submitted: number;
    totalStudents: number;
    graded: number;
    pending: number;
    missing: number;
    successRate: number;
    avgPercent: number | null;
}

export interface ExerciseAnalytics {
    id: string;
    title: string;
    type: string;
    successRate: number;
    avgPercent: number | null;
    maxPoints: number;
    passThreshold: number;
    pendingReviews: number;
    studentsAttempted: number;
    totalStudents: number;
    avgAttempts: number;
    totalSubmissions: number;
}

export interface Insight {
    type: 'warning' | 'success' | 'info' | 'suggestion';
    icon: string;
    title: string;
    description: string;
}

export interface AnalyticsData {
    /** passThreshold : valeur réglée sur la classe (null = 50 % par défaut). */
    classroom: { name: string; passThreshold: number | null };
    overview: {
        totalStudents: number;
        totalExercises: number;
        totalSubmissions: number;
        passThreshold: number;
        avgPercent: number | null;
        completionRate: number;
        pendingReviews: number;
        scoreDistribution: { excellent: number; good: number; struggling: number; failing: number };
        reading: { totalNotions: number; avgCoverage: number; avgTimeSpentS: number; totalTimeSpentS: number; activeReaders: number };
        assignments: { total: number; submissionRate: number; avgPercent: number | null; pending: number; missing: number };
    };
    students: StudentAnalytics[];
    exercises: ExerciseAnalytics[];
    assignments: AssignmentAnalytics[];
    insights: Insight[];
    trends: ClassTrends;
    notions: NotionMasteryRow[];
}

// ─────────────── Fiche étudiant ───────────────

export type NotionStatus = 'mastered' | 'struggling' | 'in_progress' | 'unread';
export type AssignmentStatus = 'graded' | 'pending' | 'missing' | 'todo';

export interface StudentDetail {
    classroom: { name: string; passThreshold: number | null };
    summary: {
        student: { user_id: string; firstname: string; lastname: string; email: string };
        enrolled_at: string;
        exercisesAttempted: number;
        exercisesCompleted: number;
        totalExercises: number;
        avgPercent: number | null;
        progress: number;
        totalSubmissions: number;
        pendingReviews: number;
        reading: { notionsRead: number; totalNotions: number; coverage: number; timeSpentS: number; lastReadAt: string | null };
        assignments: { total: number; submitted: number; graded: number; pending: number; missing: number; passed: number; avgPercent: number | null };
        lastActivity: string | null;
    };
    passThreshold: number;
    classAverages: {
        avgPercent: number | null;
        completionRate: number;
        readingCoverage: number;
        assignmentsAvgPercent: number | null;
        assignmentsSubmissionRate: number;
    };
    trends: { weeks: string[]; student: TrendPoint[]; class: TrendPoint[] };
    notions: {
        notionId: string; name: string; position: string; partTitle: string; chapterTitle: string;
        read: boolean; readingTimeS: number; exercises: number; passed: number; failed: number;
        avgPercent: number | null; status: NotionStatus; classReadingRate: number; classSuccessRate: number | null;
    }[];
    exercises: {
        id: string; title: string; type: string; notionName: string | null; maxPoints: number; passThreshold: number;
        attempts: number; bestPercent: number | null; latestPercent: number | null; passed: boolean | null;
        pending: boolean; repeatedFailure: boolean; lastAttemptAt: string | null; classSuccessRate: number;
    }[];
    assignments: {
        id: string; title: string; dueDate: string | null; maxPoints: number; submittedAt: string | null;
        late: boolean; percent: number | null; passed: boolean | null; status: AssignmentStatus;
    }[];
    insights: { type: string; icon: string; title: string; description: string }[];
}

