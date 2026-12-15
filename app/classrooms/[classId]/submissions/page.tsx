'use client';

import { useParams } from 'next/navigation';
import SubmissionReview from '@/components/Classroom/SubmissionReview';

/** Correction des copies de la classe (enseignant) : lien de la notification « copie à corriger ». */
export default function ClassroomSubmissionsPage() {
    const { classId } = useParams<{ classId: string }>();
    return <SubmissionReview classId={classId} />;
}
