"use client";

/**
 * Module 8 — Explorateur de versions (fenêtre plein écran)
 *  - « Ouvrir » : parcourir une ancienne version en lecture seule (arbre + contenu).
 *  - « Comparer » : différences entre deux versions + qui a modifié chaque notion
 *    entre les deux dates (d'après l'historique des modifications).
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Eye, FileText, GitCompare, Loader2, RotateCcw, Users, X } from 'lucide-react';
import {
  FlatGranule,
  GranuleChange,
  ProjectRevisionSummary,
  SnapshotPart,
  compareStructures,
  fetchCurrentStructure,
  flattenStructure,
  projectRevisionService,
} from '@/services/projectRevisionService';
import { ActivityUser, activityService, ActivityEvent } from '@/services/activityService';
import { DiffView } from '@/components/Editor/NotionHistoryPanel';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import { AUTHOR_COLORS, computeAttributedDiff, AttributedDiff } from '@/lib/authorship';
import { granuleRevisionService } from '@/services/granuleRevisionService';
import AttributedDiffView from '@/components/Editor/AttributedDiffView';

export const CURRENT_VERSION = '__current__';

export type ExplorerMode =
  | { kind: 'view'; id: string }
  | { kind: 'compare'; from: string; to: string };

const KIND_LABEL: Record<FlatGranule['kind'], string> = {
  part: 'Partie',
  chapter: 'Chapitre',
  paragraph: 'Paragraphe',
  notion: 'Notion',
};

const STATUS_STYLE: Record<GranuleChange['status'], { label: string; className: string }> = {
  added: { label: 'Ajouté', className: 'bg-green-100 text-green-700' },
  removed: { label: 'Supprimé', className: 'bg-red-100 text-red-700' },
  modified: { label: 'Modifié', className: 'bg-amber-100 text-amber-700' },
  renamed: { label: 'Renommé', className: 'bg-blue-100 text-blue-700' },
};

const INDENT: Record<FlatGranule['kind'], string> = {
  part: 'pl-2',
  chapter: 'pl-5',
  paragraph: 'pl-8',
  notion: 'pl-11',
};

interface EditorStat {
  author: ActivityUser;
  edits: number;
  added: number;
  removed: number;
  lastAt: string;
}

interface VersionExplorerProps {
  projectName: string;
  revisions: ProjectRevisionSummary[];
  mode: ExplorerMode;
  canRestore: boolean;
  onModeChange: (mode: ExplorerMode) => void;
  onRestore: (rev: ProjectRevisionSummary) => void;
  onClose: () => void;
}

function fullName(u?: { firstname: string; lastname: string } | null) {
  return u ? `${u.firstname} ${u.lastname}`.trim() : 'Inconnu';
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
}

const VersionExplorer: React.FC<VersionExplorerProps> = ({
  projectName,
  revisions,
  mode,
  canRestore,
  onModeChange,
  onRestore,
  onClose,
}) => {
  const byId = React.useMemo(() => new Map(revisions.map((r) => [r.id, r])), [revisions]);
  const cache = React.useRef(new Map<string, SnapshotPart[]>());

  const titleOf = React.useCallback(
    (id: string) => {
      if (id === CURRENT_VERSION) return 'Version actuelle';
      const rev = byId.get(id);
      return rev ? rev.label || `Version du ${formatDate(rev.created_at)}` : 'Version';
    },
    [byId]
  );
  const dateOf = React.useCallback(
    (id: string) => (id === CURRENT_VERSION ? new Date().toISOString() : byId.get(id)?.created_at ?? new Date().toISOString()),
    [byId]
  );

  const loadStructure = React.useCallback(
    async (id: string) => {
      if (id !== CURRENT_VERSION && cache.current.has(id)) return cache.current.get(id)!;
      const structure =
        id === CURRENT_VERSION
          ? await fetchCurrentStructure(projectName)
          : (await projectRevisionService.get(projectName, id)).snapshot.structure;
      if (id !== CURRENT_VERSION) cache.current.set(id, structure);
      return structure;
    },
    [projectName]
  );

  // Fermer avec Échap
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const restorable = mode.kind === 'view' && mode.id !== CURRENT_VERSION ? byId.get(mode.id) : undefined;

  const content = (
    <div className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-950 rounded-2xl shadow-2xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* En-tête */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-gray-100">
          <div className="min-w-0">
            {mode.kind === 'view' ? (
              <>
                <p className="text-xs text-gray-400 flex items-center gap-1"><Eye size={12} /> Consultation en lecture seule</p>
                <h2 className="font-bold text-gray-900 dark:text-white truncate">{titleOf(mode.id)}</h2>
                {mode.id !== CURRENT_VERSION && byId.get(mode.id) && (
                  <p className="text-[11px] text-gray-500">
                    {formatDate(byId.get(mode.id)!.created_at)}
                    {byId.get(mode.id)!.creator ? ` · enregistrée par ${fullName(byId.get(mode.id)!.creator)}` : ''}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-xs text-gray-400 flex items-center gap-1"><GitCompare size={12} /> Comparaison</p>
                <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <span className="truncate">{titleOf(mode.from)}</span>
                  <ArrowRight size={14} className="text-gray-400 shrink-0" />
                  <span className="truncate">{titleOf(mode.to)}</span>
                </h2>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {mode.kind === 'view' && mode.id !== CURRENT_VERSION && (
              <button
                onClick={() => onModeChange({ kind: 'compare', from: mode.id, to: CURRENT_VERSION })}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:border-[#99334C] hover:text-[#99334C]"
              >
                <GitCompare size={13} /> Comparer avec l&apos;actuelle
              </button>
            )}
            {mode.kind === 'compare' && mode.from !== CURRENT_VERSION && (
              <button
                onClick={() => onModeChange({ kind: 'view', id: mode.from })}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:border-[#99334C] hover:text-[#99334C]"
              >
                <Eye size={13} /> Ouvrir « {titleOf(mode.from)} »
              </button>
            )}
            {restorable && canRestore && (
              <button
                onClick={() => onRestore(restorable)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg text-white bg-[#99334C] hover:bg-[#7a283c]"
              >
                <RotateCcw size={13} /> Restaurer cette version
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100" title="Fermer (Échap)">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0">
          {mode.kind === 'view' ? (
            <SnapshotViewer key={mode.id} versionId={mode.id} loadStructure={loadStructure} />
          ) : (
            <CompareViewer
              key={`${mode.from}|${mode.to}`}
              projectName={projectName}
              from={mode.from}
              to={mode.to}
              dateOf={dateOf}
              loadStructure={loadStructure}
            />
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
};

// ── Consultation d'une version ─────────────────────────────────────────────

function SnapshotViewer({ versionId, loadStructure }: { versionId: string; loadStructure: (id: string) => Promise<SnapshotPart[]> }) {
  const [items, setItems] = React.useState<FlatGranule[] | null>(null);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    loadStructure(versionId)
      .then((structure) => {
        if (cancelled) return;
        const list = Array.from(flattenStructure(structure).values());
        setItems(list);
        setSelected(list.find((g) => g.kind === 'notion')?.id ?? list[0]?.id ?? null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Erreur de chargement'));
    return () => { cancelled = true; };
  }, [versionId, loadStructure]);

  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;
  if (!items) return <Loading />;
  if (items.length === 0) return <p className="p-6 text-sm text-gray-500">Cette version ne contient aucun granule.</p>;

  const current = items.find((g) => g.id === selected);
  const notions = items.filter((g) => g.kind === 'notion').length;

  return (
    <div className="h-full flex">
      <aside className="w-72 shrink-0 border-r border-gray-100 overflow-y-auto custom-scrollbar py-2">
        <p className="px-3 pb-2 text-[11px] text-gray-400">{items.length} granules · {notions} notions</p>
        {items.map((g) => (
          <button
            key={g.id}
            onClick={() => setSelected(g.id)}
            className={`w-full text-left pr-2 py-1.5 text-xs truncate ${INDENT[g.kind]} ${g.id === selected ? 'bg-[#99334C]/10 text-[#99334C] font-semibold' : 'text-gray-700 hover:bg-gray-50'} ${g.kind === 'part' ? 'font-bold' : ''}`}
            title={g.path}
          >
            {g.kind === 'notion' && <FileText size={11} className="inline mr-1 -mt-0.5 opacity-60" />}
            {g.title || '(sans titre)'}
          </button>
        ))}
      </aside>
      <section className="flex-1 overflow-y-auto custom-scrollbar p-6">
        {current && (
          <>
            <p className="text-[11px] text-gray-400">{KIND_LABEL[current.kind]} · {current.path}</p>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mt-1 mb-4">{current.title}</h3>
            {current.content ? (
              <div
                className="prose prose-sm max-w-none dark:prose-invert"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(current.content) }}
              />
            ) : (
              <p className="text-sm text-gray-400 italic">Aucun contenu pour ce granule dans cette version.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}

// ── Comparaison de deux versions ───────────────────────────────────────────

function CompareViewer({
  projectName,
  from,
  to,
  dateOf,
  loadStructure,
}: {
  projectName: string;
  from: string;
  to: string;
  dateOf: (id: string) => string;
  loadStructure: (id: string) => Promise<SnapshotPart[]>;
}) {
  const [changes, setChanges] = React.useState<GranuleChange[] | null>(null);
  const [edits, setEdits] = React.useState<ActivityEvent[]>([]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // L'ordre chronologique est imposé : « avant » = la plus ancienne.
  const [older, newer] = React.useMemo(
    () => (dateOf(from) <= dateOf(to) ? [from, to] : [to, from]),
    [from, to, dateOf]
  );

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [before, after] = await Promise.all([loadStructure(older), loadStructure(newer)]);
        const list = compareStructures(before, after);
        if (cancelled) return;
        setChanges(list);
        setSelected(list[0] ? `${list[0].status}-${list[0].id}` : null);
        // Qui a modifié les notions entre les deux dates ? (non bloquant)
        const activity = await activityService
          .list(projectName, { type: 'notion_edit', from: dateOf(older), to: dateOf(newer), limit: 500 })
          .catch(() => ({ events: [] as ActivityEvent[] }));
        if (!cancelled) setEdits(activity.events);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Erreur de comparaison');
      }
    })();
    return () => { cancelled = true; };
  }, [projectName, older, newer, loadStructure, dateOf]);

  // Auteurs par notion (par identifiant, et par chemin pour les notions recréées lors d'une restauration)
  const { perGranule, perAuthor } = React.useMemo(() => {
    const perGranule = new Map<string, Map<string, EditorStat>>();
    const perAuthor = new Map<string, EditorStat>();
    const add = (key: string, e: ActivityEvent) => {
      const m = perGranule.get(key) ?? new Map<string, EditorStat>();
      const s = m.get(e.author!.user_id) ?? { author: e.author!, edits: 0, added: 0, removed: 0, lastAt: e.at };
      s.edits++; s.added += e.added ?? 0; s.removed += e.removed ?? 0;
      if (e.at > s.lastAt) s.lastAt = e.at;
      m.set(e.author!.user_id, s);
      perGranule.set(key, m);
    };
    for (const e of edits) {
      if (!e.author || !e.granule) continue;
      add(`id:${e.granule.id}`, e);
      add(`path:${e.granule.path}`, e);
      const a = perAuthor.get(e.author.user_id) ?? { author: e.author, edits: 0, added: 0, removed: 0, lastAt: e.at };
      a.edits++; a.added += e.added ?? 0; a.removed += e.removed ?? 0;
      if (e.at > a.lastAt) a.lastAt = e.at;
      perAuthor.set(e.author.user_id, a);
    }
    return { perGranule, perAuthor: Array.from(perAuthor.values()).sort((x, y) => y.edits - x.edits) };
  }, [edits]);

  // Une couleur fixe par personne dans toute la fenêtre (ordre : les plus actifs d'abord)
  const colorIds = React.useRef<string[]>([]);
  for (const a of perAuthor) if (!colorIds.current.includes(a.author.user_id)) colorIds.current.push(a.author.user_id);
  const colorOf = (userId: string) => {
    if (!colorIds.current.includes(userId)) colorIds.current.push(userId);
    return AUTHOR_COLORS[colorIds.current.indexOf(userId) % AUTHOR_COLORS.length];
  };

  const editorsFor = (c: GranuleChange): EditorStat[] => {
    if (c.kind !== 'notion') return [];
    const m = perGranule.get(`id:${c.id}`) ?? perGranule.get(`path:${c.path}`);
    return m ? Array.from(m.values()).sort((x, y) => y.edits - x.edits) : [];
  };

  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;
  if (!changes) return <Loading />;

  const counts = changes.reduce<Record<string, number>>((acc, c) => { acc[c.status] = (acc[c.status] ?? 0) + 1; return acc; }, {});
  const current = changes.find((c) => `${c.status}-${c.id}` === selected);

  return (
    <div className="h-full flex flex-col">
      {/* Résumé */}
      <div className="px-5 py-3 border-b border-gray-100 flex flex-wrap items-center gap-3 text-xs">
        {changes.length === 0 ? (
          <span className="text-gray-500 italic">Aucune différence entre ces deux versions.</span>
        ) : (
          (Object.keys(STATUS_STYLE) as GranuleChange['status'][]).filter((s) => counts[s]).map((s) => (
            <span key={s} className={`px-2 py-0.5 rounded-full font-semibold ${STATUS_STYLE[s].className}`}>
              {counts[s]} {STATUS_STYLE[s].label.toLowerCase()}{counts[s] > 1 ? 's' : ''}
            </span>
          ))
        )}
        {perAuthor.length > 0 && (
          <span className="ml-auto flex items-center gap-2 flex-wrap text-gray-600">
            <Users size={13} /> Entre ces deux versions :
            {perAuthor.map((a) => (
              <span key={a.author.user_id} className="inline-flex items-center gap-1" title={`${a.edits} modification(s), +${a.added} / −${a.removed} mots`}>
                <span className={`w-2 h-2 rounded-full ${colorOf(a.author.user_id).dot}`} />
                {fullName(a.author)} ({a.edits})
              </span>
            ))}
          </span>
        )}
      </div>

      {changes.length > 0 && (
        <div className="flex-1 min-h-0 flex">
          <aside className="w-80 shrink-0 border-r border-gray-100 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {changes.map((c) => {
              const key = `${c.status}-${c.id}`;
              const who = editorsFor(c);
              return (
                <button
                  key={key}
                  onClick={() => setSelected(key)}
                  className={`w-full text-left rounded-lg p-2 border ${key === selected ? 'border-[#99334C] bg-[#99334C]/5' : 'border-transparent hover:bg-gray-50'}`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${STATUS_STYLE[c.status].className}`}>{STATUS_STYLE[c.status].label}</span>
                    <span className="text-[10px] text-gray-400">{KIND_LABEL[c.kind]}</span>
                    {who.length > 0 && (
                      <span className="ml-auto flex -space-x-1">
                        {who.slice(0, 4).map((w) => (
                          <span key={w.author.user_id} title={fullName(w.author)} className={`w-2.5 h-2.5 rounded-full border border-white ${colorOf(w.author.user_id).dot}`} />
                        ))}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-700 mt-1 break-words">
                    {c.status === 'renamed' ? `${c.titleBefore} → ${c.titleAfter}` : c.path}
                  </p>
                </button>
              );
            })}
          </aside>
          <section className="flex-1 overflow-y-auto custom-scrollbar p-6">
            {current && (
              <>
                <p className="text-[11px] text-gray-400">{KIND_LABEL[current.kind]} · {current.path}</p>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white mt-1">
                  {current.status === 'renamed' ? `${current.titleBefore} → ${current.titleAfter}` : current.titleAfter || current.titleBefore}
                </h3>

                {current.kind === 'notion' && (current.contentBefore || current.contentAfter) ? (
                  <NotionChangeDetail
                    key={`${current.status}-${current.id}`}
                    projectName={projectName}
                    change={current}
                    from={dateOf(older)}
                    to={dateOf(newer)}
                    colorOf={colorOf}
                  />
                ) : (
                  <div className="mt-4">
                    {current.contentBefore || current.contentAfter ? (
                      <DiffView before={current.contentBefore} after={current.contentAfter} />
                    ) : (
                      <p className="text-sm text-gray-400 italic">Pas de contenu texte à comparer (seul le titre a changé).</p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

// ── Détail d'une notion : qui a ajouté / retiré quoi ───────────────────────

function NotionChangeDetail({
  projectName,
  change,
  from,
  to,
  colorOf,
}: {
  projectName: string;
  change: GranuleChange;
  from: string;
  to: string;
  colorOf: (userId: string) => (typeof AUTHOR_COLORS)[number];
}) {
  const [diff, setDiff] = React.useState<AttributedDiff | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [view, setView] = React.useState<'authors' | 'plain'>('authors');

  React.useEffect(() => {
    let cancelled = false;
    granuleRevisionService
      .getHistory(projectName, change.id)
      .then(({ revisions }) => {
        if (cancelled) return;
        const inWindow = revisions.filter((r) => r.created_at > from && r.created_at <= to);
        setDiff(computeAttributedDiff(change.contentBefore, change.contentAfter, inWindow));
      })
      .catch(() => {
        // Notion supprimée depuis : pas d'historique, on attribue tout à « inconnu »
        if (!cancelled) {
          setFailed(true);
          setDiff(computeAttributedDiff(change.contentBefore, change.contentAfter, []));
        }
      });
    return () => { cancelled = true; };
  }, [projectName, change, from, to]);

  return (
    <div className="mt-4 space-y-3">
      <div className="flex rounded-lg bg-gray-100 p-0.5 text-xs font-semibold w-fit">
        {([['authors', 'Qui a ajouté / retiré quoi'], ['plain', 'Différence simple']] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setView(id)}
            className={`px-3 py-1 rounded-md ${view === id ? 'bg-white text-[#99334C] shadow-sm' : 'text-gray-500'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'plain' ? (
        <DiffView before={change.contentBefore} after={change.contentAfter} />
      ) : !diff ? (
        <Loading />
      ) : (
        <>
          {failed && <p className="text-[11px] text-gray-500">Historique indisponible pour cette notion : les auteurs ne peuvent pas être identifiés.</p>}
          <AttributedDiffView diff={diff} colorOf={colorOf} />
        </>
      )}
    </div>
  );
}

function Loading() {
  return (
    <div className="h-full flex items-center justify-center text-gray-400 text-sm gap-2">
      <Loader2 size={16} className="animate-spin" /> Chargement...
    </div>
  );
}

export default VersionExplorer;
