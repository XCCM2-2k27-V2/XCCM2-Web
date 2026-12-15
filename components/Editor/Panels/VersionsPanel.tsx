"use client";

/**
 * Module 8 — Versions du projet
 * Onglet « Versions » : créer une version nommée, l'ouvrir (lecture seule), cocher
 * deux versions pour les comparer (avec qui a modifié quoi), restaurer, supprimer,
 * régler la conservation. Onglet « Activité » : journal de qui a fait quoi.
 */

import React from 'react';
import { Activity, Eye, GitCompare, History, Pencil, RotateCcw, Save, Settings2, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { ProjectRevisionSummary, projectRevisionService } from '@/services/projectRevisionService';
import VersionExplorer, { CURRENT_VERSION, ExplorerMode } from '@/components/Editor/VersionExplorer';
import ActivityFeed from './ActivityFeed';

interface VersionsPanelProps {
  projectName: string;
  /** Recharge le projet après une restauration. */
  onRestored?: () => void;
  /** Ouvre un granule dans l'éditeur (depuis le journal d'activité). */
  onOpenGranule?: (granule: { type: string; id: string }) => void;
}

function revisionTitle(rev: ProjectRevisionSummary) {
  return rev.label || `Version du ${new Date(rev.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`;
}

const VersionsPanel: React.FC<VersionsPanelProps> = ({ projectName, onRestored, onOpenGranule }) => {
  const [tab, setTab] = React.useState<'versions' | 'activity'>('versions');
  const [revisions, setRevisions] = React.useState<ProjectRevisionSummary[]>([]);
  const [role, setRole] = React.useState<string>('VIEWER');
  const [maxRevisions, setMaxRevisions] = React.useState<number>(10);
  const [retentionDays, setRetentionDays] = React.useState<number | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [newLabel, setNewLabel] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editLabel, setEditLabel] = React.useState('');

  // Sélection pour comparaison (2 maximum) et explorateur ouvert
  const [selected, setSelected] = React.useState<string[]>([]);
  const [explorer, setExplorer] = React.useState<ExplorerMode | null>(null);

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
      setSelected((prev) => prev.filter((id) => id === CURRENT_VERSION || data.revisions.some((r) => r.id === id)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur chargement des versions');
    } finally {
      setIsLoading(false);
    }
  }, [projectName]);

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
      setExplorer(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusyId(null);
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

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      return prev.length >= 2 ? [prev[1], id] : [...prev, id];
    });
  };

  const openCompare = () => {
    if (selected.length !== 2) return;
    setExplorer({ kind: 'compare', from: selected[0], to: selected[1] });
  };

  const tabs = (
    <div className="flex rounded-xl bg-gray-100 p-1 text-xs font-semibold">
      {([
        { id: 'versions', label: 'Versions', icon: History },
        { id: 'activity', label: 'Activité', icon: Activity },
      ] as const).map((t) => (
        <button
          key={t.id}
          onClick={() => setTab(t.id)}
          className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg ${tab === t.id ? 'bg-white text-[#99334C] shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
        >
          <t.icon size={13} /> {t.label}
        </button>
      ))}
    </div>
  );

  if (tab === 'activity') {
    return (
      <div className="flex flex-col gap-4 text-sm">
        {tabs}
        <ActivityFeed projectName={projectName} onOpenGranule={onOpenGranule} />
      </div>
    );
  }

  const checkbox = (id: string, label: string) => (
    <input
      type="checkbox"
      checked={selected.includes(id)}
      onChange={() => toggleSelected(id)}
      title="Sélectionner pour comparer"
      aria-label={`Sélectionner ${label} pour comparer`}
      className="mt-0.5 accent-[#99334C] cursor-pointer shrink-0"
    />
  );

  return (
    <div className="flex flex-col gap-4 text-sm">
      {tabs}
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

      <p className="text-[11px] text-gray-500 -mb-2">
        Cliquez sur <Eye size={11} className="inline -mt-0.5" /> pour ouvrir une version, ou cochez-en deux pour les comparer.
      </p>

      {/* Liste des versions */}
      <div className="flex flex-col gap-2">
        <div className="group rounded-xl border border-[#99334C]/20 bg-[#99334C]/5 p-3 flex items-start gap-2">
          {checkbox(CURRENT_VERSION, 'la version actuelle')}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#99334C]">Version actuelle</p>
            <p className="text-[10px] text-gray-500">État du projet en ce moment</p>
          </div>
          <button onClick={() => setExplorer({ kind: 'view', id: CURRENT_VERSION })} className="p-1 text-gray-400 hover:text-[#99334C]" title="Ouvrir">
            <Eye size={14} />
          </button>
        </div>
        {isLoading ? (
          <p className="text-xs text-gray-500 italic">Chargement des versions...</p>
        ) : revisions.length === 0 ? (
          <p className="text-xs text-gray-500">Aucune version enregistrée pour ce projet.</p>
        ) : (
          revisions.map((rev) => (
            <div key={rev.id} className={`group rounded-xl border p-3 ${selected.includes(rev.id) ? 'border-[#99334C] bg-white' : 'border-gray-100 bg-gray-50'}`}>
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
                  {checkbox(rev.id, revisionTitle(rev))}
                  <button className="min-w-0 flex-1 text-left" onClick={() => setExplorer({ kind: 'view', id: rev.id })} title="Ouvrir cette version">
                    <p className="text-xs font-bold text-gray-800 truncate flex items-center gap-1 hover:text-[#99334C]">
                      <History size={12} className="text-[#99334C] shrink-0" /> {revisionTitle(rev)}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      {new Date(rev.created_at).toLocaleString('fr-FR')}
                      {rev.creator ? ` · ${rev.creator.firstname} ${rev.creator.lastname}` : ''}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
                    <button onClick={() => setExplorer({ kind: 'view', id: rev.id })} className="p-1 text-gray-400 hover:text-[#99334C]" title="Ouvrir">
                      <Eye size={13} />
                    </button>
                    <button onClick={() => setExplorer({ kind: 'compare', from: rev.id, to: CURRENT_VERSION })} className="p-1 text-gray-400 hover:text-[#99334C]" title="Comparer avec la version actuelle">
                      <GitCompare size={13} />
                    </button>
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

      {/* Barre de comparaison */}
      <div className="sticky bottom-0 -mx-4 px-4 py-3 bg-white/95 dark:bg-gray-950/95 border-t border-gray-100">
        <button
          onClick={openCompare}
          disabled={selected.length !== 2}
          className="w-full inline-flex items-center justify-center gap-1 py-2 text-xs font-bold text-white rounded-xl bg-[#99334C] disabled:opacity-40"
        >
          <GitCompare size={14} />
          {selected.length === 2 ? 'Comparer les 2 versions cochées' : `Cochez 2 versions à comparer (${selected.length}/2)`}
        </button>
      </div>

      {explorer && (
        <VersionExplorer
          projectName={projectName}
          revisions={revisions}
          mode={explorer}
          canRestore={isOwner}
          onModeChange={setExplorer}
          onRestore={handleRestore}
          onClose={() => setExplorer(null)}
        />
      )}
    </div>
  );
};

export default VersionsPanel;
