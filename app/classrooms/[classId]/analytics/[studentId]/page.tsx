'use client';

import { useParams } from 'next/navigation';
import { StudentProgressView } from '../StudentProgressView';

/** Fiche de suivi d'un étudiant, réservée à l'enseignant de la classe. */
export default function StudentAnalyticsPage() {
    const { classId, studentId } = useParams<{ classId: string; studentId: string }>();
    return (
        <StudentProgressView
            mode="teacher"
            endpoint={`/api/classrooms/${classId}/analytics/students/${studentId}`}
            backHref={`/classrooms/${classId}/analytics`}
            backLabel="Retour au tableau de bord"
        />
    );
}
