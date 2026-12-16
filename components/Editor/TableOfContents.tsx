"use client";

/**
 * Table des matières de l'éditeur : arbre Partie > Chapitre > Paragraphe > Notion.
 *
 * Ce fichier assemble les morceaux rangés dans `./toc/` :
 * - tocTree.ts         fonctions pures (parcours, recherche, mises à jour de l'arbre)
 * - dropRules.ts       règles du glisser-déposer (pures)
 * - useTocDragDrop.ts  état et gestionnaires du glisser-déposer
 * - TocRow.tsx         une ligne de l'arbre (les 4 niveaux) + zone de dépôt de fin
 * - TocSearchPanel.tsx recherche dans tout le projet
 * - TOCSkeleton.tsx, tocStyles.ts, dragGhost.ts
 */
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Folder, GripVertical, Search, X } from 'lucide-react';
import { Part, Notion, LearningObjective } from '@/services/structureService';
import { Language } from '@/services/locales';
import { useTranslations } from 'next-intl';
import ContextMenu from './ContextMenu';
import ObjectivesDialog from './ObjectivesDialog';
import RichTooltip from '../UI/RichTooltip';
import { useOptimisticUpdate } from '@/hooks/useOptimisticUpdate';
import { usePrefetch } from '@/hooks/usePrefetch';
import { showError } from '../UI/ErrorToast';
import { useKeyboardNavigation } from '@/hooks/useKeyboardNavigation';
import TOCSkeleton from './toc/TOCSkeleton';
import TocRow, { TocDropZone } from './toc/TocRow';
import TocSearchPanel from './toc/TocSearchPanel';
import { expandVariants, itemVariants } from './toc/tocStyles';
import { useTocDragDrop } from './toc/useTocDragDrop';
import {
  ancestorExpandKeys,
  expandKey,
  findGranule,
  flattenStructure,
  granuleTitle,
  searchStructure,
  type TocItemType,
  type TocSearchResult,
} from './toc/tocTree';

interface TableOfContentsProps {
  projectName: string;
  structure: Part[];
  onSelectNotion: (context: {
    projectName: string;
    partTitle: string;
    chapterTitle: string;
    paraName: string;
    notionName: string;
    notion: Notion;
  }) => void;
  onSelectPart?: (context: {
    projectName: string;
    partTitle: string;
    part: Part;
  }) => void;
  onSelectChapter?: (projectName: string, partTitle: string, chapterTitle: string, chapterId: string) => void;
  onSelectParagraph?: (projectName: string, partTitle: string, chapterTitle: string, paraName: string, paraId: string) => void;
  selectedPartId?: string;
  onCreatePart?: () => void;
  onCreateChapter?: (partTitle: string) => void;
  onCreateParagraph?: (partTitle: string, chapterTitle: string) => void;
  onCreateNotion?: (partTitle: string, chapterTitle: string, paraName: string) => void;
  selectedChapterId?: string;
  selectedParagraphId?: string;
  selectedNotionId?: string;
  onRename?: (type: TocItemType, id: string, newTitle: string) => Promise<void>;
  onReorder?: (type: TocItemType, parentId: string | null, items: any[]) => Promise<void>;
  onMove?: (type: 'chapter' | 'paragraph' | 'notion', itemId: string, newParentId: string) => Promise<void>;
  onExternalDrop?: (granule: any, targetType?: string, targetId?: string, targetParentId?: string | null) => Promise<void>;
  onDelete?: (type: TocItemType, id: string) => Promise<void>;
  onPublishToMarketplace?: (type: string, id: string, title: string) => void;
  /** Objectifs d'une partie ou d'un chapitre enregistrés : mettre à jour la structure locale (P6) */
  onObjectivesSaved?: (type: 'part' | 'chapter', id: string, objectives: LearningObjective[]) => void;
  language?: Language;
  width?: number;
  isNotionOpen?: boolean;
  pulsingId?: string | null;
  pendingGranule?: { type: TocItemType; content: string } | null;
  isLoading?: boolean;
}

interface ContextMenuState {
  isOpen: boolean;
  x: number;
  y: number;
  type?: TocItemType;
  id?: string;
  partTitle?: string;
  chapterTitle?: string;
  paraName?: string;
}

