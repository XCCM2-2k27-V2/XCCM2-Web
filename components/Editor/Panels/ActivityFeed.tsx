"use client";

/**
 * Module 8 — Journal d'activité du projet : qui a modifié quoi, quand.
 * Filtrable par contributeur et par type d'action ; un clic sur un événement
 * ouvre le granule concerné dans l'éditeur.
 */

import React from 'react';
import { FilePen, History, MessageSquare, RefreshCw, UserPlus } from 'lucide-react';
import {
  ActivityContributor,
  ActivityEvent,
  ActivityType,
  activityService,
} from '@/services/activityService';
import { AUTHOR_COLORS } from '@/lib/authorship';

const TYPE_META: Record<ActivityType, { label: string; icon: React.ElementType }> = {
  notion_edit: { label: 'Modifications', icon: FilePen },
  version: { label: 'Versions', icon: History },
  comment: { label: 'Commentaires', icon: MessageSquare },
  member_joined: { label: 'Arrivées', icon: UserPlus },
};

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Propriétaire',
  EDITOR: 'Éditeur',
  COMMENTATOR: 'Commentateur',
  VIEWER: 'Lecteur',
};

function fullName(u?: { firstname: string; lastname: string } | null) {
  return u ? `${u.firstname} ${u.lastname}`.trim() : 'Inconnu';
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Aujourd'hui";
  if (d.toDateString() === yesterday.toDateString()) return 'Hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function describe(e: ActivityEvent): string {
  switch (e.type) {
    case 'notion_edit':
      return `a modifié la notion « ${e.granule?.name ?? '?'} »`;
    case 'version':
      return `a enregistré la version « ${e.version?.label || 'sans nom'} »`;
    case 'comment':
      return e.comment?.is_reply
        ? `a répondu à un commentaire${e.granule ? ` sur « ${e.granule.name} »` : ''}`
        : `a commenté${e.granule ? ` « ${e.granule.name} »` : ' le projet'}`;
    case 'member_joined':
      return `a rejoint le projet (${ROLE_LABEL[e.role ?? ''] ?? e.role})`;
    default:
      return '';
  }
}

interface ActivityFeedProps {
  projectName: string;
  /** Ouvre un granule dans l'éditeur. */
  onOpenGranule?: (granule: { type: string; id: string }) => void;
}

