"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Cloud,
  ShoppingBag,
  Lock,
  MessageSquare,
  Settings,
  Info,
  ChevronRight,
  BookOpen,
  ClipboardList,
  Sparkles,
  Maximize2,
  Minimize2,
  History
} from 'lucide-react';
import RichTooltip from '@/components/UI/RichTooltip';
import { DiscoveryTooltip } from '@/components/Onboarding/DiscoveryTooltip';

// Sous-composants pour chaque panneau
import ImportPanel from './Panels/ImportPanel';
import MarketplacePanel from './Panels/MarketplacePanel';
import VaultPanel from './Panels/VaultPanel';
import CommentsPanel from './Panels/CommentsPanel';
import InfoPanel from './Panels/InfoPanel';
import SettingsPanel from './Panels/SettingsPanel';
import TutorialPanel from './Panels/TutorialPanel';
import UnifiedAIPanel from './Panels/UnifiedAIPanel';
import ExercisePanel from './Panels/ExercisePanel';
import VersionsPanel from './Panels/VersionsPanel';

export type RightPanelId =
  | 'import' | 'marketplace' | 'vault'
  | 'ai' | 'exercises'
  | 'comments' | 'versions' | 'info' | 'settings'
  | 'tutorial';

interface PanelDef {
  id: RightPanelId;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  title: string;
  description: string;
  /** id DOM ciblé par la visite guidée (data/tours/editor.tour.ts). */
  domId?: string;
  discovery?: { featureId: string; title: string; description: string };
}

export interface PanelGroup {
  id: 'resources' | 'teaching' | 'project' | 'help';
  title: string;
  panels: PanelDef[];
}

/**
 * Les 10 panneaux, rangés en groupes thématiques.
 * L'ordre ici est l'ordre d'affichage dans la barre d'icônes.
 */
export const PANEL_GROUPS: PanelGroup[] = [
  {
    id: 'resources',
    title: 'Ressources',
    panels: [
      { id: 'import', icon: Cloud, title: 'Importer Fichier', description: 'Gérez vos ressources et importez des modules de connaissance.' },
      { id: 'marketplace', icon: ShoppingBag, title: 'Marketplace', description: 'Découvrez et achetez de nouveaux contenus pédagogiques.', discovery: { featureId: 'editor-marketplace', title: 'Marketplace intégré', description: 'Importez des granules pédagogiques directement depuis la bibliothèque communautaire.' } },
      { id: 'vault', icon: Lock, title: 'Coffre-fort', description: 'Accédez à votre bibliothèque personnelle d\'éléments sauvegardés.' },
    ],
  },
  {
    id: 'teaching',
    title: 'Pédagogie',
    panels: [
      { id: 'ai', icon: Sparkles, title: 'XCCM AI', description: 'Votre coach pédagogique intelligent. Audit socratique et accompagnement.', domId: 'ai-panel-tab', discovery: { featureId: 'editor-ai', title: 'Assistant IA socratique', description: 'Obtenez un feedback pédagogique intelligent et générez du contenu en un clic.' } },
      { id: 'exercises', icon: ClipboardList, title: 'Exercices', description: 'Créez et gérez les exercices attachés au granule sélectionné.', domId: 'exercise-panel-tab', discovery: { featureId: 'editor-exercises', title: 'Exercices interactifs', description: 'Créez des QCM, questions ouvertes et exercices de code liés à vos notions.' } },
    ],
  },
  {
    id: 'project',
    title: 'Projet & équipe',
    panels: [
      { id: 'comments', icon: MessageSquare, title: 'Commentaires', description: 'Collaborez et discutez des modifications avec votre équipe.' },
      { id: 'versions', icon: History, title: 'Versions', description: 'Ouvrez, comparez et restaurez les versions du projet ; voyez qui a fait quoi.' },
      { id: 'info', icon: Info, title: 'Informations', description: 'Détails techniques et métadonnées du projet actuel.' },
      { id: 'settings', icon: Settings, title: 'Paramètres', description: 'Configurez les options d\'export et de publication du projet.' },
    ],
  },
  {
    id: 'help',
    title: 'Aide',
    panels: [
      { id: 'tutorial', icon: BookOpen, title: 'Tutoriel', description: 'Apprenez à utiliser les commandes slash et les raccourcis de l\'éditeur.', discovery: { featureId: 'editor-tutorial', title: 'Commandes slash', description: 'Tapez "/" dans l\'éditeur pour insérer des blocs, formules LaTeX, tableaux et plus.' } },
    ],
  },
];

/** Retrouve un panneau et son groupe. */
export function findPanel(id: string | null | undefined): { panel: PanelDef; group: PanelGroup } | null {
  for (const group of PANEL_GROUPS) {
    const panel = group.panels.find(p => p.id === id);
    if (panel) return { panel, group };
  }
  return null;
}

