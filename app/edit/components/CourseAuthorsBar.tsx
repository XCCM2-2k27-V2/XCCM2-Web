import React from 'react';
import { PenLine, Crown } from 'lucide-react';
import type { CourseAuthorship } from '@/services/granuleRevisionService';
import AuthorAvatar, { authorName, shortDate } from './AuthorAvatar';

/**
 * Module 8 — « Qui a édité ce cours » : distingue l'auteur initial du cours
 * des personnes qui l'ont modifié ensuite (nombre de modifications, dernière date).
 */
export default function CourseAuthorsBar({ course, onOpenHistory }: {
  course: CourseAuthorship | null;
  onOpenHistory?: () => void;
}) {
  if (!course?.original_author) return null;
  const author = course.original_author;
  const editors = course.contributors ?? [];

  return (
    <section
      aria-label="Auteurs du cours"
      className="mx-1 mb-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-gray-200 bg-white/70 px-3 py-2 text-xs dark:border-gray-700 dark:bg-gray-900/40"
    >
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#99334C]/10 px-2 py-0.5 font-semibold text-[#99334C]">
          <Crown className="h-3 w-3" aria-hidden="true" />
          Auteur initial
        </span>
        <AuthorAvatar author={author} className="w-5 h-5 text-[9px]" />
        <span className="font-medium text-gray-800 dark:text-gray-100">{authorName(author)}</span>
        {course.created_at && (
          <span className="text-gray-400">· créé le {new Date(course.created_at).toLocaleDateString('fr-FR')}</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
          <PenLine className="h-3 w-3" aria-hidden="true" />
          Modifié ensuite par
        </span>
        {editors.length === 0 ? (
          <span className="text-gray-400">personne d'autre pour l'instant</span>
        ) : (
          editors.map((c) => (
            <span
              key={c.author.user_id}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-gray-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-gray-200"
              title={`${c.edits} modification${c.edits > 1 ? 's' : ''} · dernière le ${shortDate(c.last_modified_at)}`}
            >
              <AuthorAvatar author={c.author} />
              {authorName(c.author)}
              <span className="text-gray-400">· {c.edits} modif.</span>
            </span>
          ))
        )}
      </div>

      {onOpenHistory && (
        <button
          type="button"
          onClick={onOpenHistory}
          className="ml-auto text-[11px] text-gray-400 underline-offset-2 hover:text-[#99334C] hover:underline"
        >
          Voir qui a fait quoi
        </button>
      )}
    </section>
  );
}
