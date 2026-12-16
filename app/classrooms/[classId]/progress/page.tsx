'use client';

import { PAGES, API_ROUTES } from '@/lib/routes';
import { useParams } from 'next/navigation';
import { StudentProgressView } from '../analytics/StudentProgressView';

/** « Ma progression » : l'étudiant consulte son propre suivi dans la classe. */
export default function MyProgressPage() {
    const { classId } = useParams<{ classId: string }>();
    return (
        <StudentProgressView
            mode="student"
            endpoint={API_ROUTES.classrooms.myProgress(classId)}
            backHref={PAGES.classroom(classId)}
            backLabel="Retour à la classe"
        />
    );
}