const TableOfContents: React.FC<TableOfContentsProps> = ({
  projectName,
  structure = [],
  onSelectNotion,
  onSelectPart,
  onSelectChapter,
  onSelectParagraph,
  selectedPartId,
  onCreatePart,
  onCreateChapter,
  onCreateParagraph,
  onCreateNotion,
  selectedNotionId,
  selectedChapterId,
  selectedParagraphId,
  onRename,
  onReorder,
  onMove,
  onExternalDrop,
  onDelete,
  onPublishToMarketplace,
  onObjectivesSaved,
  width = 320,
  pulsingId = null,
  pendingGranule = null,
  isLoading = false
}) => {
  const t = useTranslations('toc');
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tempTitle, setTempTitle] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({ isOpen: false, x: 0, y: 0 });

  // Objectifs d'apprentissage (P6) : partie ou chapitre en cours d'édition
  const [objectivesTarget, setObjectivesTarget] = useState<{ type: 'part' | 'chapter'; id: string; title: string; objectives: LearningObjective[] } | null>(null);

  const openObjectives = (type: 'part' | 'chapter', id: string) => {
    if (type === 'part') {
      const part = structure.find(p => p.part_id === id);
      if (part) setObjectivesTarget({ type, id, title: part.part_title, objectives: part.objectives ?? [] });
      return;
    }
    for (const p of structure) {
      const chap = p.chapters?.find(c => c.chapter_id === id);
      if (chap) {
        setObjectivesTarget({ type, id, title: chap.chapter_title, objectives: chap.objectives ?? [] });
        return;
      }
    }
  };
  const isSubmitting = useRef(false);

  // Structure affichée : mise à jour tout de suite, annulée si le serveur refuse
  const [optimisticStructure, setOptimisticStructure] = useState<Part[]>(structure);
  const { execute } = useOptimisticUpdate<Part[]>();

  // Le serveur a toujours raison à la fin
  React.useEffect(() => {
    setOptimisticStructure(structure);
  }, [structure]);

  // Préchargement d'une notion au survol (après 100 ms)
  const { prefetchNotion } = usePrefetch({ maxCacheSize: 50, ttl: 5 * 60 * 1000 });
  const hoverTimers = useRef<Record<string, NodeJS.Timeout>>({});

  const dnd = useTocDragDrop({
    structure: optimisticStructure,
    setStructure: setOptimisticStructure,
    execute,
    onReorder,
    onMove,
    onExternalDrop,
  });

  // ============= DÉPLIER / SÉLECTIONNER / RENOMMER =============

  const toggleExpand = (key: string) => {
    setExpandedItems(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAncestors = (type: TocItemType, id: string) => {
    const keys = ancestorExpandKeys(optimisticStructure, type, id);
    if (keys.length === 0) return;
    setExpandedItems(prev => ({ ...prev, ...Object.fromEntries(keys.map(k => [k, true])) }));
  };

  /** Ouvre un granule dans l'éditeur, quel que soit son niveau. */
  const selectGranule = (type: TocItemType, id: string) => {
    const loc = findGranule(optimisticStructure, type, id);
    if (!loc) return;
    const { part, chapter, paragraph, notion } = loc;
    if (type === 'part') {
      onSelectPart?.({ projectName, partTitle: part.part_title, part });
    } else if (type === 'chapter' && chapter) {
      onSelectChapter?.(projectName, part.part_title, chapter.chapter_title, chapter.chapter_id);
    } else if (type === 'paragraph' && chapter && paragraph) {
      onSelectParagraph?.(projectName, part.part_title, chapter.chapter_title, paragraph.para_name, paragraph.para_id);
    } else if (type === 'notion' && chapter && paragraph && notion) {
      onSelectNotion({
        projectName,
        partTitle: part.part_title,
        chapterTitle: chapter.chapter_title,
        paraName: paragraph.para_name,
        notionName: notion.notion_name,
        notion,
      });
    }
  };

  const startEditing = (e: React.MouseEvent | null, key: string, currentTitle: string) => {
    e?.stopPropagation();
    setEditingId(key);
    setTempTitle(currentTitle);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setTempTitle("");
  };

  const submitRename = async (type: TocItemType, id: string) => {
    if (isSubmitting.current) return;
    const newTitle = tempTitle.trim();
    if (!newTitle || !onRename) {
      cancelEditing();
      return;
    }
    isSubmitting.current = true;
    cancelEditing();
    try {
      await onRename(type, id, newTitle);
    } catch (error) {
      showError({
        title: "Échec du renommage",
        message: error instanceof Error ? error.message : "Une erreur est survenue lors du renommage de l'élément.",
        type: 'network',
        retry: () => submitRename(type, id)
      });
    } finally {
      isSubmitting.current = false;
    }
  };

  const titleOf = (type: TocItemType, id: string) =>
    granuleTitle(type, findGranule(optimisticStructure, type, id)?.item);

  // ============= NAVIGATION CLAVIER =============

  const flatItems = React.useMemo(
    () => flattenStructure(optimisticStructure, expandedItems),
    [optimisticStructure, expandedItems]
  );
  const indexById = React.useMemo(
    () => new Map(flatItems.map((item, i) => [`${item.type}-${item.id}`, i])),
    [flatItems]
  );

  const {
    focusedIndex,
    setFocusedIndex,
    isTOCFocused,
    tocRef,
    handleTOCFocus,
    handleTOCBlur
  } = useKeyboardNavigation({
    items: flatItems,
    expandedItems,
    onSelect: (item) => selectGranule(item.type, item.id),
    onToggleExpand: (key) => toggleExpand(key),
    onRename: (item) => startEditing(null, expandKey(item.type, item.id), granuleTitle(item.type, item.data)),
    onDelete: onDelete ? (item) => onDelete(item.type, item.id) : undefined,
    // Pas de raccourcis pendant la saisie (renommage, recherche) : « Suppr » effacerait le granule
    enabled: !editingId && !isSearching,
  });

  // Le repère de navigation n'apparaît qu'en utilisant le clavier (comme :focus-visible).
  // Un clic place le repère sur la ligne cliquée, sans l'afficher.
  const [keyboardMode, setKeyboardMode] = useState(false);
  const showKeyboardFocus = isTOCFocused && keyboardMode;
  const NAV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'F2'];

  const handleContainerMouseDown = (e: React.MouseEvent) => {
    setKeyboardMode(false);
    const row = (e.target as HTMLElement).closest('[data-toc-index]');
    const index = row ? Number(row.getAttribute('data-toc-index')) : NaN;
    if (!Number.isNaN(index)) setFocusedIndex(index);
  };

  const handleContainerKeyDown = (e: React.KeyboardEvent) => {
    if (NAV_KEYS.includes(e.key)) setKeyboardMode(true);
  };

  const isFocused = (type: TocItemType, id: string) =>
    showKeyboardFocus && flatItems[focusedIndex]?.type === type && flatItems[focusedIndex]?.id === id;

  // ============= DÉPLIAGE AUTOMATIQUE D'UN NOUVEL ÉLÉMENT =============

  React.useEffect(() => {
    if (!pulsingId || !structure) return;
    const keys = (['chapter', 'paragraph', 'notion'] as const)
      .flatMap(type => ancestorExpandKeys(structure, type, pulsingId));
    if (keys.length > 0) {
      setExpandedItems(prev => ({ ...prev, ...Object.fromEntries(keys.map(k => [k, true])) }));
    }
  }, [pulsingId, structure]);

  // ============= MENU CONTEXTUEL =============

  const handleContextMenu = (e: React.MouseEvent, type: TocItemType, id: string, extra: Partial<ContextMenuState> = {}) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
      type,
      id,
      partTitle: extra.partTitle,
      chapterTitle: extra.chapterTitle,
      paraName: extra.paraName,
    });
  };

  const handleContextMenuDelete = async () => {
    if (!contextMenu.type || !contextMenu.id || !onDelete) return;
    try {
      await onDelete(contextMenu.type, contextMenu.id);
    } catch (error) {
      showError({
        title: "Erreur lors de la suppression",
        message: error instanceof Error ? error.message : "Erreur inconnue",
        type: 'network',
        retry: () => handleContextMenuDelete()
      });
    }
  };

  // ============= RECHERCHE =============

  const searchResults = React.useMemo(
    () => (isSearching ? searchStructure(optimisticStructure, searchQuery) : []),
    [isSearching, searchQuery, optimisticStructure]
  );

  const pickSearchResult = (res: TocSearchResult) => {
    selectGranule(res.type, res.id);
    // Déplie l'arbre pour retrouver l'élément quand on referme la recherche
    expandAncestors(res.type, res.id);
  };

  // ============= RENDU =============

  /** Props communes à toutes les lignes. */
  const rowProps = (type: TocItemType, item: any, id: string, parentId: string | null, selected: boolean) => ({
    type,
    tocIndex: indexById.get(`${type}-${id}`),
    isSelected: selected,
    isPulsing: pulsingId === id,
    isFocused: isFocused(type, id),
    dropClass: dnd.getDropStyle(id),
    dragHandlers: dnd.rowHandlers(type, item, parentId),
    rename: {
      active: editingId === expandKey(type, id),
      value: tempTitle,
      onChange: setTempTitle,
      onSubmit: () => submitRename(type, id),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') submitRename(type, id);
        if (e.key === 'Escape') cancelEditing();
      },
      onStart: (e: React.MouseEvent) => startEditing(e, expandKey(type, id), granuleTitle(type, item)),
    },
  });

  const expandProps = (type: TocItemType, id: string, children: unknown[] | undefined) => ({
    hasChildren: !!children && children.length > 0,
    expanded: !!expandedItems[expandKey(type, id)],
    onToggle: () => toggleExpand(expandKey(type, id)),
  });

  const addButton = (title: string, description: string, className: string, size: number, onClick: () => void) => (
    <RichTooltip title={title} description={description}>
      <button onClick={(e) => { e.stopPropagation(); onClick(); }} className={className}>
        <Plus size={size} />
      </button>
    </RichTooltip>
  );

  const pendingPartPlaceholder = (withDots: boolean, extraClass = '') => (
    <div className={`flex items-center gap-2 py-2 px-2 bg-gray-50/50 rounded-lg animate-pulse border-2 border-dashed border-[#99334C]/30 ${extraClass}`}>
      <span className="text-gray-300"><GripVertical size={14} /></span>
      <div className="w-5 h-5 rounded bg-[#99334C]/20" />
      <div className="h-4 bg-gray-200 rounded w-48" />
      {withDots && (
        <div className="ml-auto flex items-center gap-1">
          {[0, 150, 300].map(delay => (
            <div key={delay} className="w-2 h-2 rounded-full bg-[#99334C] animate-bounce" style={{ animationDelay: `${delay}ms` }} />
          ))}
        </div>
      )}
    </div>
  );

  const renderTree = () => (
    <>
      {optimisticStructure.map(part => (
        <div key={part.part_id} className="relative group/part">
          <TocRow
            {...rowProps('part', part, part.part_id, null, selectedPartId === part.part_id)}
            label={`${part.part_number}. ${part.part_title}`}
            expand={expandProps('part', part.part_id, part.chapters)}
            onLabelClick={(e) => {
              e.stopPropagation();
              onSelectPart?.({ projectName, partTitle: part.part_title, part });
              toggleExpand(expandKey('part', part.part_id));
            }}
            onContextMenu={(e) => handleContextMenu(e, 'part', part.part_id, { partTitle: part.part_title })}
            actions={onCreateChapter && addButton(
              "Ajouter un chapitre", "Créer une sous-division logique dans cette partie.",
              "p-1 text-gray-300 hover:text-[#DC3545] hover:bg-[#DC3545]/10 rounded transition-all", 16,
              () => onCreateChapter(part.part_title)
            )}
          />

          {expandedItems[expandKey('part', part.part_id)] && part.chapters && (
            <AnimatePresence>
              <motion.div
                className="pl-6 mt-1 space-y-1 relative before:absolute before:left-3 before:top-0 before:bottom-0 before:w-px before:bg-gray-100"
                initial="hidden"
                animate="visible"
                variants={expandVariants}
              >
                {part.chapters.map((chapter, idx) => (
                  <motion.div
                    key={chapter.chapter_id}
                    className="relative group/chapter"
                    custom={idx}
                    initial="hidden"
                    animate="visible"
                    variants={itemVariants}
                  >
                    <TocRow
                      {...rowProps('chapter', chapter, chapter.chapter_id, part.part_id, selectedChapterId === chapter.chapter_id)}
                      label={`${chapter.chapter_number}. ${chapter.chapter_title}`}
                      expand={expandProps('chapter', chapter.chapter_id, chapter.paragraphs)}
                      onLabelClick={() => {
                        onSelectChapter?.(projectName, part.part_title, chapter.chapter_title, chapter.chapter_id);
                        toggleExpand(expandKey('chapter', chapter.chapter_id));
                      }}
                      onContextMenu={(e) => handleContextMenu(e, 'chapter', chapter.chapter_id, { partTitle: part.part_title, chapterTitle: chapter.chapter_title })}
                      actions={onCreateParagraph && addButton(
                        t('addParagraph'), "Diviser votre chapitre en sections de contenu.",
                        "p-1 text-gray-300 hover:text-amber-600 hover:bg-amber-50 rounded transition-all", 14,
                        () => onCreateParagraph(part.part_title, chapter.chapter_title)
                      )}
                    />

                    {expandedItems[expandKey('chapter', chapter.chapter_id)] && chapter.paragraphs && (
                      <div className="pl-6 mt-1 space-y-1 relative before:absolute before:left-3 before:top-0 before:bottom-0 before:w-px before:bg-gray-100">
                        {chapter.paragraphs.map(paragraph => (
                          <div key={paragraph.para_id} className="relative group/para">
                            <TocRow
                              {...rowProps('paragraph', paragraph, paragraph.para_id, chapter.chapter_id, selectedParagraphId === paragraph.para_id)}
                              label={`${paragraph.para_number}. ${paragraph.para_name}`}
                              expand={expandProps('paragraph', paragraph.para_id, paragraph.notions)}
                              onLabelClick={() => {
                                onSelectParagraph?.(projectName, part.part_title, chapter.chapter_title, paragraph.para_name, paragraph.para_id);
                                toggleExpand(expandKey('paragraph', paragraph.para_id));
                              }}
                              onContextMenu={(e) => handleContextMenu(e, 'paragraph', paragraph.para_id, { partTitle: part.part_title, chapterTitle: chapter.chapter_title, paraName: paragraph.para_name })}
                              actions={onCreateNotion && addButton(
                                "Ajouter une notion", "Créer une unité de contenu (texte, image, rappel) dans ce paragraphe.",
                                "p-1 text-green-600/50 hover:text-green-600 hover:bg-green-50 rounded transition-all ml-auto", 14,
                                () => onCreateNotion(part.part_title, chapter.chapter_title, paragraph.para_name)
                              )}
                            />

                            {expandedItems[expandKey('paragraph', paragraph.para_id)] && paragraph.notions && (
                              <div className="pl-8 mt-1 space-y-0.5 relative before:absolute before:left-4 before:top-0 before:bottom-0 before:w-px before:bg-gray-100">
                                {paragraph.notions.map(notion => (
                                  <TocRow
                                    key={notion.notion_id}
                                    {...rowProps('notion', notion, notion.notion_id, paragraph.para_id, selectedNotionId === notion.notion_id)}
                                    label={notion.notion_name}
                                    onRowClick={() => onSelectNotion({ projectName, partTitle: part.part_title, chapterTitle: chapter.chapter_title, paraName: paragraph.para_name, notionName: notion.notion_name, notion })}
                                    onContextMenu={(e) => handleContextMenu(e, 'notion', notion.notion_id, { partTitle: part.part_title, chapterTitle: chapter.chapter_title, paraName: paragraph.para_name })}
                                    onMouseEnter={() => {
                                      hoverTimers.current[notion.notion_id] = setTimeout(() => {
                                        prefetchNotion(projectName, part.part_title, chapter.chapter_title, paragraph.para_name, notion.notion_name);
                                      }, 100);
                                    }}
                                    onMouseLeave={() => {
                                      clearTimeout(hoverTimers.current[notion.notion_id]);
                                      delete hoverTimers.current[notion.notion_id];
                                    }}
                                  />
                                ))}
                                <TocDropZone
                                  active={dnd.dropTarget?.id === `paragraph-${paragraph.para_id}-notions-end`}
                                  activeClass="bg-[#99334C]/10 border border-[#99334C]/20 h-6"
                                  onDragOver={(e) => dnd.handleDragOver(e, 'paragraph', `paragraph-${paragraph.para_id}-notions-end`, paragraph.para_id)}
                                  onDrop={(e) => dnd.handleDrop(e, 'notion', `paragraph-${paragraph.para_id}-notions-end`, paragraph.para_id)}
                                />
                              </div>
                            )}
                          </div>
                        ))}
                        <TocDropZone
                          active={dnd.dropTarget?.id === `chapter-${chapter.chapter_id}-paragraphs-end`}
                          activeClass="bg-[#D97706]/10 border border-[#D97706]/30 h-6 rounded"
                          onDragOver={(e) => dnd.handleDragOver(e, 'chapter', `chapter-${chapter.chapter_id}-paragraphs-end`, chapter.chapter_id)}
                          onDrop={(e) => dnd.handleDrop(e, 'paragraph', `chapter-${chapter.chapter_id}-paragraphs-end`, chapter.chapter_id)}
                        />
                      </div>
                    )}
                  </motion.div>
                ))}
                <TocDropZone
                  active={dnd.dropTarget?.id === `part-${part.part_id}-chapters-end`}
                  activeClass="bg-[#DC3545]/10 border border-[#DC3545]/30 h-6 rounded"
                  onDragOver={(e) => dnd.handleDragOver(e, 'part', `part-${part.part_id}-chapters-end`, part.part_id)}
                  onDrop={(e) => dnd.handleDrop(e, 'chapter', `part-${part.part_id}-chapters-end`, part.part_id)}
                />
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      ))}

      {/* Partie en cours de création */}
      {pendingGranule?.type === 'part' && pendingPartPlaceholder(true)}
    </>
  );

  return (
    <div
      ref={tocRef as React.RefObject<HTMLDivElement>}
      tabIndex={0}
      onFocus={handleTOCFocus}
      onBlur={handleTOCBlur}
      onMouseDown={handleContainerMouseDown}
      onKeyDown={handleContainerKeyDown}
      className={`bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 overflow-y-auto flex flex-col h-full select-none transition-all`}
      style={{
        width: `${width}px`,
        ...(showKeyboardFocus && {
          boxShadow: 'inset 0 0 0 4px #99334C40'
        })
      }}
      aria-label="Table of Contents - Use arrow keys to navigate, Enter to select, F2 to rename, Delete to remove"
    >
      {/* En-tête */}
      <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between sticky top-0 z-10 bg-white/95 dark:bg-gray-900/95 backdrop-blur-sm">
        <h2 className="text-gray-800 dark:text-gray-200 font-bold text-sm uppercase tracking-wider">{t('title')}</h2>
        <div className="flex items-center gap-2">
          {isSearching ? (
            <button
              onClick={() => { setIsSearching(false); setSearchQuery(''); }}
              className="p-1.5 text-gray-400 hover:text-gray-800 hover:bg-gray-100 rounded-md transition-all"
              aria-label="Fermer la recherche"
            >
              <X size={18} />
            </button>
          ) : (
            <RichTooltip title="Rechercher" description="Chercher un mot ou une phrase dans tout le projet (Titre et contenu).">
              <button
                onClick={() => setIsSearching(true)}
                className="p-1.5 text-gray-500 hover:text-[#99334C] hover:bg-[#99334C]/10 rounded-md transition-all"
                aria-label="Rechercher"
              >
                <Search size={18} />
              </button>
            </RichTooltip>
          )}

          <RichTooltip
            title="💡 Guide Drag & Drop"
            description="Glissez-déposez pour réorganiser. Hiérarchie: Partie > Chapitre > Paragraphe > Notion. Fermez toute notion ouverte avant de réorganiser."
          >
            <button className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-md transition-all">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </button>
          </RichTooltip>
          <RichTooltip title={t('addPart')} description="Créer une nouvelle division principale dans votre projet.">
            <button
              onClick={onCreatePart}
              className="p-1.5 bg-[#99334C]/10 text-[#99334C] hover:bg-[#99334C] hover:text-white rounded-md transition-all"
            >
              <Plus size={18} />
            </button>
          </RichTooltip>
        </div>
      </div>

      {/* Contenu */}
      {isSearching ? (
        <TocSearchPanel
          query={searchQuery}
          onQueryChange={setSearchQuery}
          results={searchResults}
          onPick={pickSearchResult}
        />
      ) : (
        <div
          className="p-3 flex-1 overflow-y-auto space-y-2 relative"
          onDragOver={(e) => {
            // Granule externe : autoriser le dépôt n'importe où dans la liste
            if (!dnd.draggedItem) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!dnd.draggedItem) dnd.handleDrop(e, 'part', 'root-end', null);
          }}
        >
          {isLoading ? (
            <TOCSkeleton />
          ) : optimisticStructure.length === 0 ? (
            <div
              className={`text-center py-12 text-gray-400 rounded-xl border-2 border-dashed transition-all ${dnd.dropTarget?.id === 'empty-state' ? 'border-[#99334C] bg-[#99334C]/5' : 'border-transparent'}`}
              onDragOver={(e) => {
                e.preventDefault();
                dnd.setDropTarget({ type: 'part', id: 'empty-state', mode: 'move-into' });
              }}
              onDragLeave={() => dnd.setDropTarget(null)}
              onDrop={(e) => dnd.handleDrop(e, 'part', 'root-end', null)}
            >
              <Folder size={48} className="mx-auto mb-3 opacity-20" />
              <p className="text-sm">Le projet est vide</p>
              {onCreatePart && (
                <button onClick={onCreatePart} className="mt-3 text-[#99334C] font-medium hover:underline text-sm">
                  {t('addPart')}
                </button>
              )}
              {pendingGranule?.type === 'part' && pendingPartPlaceholder(false, 'mt-6 text-left')}
            </div>
          ) : (
            renderTree()
          )}

          {/* Zone de dépôt en fin de liste des parties */}
          <div
            className={`h-8 border-2 border-dashed rounded-lg transition-all flex items-center justify-center text-xs text-gray-400 ${dnd.dropTarget?.id === 'root-end' ? 'border-[#99334C] bg-[#99334C]/5 text-[#99334C]' : 'border-transparent opacity-0'}`}
            onDragOver={(e) => dnd.handleDragOver(e, 'part', 'root-end', null)}
            onDrop={(e) => dnd.handleDrop(e, 'part', 'root-end', null)}
          >
            Déposer ici
          </div>
        </div>
      )}

      <ContextMenu
        isOpen={contextMenu.isOpen}
        x={contextMenu.x}
        y={contextMenu.y}
        onRename={() => {
          if (contextMenu.id && contextMenu.type) {
            startEditing(null, expandKey(contextMenu.type, contextMenu.id), titleOf(contextMenu.type, contextMenu.id));
          }
        }}
        onAddChild={() => {
          if (contextMenu.type === 'part' && onCreateChapter && contextMenu.partTitle) onCreateChapter(contextMenu.partTitle);
          else if (contextMenu.type === 'chapter' && onCreateParagraph && contextMenu.partTitle && contextMenu.chapterTitle) onCreateParagraph(contextMenu.partTitle, contextMenu.chapterTitle);
        }}
        onPublishToMarketplace={() => {
          if (contextMenu.id && contextMenu.type && onPublishToMarketplace) {
            onPublishToMarketplace(contextMenu.type, contextMenu.id, titleOf(contextMenu.type, contextMenu.id));
          }
        }}
        onEditObjectives={(contextMenu.type === 'part' || contextMenu.type === 'chapter') ? () => {
          if (contextMenu.id && (contextMenu.type === 'part' || contextMenu.type === 'chapter')) openObjectives(contextMenu.type, contextMenu.id);
        } : undefined}
        onDelete={handleContextMenuDelete}
        onClose={() => setContextMenu(prev => ({ ...prev, isOpen: false }))}
      />

      <ObjectivesDialog
        isOpen={!!objectivesTarget}
        onClose={() => setObjectivesTarget(null)}
        projectName={projectName}
        granule={objectivesTarget}
        initialObjectives={objectivesTarget?.objectives ?? []}
        onSaved={onObjectivesSaved}
      />
    </div>
  );
};

export default TableOfContents;
