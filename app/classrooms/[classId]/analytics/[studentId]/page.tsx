'use client';

import { PAGES, API_ROUTES } from '@/lib/routes';
import { useParams } from 'next/navigation';
import { StudentProgressView } from '../StudentProgressView';

/** Fiche de suivi d'un étudiant, réservée à l'enseignant de la classe. */
export default function StudentAnalyticsPage() {
    const { classId, studentId } = useParams<{ classId: string; studentId: string }>();
    return (
        <StudentProgressView
            mode="teacher"
            endpoint={API_ROUTES.classrooms.analyticsStudent(classId, studentId)}
            backHref={PAGES.classroomAnalytics(classId)}
            backLabel="Retour au tableau de bord"
        />
    );
}
