"use client";

/**
 * Module 8 — « Qui a fait quoi » : le texte d'une notion surligné par auteur.
 * Survol d'un passage : auteur et date. Clic sur un auteur de la légende :
 * ne garder que ses passages en couleur.
 */

import React from 'react';
import { Users } from 'lucide-react';
import {
  AUTHOR_COLORS,
  BLOCK_BREAK,
  ORIGIN_ID,
  colorIndexFor,
  computeAuthorship,
  type AttributedToken,
  type AuthorInfo,
  type AuthorshipRevision,
} from '@/lib/authorship';

interface AuthorshipViewProps {
  revisions: AuthorshipRevision[];
  creator?: AuthorInfo | null;
  /** Contenu actuel de la notion (si connu). */
  currentHtml?: string | null;
}

function fullName(a?: AuthorInfo) {
  if (!a) return 'Inconnu';
  return `${a.firstname} ${a.lastname}`.trim();
}

function formatDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Regroupe les mots consécutifs d'un même auteur et d'un même ajout en passages. */
function toRuns(tokens: AttributedToken[]) {
  const blocks: Array<Array<{ authorId: string; at?: string; text: string }>> = [[]];
  for (const t of tokens) {
    if (t.text === BLOCK_BREAK) {
      blocks.push([]);
      continue;
    }
    const block = blocks[blocks.length - 1];
    const last = block[block.length - 1];
    if (last && last.authorId === t.authorId && last.at === t.at) last.text += ` ${t.text}`;
    else block.push({ authorId: t.authorId, at: t.at, text: t.text });
  }
  return blocks.filter((b) => b.length > 0);
}

export function AuthorshipView({ revisions, creator, currentHtml }: AuthorshipViewProps) {
  const [focused, setFocused] = React.useState<string | null>(null);
  const { tokens, authors, stats } = React.useMemo(
    () => computeAuthorship(revisions, creator, currentHtml),
    [revisions, creator, currentHtml]
  );
  const blocks = React.useMemo(() => toRuns(tokens), [tokens]);

  if (tokens.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400 italic">Cette notion est vide.</p>;
  }

  return (
    <div className="space-y-4">
      {/* Légende : contribution de chaque auteur */}
      <div>
        <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" /> Contributions
          <span className="normal-case font-normal tracking-normal">· cliquez sur un auteur pour isoler ses passages</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {stats.map((s) => {
            const color = AUTHOR_COLORS[colorIndexFor(stats, s.author.user_id)];
            const isFocused = focused === s.author.user_id;
            const isOrigin = s.author.user_id === ORIGIN_ID || (creator && s.author.user_id === creator.user_id && !s.lastAt);
            return (
              <button
                key={s.author.user_id}
                type="button"
                onClick={() => setFocused(isFocused ? null : s.author.user_id)}
                aria-pressed={isFocused}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                  isFocused
                    ? `border-transparent ring-2 ${color.ring} bg-white dark:bg-white/10`
                    : 'border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5'
                } ${focused && !isFocused ? 'opacity-50' : ''}`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${color.dot}`} />
                <span className="font-semibold">{fullName(s.author)}</span>
                <span className="text-gray-500 dark:text-gray-400">
                  {s.percent} % · {s.words} mot{s.words > 1 ? 's' : ''}
                  {isOrigin ? ' · origine' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Texte surligné */}
      <div className="rounded-xl border border-gray-200 dark:border-white/10 p-4 text-sm leading-7 text-gray-800 dark:text-gray-200 space-y-3 max-h-[46vh] overflow-y-auto">
        {blocks.map((runs, bi) => (
          <p key={bi}>
            {runs.map((run, ri) => {
              const color = AUTHOR_COLORS[colorIndexFor(stats, run.authorId)];
              const dimmed = focused !== null && focused !== run.authorId;
              const author = authors.get(run.authorId);
              const tip = run.at
                ? `Écrit par ${fullName(author)} · ${formatDate(run.at)}`
                : `Texte d'origine · ${fullName(author)}`;
              return (
                <React.Fragment key={ri}>
                  <span
                    title={tip}
                    className={`rounded px-0.5 py-0.5 box-decoration-clone transition-colors ${dimmed ? 'bg-transparent text-gray-400 dark:text-gray-600' : color.highlight}`}
                  >
                    {run.text}
                  </span>{' '}
                </React.Fragment>
              );
            })}
          </p>
        ))}
      </div>
      <p className="text-[11px] text-gray-400 dark:text-gray-500">
        Survolez un passage pour voir qui l&apos;a écrit et quand. L&apos;attribution repose sur les {revisions.length} dernière(s)
        modification(s) enregistrée(s) ; le texte plus ancien revient à l&apos;auteur d&apos;origine de la notion.
      </p>
    </div>
  );
}

export default AuthorshipView;
