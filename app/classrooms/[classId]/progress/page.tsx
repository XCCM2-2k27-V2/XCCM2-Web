'use client';

import { useParams } from 'next/navigation';
import { StudentProgressView } from '../analytics/StudentProgressView';

/** « Ma progression » : l'étudiant consulte son propre suivi dans la classe. */
export default function MyProgressPage() {
    const { classId } = useParams<{ classId: string }>();
    return (
        <StudentProgressView
            mode="student"
            endpoint={`/api/classrooms/${classId}/my-progress`}
            backHref={`/classrooms/${classId}`}
            backLabel="Retour à la classe"
        />
    );
}