const RightPanel = ({
  activePanel,
  onToggle,
  project,
  structure,
  currentContext,
  onUpdateProject,
  comments,
  onAddComment,
  onDeleteComment,
  onUpdateCommentStatus,
  canComment,
  commentAnchor,
  getCommentSelection,
  isFetchingComments,
  onImportFile,
  granules,
  onDragStart = () => { },
  socraticData,
  onNavigateToGranule,
  editorContent,
  onStructureChanged,
  onContentChanged,
  onAgentRunningChange,
  exerciseRefreshKey,
  authorProjectName,
  onFocusCommentAnchor,
}: any) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Module 8 : retrouve le chemin d'un granule (par type + identifiant) pour y naviguer
  const openGranuleById = (granuleType: string, granuleId: string) => {
    if (!onNavigateToGranule || !granuleId) return false;
    const comment = { granule_type: granuleType, granule_id: granuleId };
    for (const part of structure || []) {
      if (comment.granule_type === 'part' && part.part_id === comment.granule_id) {
        return onNavigateToGranule({ type: 'part', partTitle: part.part_title });
      }
      for (const chapter of part.chapters || []) {
        if (comment.granule_type === 'chapter' && chapter.chapter_id === comment.granule_id) {
          return onNavigateToGranule({ type: 'chapter', partTitle: part.part_title, chapterTitle: chapter.chapter_title });
        }
        for (const para of chapter.paragraphs || []) {
          if (comment.granule_type === 'paragraph' && para.para_id === comment.granule_id) {
            return onNavigateToGranule({ type: 'paragraph', partTitle: part.part_title, chapterTitle: chapter.chapter_title, paraName: para.para_name });
          }
          for (const notion of para.notions || []) {
            if (comment.granule_type === 'notion' && notion.notion_id === comment.granule_id) {
              return onNavigateToGranule({
                type: 'notion',
                partTitle: part.part_title,
                chapterTitle: chapter.chapter_title,
                paraName: para.para_name,
                notionName: notion.notion_name,
              });
            }
          }
        }
      }
    }
    return false;
  };

  const openCommentAnchor = (comment: any) => {
    if (!comment?.granule_id) return;
    const found = openGranuleById(comment.granule_type, comment.granule_id);
    if (found === false) return;
    // Surligne ensuite le passage commenté une fois le granule chargé dans l'éditeur
    if (comment.anchor_text) onFocusCommentAnchor?.(comment);
  };

  const active = findPanel(activePanel);
  const hasComments = comments?.length > 0;

  /** Ouvre un panneau (ou le ferme s'il est déjà ouvert). */
  const openPanel = (id: RightPanelId) => {
    if (activePanel !== id) setIsExpanded(false);
    onToggle(id);
  };

  // Panel width depends on expand state and current panel type
  const panelWidth = isExpanded ? 700 : 400;

  const renderTab = (panel: PanelDef, group: PanelGroup) => {
    const Icon = panel.icon;
    const isActive = activePanel === panel.id;

    const btn = (
      <RichTooltip key={panel.id} title={`${group.title} · ${panel.title}`} description={panel.description}>
        <button
          id={panel.domId}
          onClick={() => openPanel(panel.id)}
          aria-label={panel.title}
          aria-pressed={isActive}
          data-panel-id={panel.id}
          className={`p-2 rounded-xl transition-all duration-200 group relative ${isActive
            ? 'bg-[#99334C] text-white shadow-lg scale-110'
            : 'text-gray-500 hover:text-[#99334C] hover:bg-[#99334C]/5'
            }`}
        >
          <Icon size={24} className={isActive ? 'stroke-[2.5px]' : 'stroke-[1.5px]'} />
          {panel.id === 'comments' && hasComments && !isActive && (
            <span className="absolute top-1 right-1 w-2 h-2 bg-[#99334C] rounded-full border-2 border-white" />
          )}
        </button>
      </RichTooltip>
    );

    return panel.discovery ? (
      <DiscoveryTooltip
        key={panel.id}
        featureId={panel.discovery.featureId}
        title={panel.discovery.title}
        description={panel.discovery.description}
        placement="left"
      >
        {btn}
      </DiscoveryTooltip>
    ) : (
      <React.Fragment key={panel.id}>{btn}</React.Fragment>
    );
  };

  return (
    <motion.div
      className="relative h-full flex flex-row-reverse"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      {/* Barre d'icônes - toujours visible et fixe */}
      <nav
        id="right-panel-tabs"
        aria-label="Panneaux latéraux"
        className="w-14 bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800 flex flex-col items-center py-4 z-40 shadow-sm transition-colors duration-300 overflow-y-auto"
      >
        {PANEL_GROUPS.map((group, gi) => (
          <div
            key={group.id}
            role="group"
            aria-label={group.title}
            data-panel-group={group.id}
            className={`flex flex-col items-center gap-3 w-full
              ${gi > 0 ? 'pt-3 border-t border-gray-200 dark:border-gray-700' : ''}
              ${gi > 0 ? (group.id === 'help' ? 'mt-auto' : 'mt-3') : ''}`}
          >
            {group.panels.map(panel => renderTab(panel, group))}
          </div>
        ))}
      </nav>

      {/* Contenu du panneau - glisse depuis la droite */}
      <AnimatePresence mode="wait">
        {activePanel && (
          <motion.div
            initial={{ x: 400, opacity: 0 }}
            animate={{ x: 0, opacity: 1, width: panelWidth }}
            exit={{ x: 400, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute right-14 top-0 bottom-0 border-l border-gray-100 bg-white dark:bg-gray-950 flex flex-col h-full shadow-2xl z-50 overflow-hidden"
          >
            {/* Header du panneau */}
            <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white/80 dark:bg-gray-950/80 backdrop-blur-md sticky top-0 z-10">
              <div className="flex items-center gap-3 min-w-0">
                {(() => {
                  const Icon = active?.panel.icon || Info;
                  return (
                    <>
                      <div className="p-2 bg-[#99334C]/10 rounded-lg shrink-0">
                        <Icon size={18} className="text-[#99334C]" />
                      </div>
                      <div className="min-w-0">
                        {active && (
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 leading-none mb-1">
                            {active.group.title}
                          </p>
                        )}
                        <h3 className="font-bold text-gray-900 dark:text-white truncate leading-tight">{active?.panel.title}</h3>
                      </div>
                    </>
                  );
                })()}
              </div>
              <div className="flex items-center gap-1">
                {/* Expand/Collapse button (only for AI panel) */}
                {activePanel === 'ai' && (
                  <button
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400 transition-colors"
                    title={isExpanded ? 'Réduire' : 'Agrandir'}
                  >
                    {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                  </button>
                )}
                <button
                  onClick={() => onToggle(activePanel)}
                  className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400 transition-colors"
                  aria-label="Fermer le panneau"
                  title="Fermer le panneau"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>

            {/* Onglets du groupe : passer d'un panneau voisin à l'autre */}
            {active && active.group.panels.length > 1 && (
              <div role="tablist" aria-label={active.group.title} className="flex gap-1 px-4 py-2 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/40">
                {active.group.panels.map(p => {
                  const SubIcon = p.icon;
                  const selected = p.id === activePanel;
                  return (
                    <button
                      key={p.id}
                      role="tab"
                      aria-selected={selected}
                      onClick={() => { if (!selected) openPanel(p.id); }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${selected
                        ? 'bg-white dark:bg-gray-800 text-[#99334C] shadow-sm'
                        : 'text-gray-500 hover:text-[#99334C] hover:bg-white/70 dark:hover:bg-gray-800/70'
                        }`}
                    >
                      <SubIcon size={14} />
                      {p.title}
                      {p.id === 'comments' && hasComments && (
                        <span className="ml-0.5 min-w-[1.1rem] px-1 rounded-full bg-[#99334C]/10 text-[#99334C] text-[10px]">{comments.length}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Contenu dynamique */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
              {activePanel === 'import' && <ImportPanel granules={granules || []} onDragStart={onDragStart} onImportFile={onImportFile} />}
              {activePanel === 'marketplace' && <MarketplacePanel onDragStart={onDragStart} />}
              {activePanel === 'vault' && <VaultPanel onDragStart={onDragStart} />}
              {activePanel === 'comments' && (
                <CommentsPanel
                  comments={comments}
                  onAddComment={onAddComment}
                  onDeleteComment={onDeleteComment}
                  onUpdateCommentStatus={onUpdateCommentStatus}
                  canComment={canComment}
                  anchor={commentAnchor}
                  getSelection={getCommentSelection}
                  onOpenAnchor={onNavigateToGranule ? openCommentAnchor : undefined}
                  isFetching={isFetchingComments}
                />
              )}
              {activePanel === 'versions' && (
                <VersionsPanel
                  projectName={project?.pr_name || authorProjectName || ''}
                  onRestored={onStructureChanged}
                  onOpenGranule={onNavigateToGranule ? (g: { type: string; id: string }) => openGranuleById(g.type, g.id) : undefined}
                />
              )}
              {activePanel === 'info' && <InfoPanel project={project} structure={structure} />}
              {activePanel === 'settings' && <SettingsPanel project={project} onUpdateProject={onUpdateProject} />}
              {activePanel === 'exercises' && <ExercisePanel currentContext={currentContext} structure={structure} project={project} onNavigateToGranule={onNavigateToGranule} exerciseRefreshKey={exerciseRefreshKey} />}
              {activePanel === 'tutorial' && <TutorialPanel />}
              {activePanel === 'ai' && (
                <UnifiedAIPanel
                  currentContext={currentContext}
                  editorContent={editorContent}
                  socraticData={socraticData}
                  onStructureChanged={onStructureChanged}
                  onContentChanged={onContentChanged}
                  onAgentRunningChange={onAgentRunningChange}
                  project={project}
                  authorProjectName={authorProjectName || project?.pr_name}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default RightPanel;