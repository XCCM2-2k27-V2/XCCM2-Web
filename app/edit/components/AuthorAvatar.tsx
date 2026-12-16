import React from 'react';
import type { RevisionAuthor } from '@/services/granuleRevisionService';
import { mediaUrl } from '@/lib/routes';

/** Pastille ronde : photo de profil ou initiales. */
export default function AuthorAvatar({ author, className = 'w-4 h-4 text-[8px]', ring = '' }: {
  author: RevisionAuthor;
  className?: string;
  ring?: string;
}) {
  const initials = `${author.firstname?.[0] ?? ''}${author.lastname?.[0] ?? ''}`.toUpperCase() || '?';
  return author.profile_picture ? (
    <img src={mediaUrl(author.profile_picture)} alt="" className={`${className} ${ring} rounded-full object-cover shrink-0`} />
  ) : (
    <span
      aria-hidden="true"
      className={`${className} ${ring} rounded-full bg-[#99334C] flex items-center justify-center text-white font-bold shrink-0`}
    >
      {initials}
    </span>
  );
}

export const authorName = (a: RevisionAuthor) => `${a.firstname} ${a.lastname}`.trim();

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
