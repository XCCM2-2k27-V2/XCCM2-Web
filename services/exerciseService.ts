// services/exerciseService.ts
import { authService } from './authService';
import { authenticatedFetch } from '@/lib/apiHelper';
import { apiUrl, API_ROUTES, withQuery } from '@/lib/routes';


export type ExerciseType = 'QCU' | 'QCM' | 'QRO' | 'QROA' | 'CODE' | 'FILL_BLANKS';

export interface QCMOption {
    id: string;
    text: string;
    isCorrect: boolean;
    feedback?: string;
}

export interface QCMParameters {
    question: string;
    options: QCMOption[];
    shuffle?: boolean;
}

export interface QROParameters {
    question: string;
    expectedAnswer: string;
    caseSensitive?: boolean;
}

export interface QROAParameters {
    question: string;
    evaluationPrompt: string;
    maxScore: number;
}

export interface CodeParameters {
    language: string;
    starterCode: string;
    testCases: Array<{ input: string; expectedOutput: string }>;
}

export interface FillBlanksParameters {
    text: string; // "Le {{blank:1}} est un langage de {{blank:2}}"
    blanks: Array<{ id: string; answer: string; alternatives?: string[] }>;
}

export interface ExerciseSettings {
    isBlocking?: boolean;
    maxAttempts?: number;
    points?: number;
    /** Seuil de réussite propre à l'exercice, en % (absent ou null = seuil de la classe). */
    passThreshold?: number | null;
    timeLimit?: number; // en secondes
    /** Objectifs d'apprentissage évalués (identifiants des objectifs de la partie ou du chapitre). */
    objectiveIds?: string[];
}

/** État de correction d'une soumission (parcours étudiant, P6). */
export type SubmissionStatus = 'AUTO_GRADED' | 'PENDING_REVIEW' | 'GRADED';

/** Champs de notation calculés par l'API avec les règles partagées (isPassed). */
export interface GradingFields {
    status?: SubmissionStatus;
    maxPoints?: number;
    passThreshold?: number;
    /** Note en % du barème ; null si en attente de correction. */
    percent?: number | null;
    /** Réussi selon le seuil ; null si en attente de correction. */
    passed?: boolean | null;
}

export interface Exercise {
    id: string;
    type: ExerciseType;
    title: string;
    description?: string | null;
    parameters: any;
    settings?: ExerciseSettings | null;
    project_id?: string | null;
    part_id?: string | null;
    chapter_id?: string | null;
    para_id?: string | null;
    notion_id?: string | null;
    creator_id: string;
    created_at: string;
    _count?: {
        submissions?: number;
    };
}

export interface Submission extends GradingFields {
    id: string;
    exercise_id: string;
    student_id: string;
    answers: any;
    score: number | null;
    feedback: string | null;
    submitted_at: string;
    /** La note a été révisée par l'enseignant. */
    revised?: boolean;
    exercise?: {
        id: string;
        type: ExerciseType;
        title: string;
        settings?: ExerciseSettings | null;
    };
}

export interface SubmissionResult {
    submission: Submission;
    result: {
        score: number | null;
        maxPoints: number;
        feedback: string | null;
        isAutoGraded: boolean;
        isPerfect: boolean;
        status?: SubmissionStatus;
        percent?: number | null;
        passed?: boolean | null;
        passThreshold?: number;
        pendingReview?: boolean;
    };
}

/** Progression d'un étudiant sur un exercice (calculée par l'API). */
export interface ExerciseProgress {
    exercise_id: string;
    title: string;
    type: ExerciseType;
    notion_id: string | null;
    objectiveIds: string[];
    isCheckpoint: boolean;
    attempts: number;
    bestPercent: number | null;
    passed: boolean | null;
    pending: boolean;
    repeatedFailure: boolean;
    checkpointCleared: boolean;
}

/** Progression d'un étudiant sur un cours : points d'étape et révisions recommandées. */
export interface LearningPathProgress {
    exercises: ExerciseProgress[];
    notionsToReview: { notion_id: string; failedExerciseIds: string[] }[];
    exercisesToReview: string[];
}

/** Soumission vue par l'enseignant dans la file de correction. */
export interface ReviewSubmission extends Submission {
    classroom_id: string | null;
    ai_score: number | null;
    ai_feedback: string | null;
    reviewed_at: string | null;
    grade_history: { score: number | null; feedback: string | null; status: SubmissionStatus | null; changed_at: string; reason: string | null }[];
    exercise: {
        id: string;
        type: ExerciseType;
        title: string;
        description?: string | null;
        parameters: any;
        settings?: ExerciseSettings | null;
    };
    student: { user_id: string; firstname: string; lastname: string; email: string };
}

class ExerciseService {
    // Les headers sont maintenant gérés par authenticatedFetch

    /**
     * Récupère les exercices avec filtres optionnels par granule (mode enseignant)
     */
    async getExercises(filters?: {
        project_id?: string;
        part_id?: string;
        chapter_id?: string;
        para_id?: string;
        notion_id?: string;
    }): Promise<Exercise[]> {
        const params = new URLSearchParams();
        if (filters?.project_id) params.set('project_id', filters.project_id);
        if (filters?.part_id) params.set('part_id', filters.part_id);
        if (filters?.chapter_id) params.set('chapter_id', filters.chapter_id);
        if (filters?.para_id) params.set('para_id', filters.para_id);
        if (filters?.notion_id) params.set('notion_id', filters.notion_id);

        const queryString = params.toString();
        const url = apiUrl(withQuery(API_ROUTES.exercises.list, queryString));

        const response = await authenticatedFetch(url);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Erreur lors de la récupération des exercices');
        const raw = data.data?.exercises ?? data.data ?? [];
        return Array.isArray(raw) ? raw : [];
    }

