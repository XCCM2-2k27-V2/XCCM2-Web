"use client";

/**
 * Module 8 — Différence entre deux versions d'une notion, colorée par auteur :
 * mots ajoutés surlignés de la couleur de leur auteur, mots retirés barrés
 * de la couleur de la personne qui les a retirés.
 */

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { AttributedDiff, BLOCK_BREAK, DiffToken, UNKNOWN_ID } from '@/lib/authorship';

export interface AuthorColor {
  highlight: string;
  dot: string;
  ring: string;
  strike: string;
}

const UNKNOWN_COLOR: AuthorColor = {
  highlight: 'bg-gray-200 dark:bg-gray-600/40',
  dot: 'bg-gray-400',
  ring: 'ring-gray-400',
  strike: 'decoration-gray-500 text-gray-600',
};

function fmt(iso?: string) {
  return iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
}

interface Props {
  diff: AttributedDiff;
  colorOf: (userId: string) => AuthorColor;
}

export default function AttributedDiffView({ diff, colorOf }: Props) {
  const [focus, setFocus] = React.useState<string | null>(null);
  const [onlyChanges, setOnlyChanges] = React.useState(false);

  const color = (id?: string) => (!id || id === UNKNOWN_ID ? UNKNOWN_COLOR : colorOf(id));
  const name = (id?: string) => {
    const a = id ? diff.authors.get(id) : undefined;
    return a ? `${a.firstname} ${a.lastname}`.trim() : 'Auteur inconnu';
  };

  // Découpage en paragraphes
  const paragraphs = React.useMemo(() => {
    const out: DiffToken[][] = [[]];
    for (const t of diff.tokens) {
      if (t.text === BLOCK_BREAK) {
        if (t.status === 'kept' || out[out.length - 1].length) out.push([]);
        continue;
      }
      out[out.length - 1].push(t);
    }
    return out.filter((p) => p.length > 0);
  }, [diff.tokens]);

  const visible = onlyChanges ? paragraphs.filter((p) => p.some((t) => t.status !== 'kept')) : paragraphs;

  return (
    <div className="space-y-3">
      {/* Légende : qui a ajouté / retiré combien */}
      <div className="flex flex-wrap items-center gap-2">
        {diff.stats.length === 0 && <span className="text-xs text-gray-500 italic">Aucun mot ajouté ni retiré.</span>}
        {diff.stats.map((s) => {
          const c = color(s.author.user_id);
          const active = focus === s.author.user_id;
          return (
            <button
              key={s.author.user_id}
              onClick={() => setFocus(active ? null : s.author.user_id)}
              title={active ? 'Afficher tout le monde' : `Ne mettre en valeur que ${name(s.author.user_id)}`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border ${active ? `ring-2 ${c.ring} border-transparent` : 'border-gray-200'} bg-white dark:bg-gray-900`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${c.dot}`} />
              <span className="font-semibold text-gray-800 dark:text-gray-100">{name(s.author.user_id)}</span>
              <span className="inline-flex items-center text-green-700"><Plus size={11} />{s.added}</span>
              <span className="inline-flex items-center text-red-600"><Minus size={11} />{s.removed}</span>
            </button>
          );
        })}
        <label className="ml-auto inline-flex items-center gap-1 text-[11px] text-gray-500 cursor-pointer">
          <input type="checkbox" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} className="accent-[#99334C]" />
          Seulement les paragraphes modifiés
        </label>
      </div>
      <p className="text-[11px] text-gray-500">
        <span className="px-1 rounded bg-gray-200">surligné</span> = ajouté par la personne de cette couleur ·{' '}
        <span className="line-through decoration-2">barré</span> = retiré par la personne de cette couleur. Survolez un mot pour le détail.
      </p>

      {/* Texte */}
      <div className="rounded-xl border border-gray-100 p-4 text-sm leading-7 text-gray-800 dark:text-gray-100 space-y-3">
        {visible.map((para, i) => (
          <p key={i}>
            {para.map((t, j) => {
              const space = j > 0 ? ' ' : '';
              if (t.status === 'kept') {
                return <React.Fragment key={j}>{space}<span className={focus ? 'opacity-50' : ''}>{t.text}</span></React.Fragment>;
              }
              const who = t.status === 'added' ? t.addedBy : t.removedBy;
              const when = t.status === 'added' ? t.addedAt : t.removedAt;
              const dim = focus && focus !== who;
              const c = color(who);
              const title = `${t.status === 'added' ? 'Ajouté' : 'Retiré'} par ${name(who)}${when ? ` · ${fmt(when)}` : ''}`;
              return (
                <React.Fragment key={j}>
                  {space}
                  {t.status === 'added' ? (
                    <span title={title} className={`rounded px-0.5 ${dim ? 'opacity-40' : c.highlight}`}>{t.text}</span>
                  ) : (
                    <span title={title} className={`line-through decoration-2 ${dim ? 'opacity-40 text-gray-400' : c.strike}`}>{t.text}</span>
                  )}
                </React.Fragment>
              );
            })}
          </p>
        ))}
      </div>
    </div>
  );
}
