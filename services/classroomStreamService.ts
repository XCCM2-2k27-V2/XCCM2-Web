import { authenticatedFetch } from '@/lib/apiHelper';

import { API_ROUTES, apiUrl, withQuery } from '@/lib/routes';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AnnouncementAuthor {
  user_id: string;
  firstname: string;
  lastname: string;
  profile_picture?: string;
}

export interface AnnouncementComment {
  id: string;
  content: string;
  created_at: string;
  author: AnnouncementAuthor;
}

export interface Announcement {
  id: string;
  content: string;
  created_at: string;
  updated_at: string;
  author: AnnouncementAuthor;
  comments: AnnouncementComment[];
}

export interface Assignment {
  id: string;
  title: string;
  description?: string;
  due_date?: string;
  type: 'TEXT' | 'FILE';
  attachment_url?: string;
  attachment_name?: string;
  /** Barème (« noté sur ») ; null ou absent = 20. */
  max_points?: number | null;
  created_at: string;
  _count: { submissions: number };
  submissions: AssignmentSubmission[];
}

export interface AssignmentSubmission {
  id: string;
  content: string;
  score?: number;
  feedback?: string;
  submitted_at: string;
  student?: AnnouncementAuthor;
}

export interface Notification {
  id: string;
  type: 'NEW_ASSIGNMENT' | 'COURSE_UPDATE' | 'NEW_ANNOUNCEMENT' | 'PROJECT_INVITATION' | 'DROPOUT_ALERT' | 'DROPOUT_REMINDER';
  message: string;
  link?: string;
  is_read: boolean;
  created_at: string;
}

// ─── Announcements ───────────────────────────────────────────────────────────

class ClassroomStreamService {
  async getAnnouncements(classId: string): Promise<Announcement[]> {
    const res = await authenticatedFetch(apiUrl(API_ROUTES.classrooms.announcements(classId)));
    if (!res.ok) throw new Error('Erreur récupération annonces');
    const json = await res.json();
    return json.data.announcements;
  }

  async postAnnouncement(classId: string, content: string): Promise<Announcement> {
    const res = await authenticatedFetch(apiUrl(API_ROUTES.classrooms.announcements(classId)), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (!res.ok) throw new Error('Erreur publication annonce');
    const json = await res.json();
    return json.data.announcement;
  }

  async postComment(classId: string, announcementId: string, content: string): Promise<AnnouncementComment> {
    const res = await authenticatedFetch(
      apiUrl(API_ROUTES.classrooms.announcementComments(classId, announcementId)),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      }
    );
    if (!res.ok) throw new Error('Erreur ajout commentaire');
    const json = await res.json();
    return json.data.comment;
  }

  async deleteComment(classId: string, announcementId: string, commentId: string): Promise<void> {
    const res = await authenticatedFetch(
      apiUrl(withQuery(API_ROUTES.classrooms.announcementComments(classId, announcementId), `commentId=${commentId}`)),
      { method: 'DELETE' }
    );
    if (!res.ok) throw new Error('Erreur suppression commentaire');
  }

  // ─── Assignments ────────────────────────────────────────────────────────────

  async getAssignments(classId: string): Promise<{ assignments: Assignment[]; isTeacher: boolean }> {
    const res = await authenticatedFetch(apiUrl(API_ROUTES.classrooms.assignments(classId)));
    if (!res.ok) throw new Error('Erreur récupération devoirs');
    const json = await res.json();
    return json.data;
  }

  async createAssignment(
    classId: string,
    payload: { title: string; description?: string; due_date?: string; type: 'TEXT' | 'FILE'; attachment_url?: string; attachment_name?: string; max_points?: number }
  ): Promise<Assignment> {
    const res = await authenticatedFetch(apiUrl(API_ROUTES.classrooms.assignments(classId)), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Erreur création devoir');
    const json = await res.json();
    return json.data.assignment;
  }

  async submitAssignment(classId: string, assignmentId: string, content: string): Promise<AssignmentSubmission> {
    const res = await authenticatedFetch(
      apiUrl(API_ROUTES.classrooms.assignmentSubmit(classId, assignmentId)),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      }
    );
    if (!res.ok) throw new Error('Erreur soumission devoir');
    const json = await res.json();
    return json.data.submission;
  }

  async gradeSubmission(
    classId: string,
    assignmentId: string,
    submissionId: string,
    score: number,
    feedback?: string
  ): Promise<AssignmentSubmission> {
    const res = await authenticatedFetch(
      apiUrl(API_ROUTES.classrooms.assignmentSubmit(classId, assignmentId)),
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId, score, feedback }),
      }
    );
    if (!res.ok) throw new Error('Erreur notation');
    const json = await res.json();
    return json.data.submission;
  }

  async uploadFile(file: File): Promise<{ url: string }> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await authenticatedFetch(apiUrl(API_ROUTES.upload), {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error('Erreur upload fichier');
    const json = await res.json();
    return { url: json.data.url };
  }

  // ─── Notifications ──────────────────────────────────────────────────────────

  async getNotifications(): Promise<{ notifications: Notification[]; unreadCount: number }> {
    const res = await authenticatedFetch(apiUrl(API_ROUTES.notifications));
    if (!res.ok) throw new Error('Erreur récupération notifications');
    const json = await res.json();
    return json.data;
  }

  async markAllRead(): Promise<void> {
    await authenticatedFetch(apiUrl(API_ROUTES.notifications), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
  }

  async markRead(notificationId: string): Promise<void> {
    await authenticatedFetch(apiUrl(API_ROUTES.notifications), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notificationId }),
    });
  }
}

export const classroomStreamService = new ClassroomStreamService();