    /**
     * Récupère tous les exercices d'un projet (mode étudiant, sans réponses)
     */
    async getProjectExercises(projectId: string): Promise<Exercise[]> {
        const url = apiUrl(withQuery(API_ROUTES.exercises.list, `project_id=${projectId}&mode=student`));
        const response = await authenticatedFetch(url);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Erreur');
        const raw = data.data?.exercises ?? data.data ?? [];
        return Array.isArray(raw) ? raw : [];
    }

    /**
     * Crée un nouvel exercice
     */
    async createExercise(exerciseData: {
        // ...
    }): Promise<Exercise> {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.exercises.list), {
            method: 'POST',
            body: JSON.stringify(exerciseData),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Erreur lors de la création');
        return data.data.exercise;
    }

    /**
     * Modifie un exercice existant
     */
    async updateExercise(id: string, updates: {
        title?: string;
        parameters?: any;
        settings?: any;
    }): Promise<Exercise> {
        const url = apiUrl(API_ROUTES.exercises.detail(id));
        const response = await authenticatedFetch(url, {
            method: 'PUT',
            body: JSON.stringify(updates),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Erreur lors de la modification');
        return data.data.exercise;
    }

    /**
     * Supprime un exercice
     */
    async deleteExercise(exerciseId: string): Promise<void> {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.exercises.detail(exerciseId)), {
            method: 'DELETE',
        });
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || 'Erreur lors de la suppression');
        }
    }

    /**
     * Soumettre une réponse à un exercice
     */
    async submitAnswer(exerciseId: string, answers: any, classroomId?: string): Promise<SubmissionResult> {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.submissions), {
            method: 'POST',
            body: JSON.stringify({ exercise_id: exerciseId, answers, ...(classroomId && { classroom_id: classroomId }) }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Erreur lors de la soumission');
        return data.data;
    }

    /**
     * Récupère les soumissions de l'étudiant connecté
     */
    async getMySubmissions(filters?: {
        exercise_id?: string;
        project_id?: string;
        classroom_id?: string;
    }): Promise<Submission[]> {
        return (await this.getMyProgress(filters)).submissions;
    }

    /**
     * Soumissions de l'étudiant connecté et, avec project_id, sa progression
     * (points d'étape, notions à réviser). classroom_id applique le seuil de la classe.
     */
    async getMyProgress(filters?: {
        exercise_id?: string;
        project_id?: string;
        classroom_id?: string;
    }): Promise<{ submissions: Submission[]; progress: LearningPathProgress | null }> {
        const params = new URLSearchParams();
        if (filters?.exercise_id) params.set('exercise_id', filters.exercise_id);
        if (filters?.project_id) params.set('project_id', filters.project_id);
        if (filters?.classroom_id) params.set('classroom_id', filters.classroom_id);

        const queryString = params.toString();
        const url = apiUrl(withQuery(API_ROUTES.submissions, queryString));

        const response = await authenticatedFetch(url);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Erreur');
        const raw = data.data?.submissions ?? data.data ?? [];
        return {
            submissions: Array.isArray(raw) ? raw : [],
            progress: data.data?.progress ?? null,
        };
    }

    /**
     * File de correction de l'enseignant : soumissions des inscrits de la classe.
     * @param review - pending (à corriger), graded (déjà notées) ou all
     */
    async getReviewQueue(classroomId: string, review: 'pending' | 'graded' | 'all' = 'pending'): Promise<ReviewSubmission[]> {
        const params = new URLSearchParams({ classroom_id: classroomId, review });
        const response = await authenticatedFetch(apiUrl(withQuery(API_ROUTES.submissions, params)));
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Erreur lors du chargement des copies');
        const raw = data.data?.submissions ?? [];
        return Array.isArray(raw) ? raw : [];
    }

    /**
     * Valide la note proposée par l'IA (accept_ai) ou fixe une note ; sur une copie déjà notée,
     * c'est une révision (l'ancienne note est conservée).
     */
    async reviewSubmission(input: {
        submission_id: string;
        classroom_id?: string;
        accept_ai?: boolean;
        score?: number;
        /** Absent : l'API garde le commentaire de l'enseignant et retire un commentaire automatique. */
        feedback?: string | null;
        reason?: string;
        /** État de la copie vu par l'enseignant : 409 s'il a changé (autre onglet, double clic). */
        expected_status?: ReviewSubmission['status'];
        expected_score?: number | null;
    }): Promise<{ submission: ReviewSubmission; revision: boolean; unchanged?: boolean }> {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.submissions), {
            method: 'PATCH',
            body: JSON.stringify(input),
        });
        const data = await response.json();
        if (!response.ok) {
            // Le code HTTP accompagne l'erreur : 409 = copie corrigée entre-temps (autre onglet, double clic)
            throw Object.assign(new Error(data.message || 'Erreur lors de la validation de la note'), { status: response.status });
        }
        return data.data;
    }

    /**
     * Met à jour l'ordre des exercices
     */
    async reorderExercises(exerciseIds: string[]): Promise<void> {
        const response = await authenticatedFetch(apiUrl(API_ROUTES.exercises.list), {
            method: 'PATCH',
            body: JSON.stringify({ exerciseIds }),
        });
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || 'Erreur lors du réordonnancement');
        }
    }
}

export const exerciseService = new ExerciseService();