const ActivityFeed: React.FC<ActivityFeedProps> = ({ projectName, onOpenGranule }) => {
  const [events, setEvents] = React.useState<ActivityEvent[]>([]);
  const [contributors, setContributors] = React.useState<ActivityContributor[]>([]);
  const [author, setAuthor] = React.useState('');
  const [type, setType] = React.useState<ActivityType | ''>('');
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!projectName) return;
    try {
      setIsLoading(true);
      setError(null);
      const data = await activityService.list(projectName, { author: author || undefined, type: type || undefined, limit: 200 });
      setEvents(data.events);
      setContributors(data.contributors);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur chargement de l'activité");
    } finally {
      setIsLoading(false);
    }
  }, [projectName, author, type]);

  React.useEffect(() => { load(); }, [load]);

  const colorOf = React.useCallback(
    (userId?: string) => {
      const idx = contributors.findIndex((c) => c.user_id === userId);
      return AUTHOR_COLORS[(idx < 0 ? 0 : idx) % AUTHOR_COLORS.length];
    },
    [contributors]
  );

  const groups = React.useMemo(() => {
    const out: { day: string; items: ActivityEvent[] }[] = [];
    for (const e of events) {
      const day = dayLabel(e.at);
      if (out.length === 0 || out[out.length - 1].day !== day) out.push({ day, items: [] });
      out[out.length - 1].items.push(e);
    }
    return out;
  }, [events]);

  return (
    <div className="flex flex-col gap-3 text-sm">
      {/* Contributeurs */}
      {contributors.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setAuthor('')}
            className={`px-2 py-1 rounded-full text-[11px] border ${author === '' ? 'border-[#99334C] text-[#99334C] bg-[#99334C]/5' : 'border-gray-200 text-gray-600'}`}
          >
            Tout le monde
          </button>
          {contributors.map((c) => {
            const color = colorOf(c.user_id);
            const active = author === c.user_id;
            return (
              <button
                key={c.user_id}
                onClick={() => setAuthor(active ? '' : c.user_id)}
                title={ROLE_LABEL[c.role]}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] border ${active ? `${color.ring} ring-2 border-transparent` : 'border-gray-200'} text-gray-700`}
              >
                <span className={`w-2 h-2 rounded-full ${color.dot}`} />
                {fullName(c)}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ActivityType | '')}
          className="flex-1 px-2 py-1.5 border border-gray-200 rounded-lg text-xs text-gray-900"
        >
          <option value="">Toutes les actions</option>
          {(Object.keys(TYPE_META) as ActivityType[]).map((t) => (
            <option key={t} value={t}>{TYPE_META[t].label}</option>
          ))}
        </select>
        <button onClick={load} title="Actualiser" className="p-1.5 rounded-lg text-gray-400 hover:text-[#99334C] hover:bg-gray-100">
          <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {error ? (
        <p className="text-xs text-red-600">{error}</p>
      ) : isLoading && events.length === 0 ? (
        <p className="text-xs text-gray-500 italic">Chargement de l&apos;activité...</p>
      ) : events.length === 0 ? (
        <p className="text-xs text-gray-500">Aucune activité pour ces filtres.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <div key={g.day}>
              <p className="text-[10px] uppercase tracking-wide font-bold text-gray-400 mb-2">{g.day}</p>
              <ol className="relative border-l border-gray-200 ml-2 space-y-3">
                {g.items.map((e) => {
                  const Icon = TYPE_META[e.type]?.icon ?? FilePen;
                  const color = colorOf(e.author?.user_id);
                  const clickable = !!(onOpenGranule && e.granule?.id);
                  return (
                    <li key={e.id} className="ml-4">
                      <span className={`absolute -left-[9px] flex items-center justify-center w-[18px] h-[18px] rounded-full bg-white border border-gray-200`}>
                        <Icon size={10} className="text-gray-500" />
                      </span>
                      <button
                        disabled={!clickable}
                        onClick={() => clickable && onOpenGranule!({ type: e.granule!.type, id: e.granule!.id })}
                        className={`w-full text-left rounded-lg p-2 ${clickable ? 'hover:bg-gray-50 cursor-pointer' : 'cursor-default'}`}
                        title={clickable ? `Ouvrir : ${e.granule!.path}` : undefined}
                      >
                        <p className="text-xs text-gray-800">
                          <span className={`inline-block w-2 h-2 rounded-full mr-1 ${color.dot}`} />
                          <span className="font-semibold">{fullName(e.author)}</span> {describe(e)}
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {new Date(e.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          {e.granule?.path && e.type !== 'member_joined' ? ` · ${e.granule.path}` : ''}
                        </p>
                        {e.type === 'notion_edit' && (
                          <div className="mt-1 space-y-0.5">
                            <p className="text-[10px]">
                              <span className="text-green-700 font-semibold">+{e.added ?? 0}</span>{' '}
                              <span className="text-red-600 font-semibold">−{e.removed ?? 0}</span>{' '}
                              <span className="text-gray-400">mots</span>
                            </p>
                            {e.addedPreview && (
                              <p className="text-[11px] text-green-800 bg-green-50 rounded px-1.5 py-0.5 line-clamp-2">+ {e.addedPreview}</p>
                            )}
                            {e.removedPreview && (
                              <p className="text-[11px] text-red-700 bg-red-50 rounded px-1.5 py-0.5 line-through line-clamp-2">− {e.removedPreview}</p>
                            )}
                          </div>
                        )}
                        {e.type === 'comment' && e.comment && (
                          <div className="mt-1 space-y-0.5">
                            {e.comment.anchor_text && (
                              <p className="text-[11px] italic text-gray-500 border-l-2 border-amber-300 pl-1.5 line-clamp-1">« {e.comment.anchor_text} »</p>
                            )}
                            <p className="text-[11px] text-gray-700 line-clamp-2">{e.comment.excerpt}</p>
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ActivityFeed;
