"use client";

/**
 * Module 8 — Versions du projet
 * Créer une version nommée, la renommer, comparer deux versions (ou une version
 * avec l'état actuel), restaurer, supprimer, et régler la conservation.
 */

import React from 'react';
import { GitCompare, History, Pencil, RotateCcw, Save, Settings2, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  GranuleChange,
  ProjectRevisionSummary,
  SnapshotPart,
  compareStructures,
  projectRevisionService,
} from '@/services/projectRevisionService';
import { DiffView } from '@/components/Editor/NotionHistoryPanel';

const CURRENT = '__current__';

const KIND_LABEL: Record<GranuleChange['kind'], string> = {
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

interface VersionsPanelProps {
  projectName: string;
  /** Structure actuelle (chargée dans l'éditeur), pour comparer avec « Version actuelle ». */
  currentStructure: SnapshotPart[];
  /** Recharge le projet après une restauration. */
  onRestored?: () => void;
}

function revisionTitle(rev: ProjectRevisionSummary) {
  return rev.label || `Version du ${new Date(rev.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`;
}

const VersionsPanel: React.FC<VersionsPanelProps> = ({ projectName, currentStructure, onRestored }) => {
  const [revisions, setRevisions] = React.useState<ProjectRevisionSummary[]>([]);
  const [role, setRole] = React.useState<string>('VIEWER');
  const [maxRevisions, setMaxRevisions] = React.useState<number>(10);
  const [retentionDays, setRetentionDays] = React.useState<number | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [newLabel, setNewLabel] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editLabel, setEditLabel] = React.useState('');

  const [compareFrom, setCompareFrom] = React.useState<string>('');
  const [compareTo, setCompareTo] = React.useState<string>(CURRENT);
  const [changes, setChanges] = React.useState<GranuleChange[] | null>(null);
  const [expandedChange, setExpandedChange] = React.useState<string | null>(null);
  const [isComparing, setIsComparing] = React.useState(false);

  const [showSettings, setShowSettings] = React.useState(false);
  const [settingsMax, setSettingsMax] = React.useState('10');
  const [settingsDays, setSettingsDays] = React.useState('');

  const canWrite = role === 'OWNER' || role === 'EDITOR';
  const isOwner = role === 'OWNER';

  const load = React.useCallback(async () => {
    if (!projectName) return;
    try {
      setIsLoading(true);
      const data = await projectRevisionService.list(projectName);
      setRevisions(data.revisions);
      setRole(data.role || 'VIEWER');
      setMaxRevisions(data.max);
      setRetentionDays(data.retention_days);
      setSettingsMax(String(data.max));
      setSettingsDays(data.retention_days ? String(data.retention_days) : '');
      if (!compareFrom && data.revisions[0]) setCompareFrom(data.revisions[0].id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur chargement des versions');
    } finally {
      setIsLoading(false);
    }
  }, [projectName, compareFrom]);

  React.useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectName]);

  const handleCreate = async () => {
    try {
      setBusyId('create');
      await projectRevisionService.create(projectName, newLabel.trim() || undefined);
      setNewLabel('');
      toast.success('Version enregistrée');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusyId(null);
    }
  };

  const handleRename = async (id: string) => {
    try {
      setBusyId(id);
      const updated = await projectRevisionService.rename(projectName, id, editLabel.trim() || null);
      setRevisions((prev) => prev.map((r) => (r.id === id ? { ...r, label: updated.label } : r)));
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (rev: ProjectRevisionSummary) => {
    if (!window.confirm(`Supprimer définitivement « ${revisionTitle(rev)} » ?`)) return;
    try {
      setBusyId(rev.id);
      await projectRevisionService.remove(projectName, rev.id);
      setRevisions((prev) => prev.filter((r) => r.id !== rev.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (rev: ProjectRevisionSummary) => {
    if (!window.confirm(
      `Restaurer « ${revisionTitle(rev)} » ?\n\nLe contenu actuel sera remplacé. Une sauvegarde automatique de l'état actuel sera créée avant la restauration.`
    )) return;
    try {
      setBusyId(rev.id);
      await projectRevisionService.restore(projectName, rev.id);
      toast.success('Projet restauré (sauvegarde de l\'état précédent créée)');
      onRestored?.();
      setChanges(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompare = async () => {
    if (!compareFrom || compareFrom === compareTo) {
      toast.error('Choisissez deux versions différentes');
      return;
    }
    try {
      setIsComparing(true);
      const resolve = async (id: string): Promise<SnapshotPart[]> =>
        id === CURRENT ? currentStructure : (await projectRevisionService.get(projectName, id)).snapshot.structure;
      const [before, after] = await Promise.all([resolve(compareFrom), resolve(compareTo)]);
      setChanges(compareStructures(before, after));
      setExpandedChange(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur de comparaison');
    } finally {
      setIsComparing(false);
    }
  };

  const handleSaveSettings = async () => {
    const max = parseInt(settingsMax, 10);
    const days = settingsDays.trim() ? parseInt(settingsDays, 10) : null;
    if (!Number.isFinite(max) || max < 1 || max > 50) {
      toast.error('Le nombre de versions doit être entre 1 et 50');
      return;
    }
    if (days !== null && (!Number.isFinite(days) || days < 1)) {
      toast.error('La durée doit être un nombre de jours positif');
      return;
    }
    try {
      setBusyId('settings');
      const data = await projectRevisionService.updateSettings(projectName, { max_revisions: max, revision_retention_days: days });
      setMaxRevisions(data.max);
      setRetentionDays(data.retention_days);
      setShowSettings(false);
      toast.success('Conservation mise à jour');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusyId(null);
    }
  };

  const options = [
    { value: CURRENT, label: 'Version actuelle (éditeur)' },
    ...revisions.map((r) => ({ value: r.id, label: revisionTitle(r) })),
  ];

  return (
    <div className="flex flex-col gap-5 text-sm">
      {/* Créer une version */}
      {canWrite && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              maxLength={100}
              placeholder="Nom de la version (ex : Avant refonte partie 2)"
              className="flex-1 min-w-0 px-3 py-2 border border-gray-200 rounded-xl text-gray-900 text-xs focus:ring-2 focus:ring-[#99334C] outline-none"
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
            />
            <button
              onClick={handleCreate}
              disabled={busyId === 'create'}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-white rounded-xl bg-[#99334C] disabled:opacity-50"
            >
              <Save size={14} /> Enregistrer
            </button>
          </div>
        </div>
      )}

      {/* Politique de conservation */}
      <div className="flex items-center justify-between text-[11px] text-gray-500">
        <span>
          {revisions.length}/{maxRevisions} versions
          {retentionDays ? ` · conservées ${retentionDays} j` : ' · conservation illimitée'}
        </span>
        {isOwner && (
          <button onClick={() => setShowSettings((v) => !v)} className="inline-flex items-center gap-1 hover:text-[#99334C]">
            <Settings2 size={12} /> Conservation
          </button>
        )}
      </div>
      {showSettings && isOwner && (
        <div className="rounded-xl border border-gray-200 p-3 space-y-2 text-xs text-gray-700">
          <label className="flex items-center justify-between gap-2">
            Nombre maximal de versions
            <input type="number" min={1} max={50} value={settingsMax} onChange={(e) => setSettingsMax(e.target.value)}
              className="w-20 px-2 py-1 border border-gray-200 rounded-lg text-gray-900" />
          </label>
          <label className="flex items-center justify-between gap-2">
            Durée de conservation (jours, vide = illimitée)
            <input type="number" min={1} value={settingsDays} onChange={(e) => setSettingsDays(e.target.value)}
              className="w-20 px-2 py-1 border border-gray-200 rounded-lg text-gray-900" />
          </label>
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowSettings(false)} className="px-3 py-1 rounded-lg bg-gray-100">Annuler</button>
            <button onClick={handleSaveSettings} disabled={busyId === 'settings'} className="px-3 py-1 rounded-lg bg-[#99334C] text-white disabled:opacity-50">
              Appliquer
            </button>
          </div>
          <p className="text-[10px] text-gray-400">Les versions au-delà de ces limites sont supprimées automatiquement (les plus anciennes d&apos;abord).</p>
        </div>
      )}

      {/* Liste des versions */}
      <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto pr-1 custom-scrollbar">
        {isLoading ? (
          <p className="text-xs text-gray-500 italic">Chargement des versions...</p>
        ) : revisions.length === 0 ? (
          <p className="text-xs text-gray-500">Aucune version enregistrée pour ce projet.</p>
        ) : (
          revisions.map((rev) => (
            <div key={rev.id} className="group rounded-xl border border-gray-100 bg-gray-50 p-3">
              {editingId === rev.id ? (
                <div className="flex gap-2">
                  <input
                    autoFocus
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    maxLength={100}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleRename(rev.id); if (e.key === 'Escape') setEditingId(null); }}
                    className="flex-1 min-w-0 px-2 py-1 border border-gray-200 rounded-lg text-xs text-gray-900"
                  />
                  <button onClick={() => handleRename(rev.id)} className="p-1 text-[#99334C]" title="Valider"><Save size={14} /></button>
                  <button onClick={() => setEditingId(null)} className="p-1 text-gray-400" title="Annuler"><X size={14} /></button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-800 truncate flex items-center gap-1">
                      <History size={12} className="text-[#99334C] shrink-0" /> {revisionTitle(rev)}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      {new Date(rev.created_at).toLocaleString('fr-FR')}
                      {rev.creator ? ` · ${rev.creator.firstname} ${rev.creator.lastname}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 opacity-60 group-hover:opacity-100">
                    {canWrite && (
                      <button onClick={() => { setEditingId(rev.id); setEditLabel(rev.label || ''); }} className="p-1 text-gray-400 hover:text-[#99334C]" title="Renommer">
                        <Pencil size={13} />
                      </button>
                    )}
                    {isOwner && (
                      <>
                        <button onClick={() => handleRestore(rev)} disabled={busyId === rev.id} className="p-1 text-gray-400 hover:text-green-600 disabled:opacity-30" title="Restaurer">
                          <RotateCcw size={13} />
                        </button>
                        <button onClick={() => handleDelete(rev)} disabled={busyId === rev.id} className="p-1 text-gray-400 hover:text-red-600 disabled:opacity-30" title="Supprimer">
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Comparaison */}
      {revisions.length > 0 && (
        <div className="border-t border-gray-100 pt-4 space-y-2">
          <p className="text-xs font-bold text-gray-700 flex items-center gap-1"><GitCompare size={13} /> Comparer deux versions</p>
          <select value={compareFrom} onChange={(e) => setCompareFrom(e.target.value)}
            className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-xs text-gray-900">
            {options.map((o) => <option key={o.value} value={o.value}>Avant : {o.label}</option>)}
          </select>
          <select value={compareTo} onChange={(e) => setCompareTo(e.target.value)}
            className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-xs text-gray-900">
            {options.map((o) => <option key={o.value} value={o.value}>Après : {o.label}</option>)}
          </select>
          <button onClick={handleCompare} disabled={isComparing}
            className="w-full py-2 text-xs font-bold text-white rounded-xl bg-[#99334C] disabled:opacity-50">
            {isComparing ? 'Comparaison...' : 'Comparer'}
          </button>

          {changes && (
            <div className="space-y-2 pt-2">
              {changes.length === 0 ? (
                <p className="text-xs text-gray-500 italic">Aucune différence entre ces deux versions.</p>
              ) : (
                <>
                  <p className="text-[11px] text-gray-500">{changes.length} différence(s)</p>
                  {changes.map((change) => {
                    const style = STATUS_STYLE[change.status];
                    const key = `${change.status}-${change.id}`;
                    return (
                      <div key={key} className="rounded-lg border border-gray-100 p-2">
                        <button className="w-full text-left" onClick={() => setExpandedChange((v) => (v === key ? null : key))}>
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${style.className}`}>{style.label}</span>
                            <span className="text-[10px] text-gray-400">{KIND_LABEL[change.kind]}</span>
                          </div>
                          <p className="text-xs text-gray-700 mt-1 break-words">
                            {change.status === 'renamed' ? `${change.titleBefore} → ${change.titleAfter}` : change.path}
                          </p>
                        </button>
                        {expandedChange === key && (change.contentBefore || change.contentAfter) && (
                          <div className="mt-2">
                            <DiffView before={change.contentBefore} after={change.contentAfter} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VersionsPanel;
