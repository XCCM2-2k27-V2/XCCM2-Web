"use client";

import React from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, FileText, Folder, FolderOpen, GripVertical } from 'lucide-react';
import type { TocItemType } from './tocTree';
import { chevronVariants, getIconColor } from './tocStyles';

/** Apparence propre à chaque niveau de l'arbre. */
const ROW_STYLES: Record<TocItemType, {
  row: string;
  selected: string;
  unselected: string;
  focused: string;
  grip: string;
  iconSize: number;
  input: string;
  label: (selected: boolean) => string;
}> = {
  part: {
    row: 'flex items-center gap-2 py-2 px-2 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg cursor-pointer transition-colors',
    selected: 'ring-2 ring-[#99334C] ring-offset-1 bg-[#99334C]/5 text-[#99334C] shadow-sm rounded-lg',
    unselected: 'rounded-lg',
    focused: 'ring-2 ring-[#99334C] ring-offset-1 bg-[#99334C]/5',
    grip: 'text-gray-300 cursor-grab',
    iconSize: 18,
    input: 'text-sm font-semibold flex-1 bg-white dark:bg-gray-800 border border-[#99334C] rounded px-1 outline-none text-gray-700 dark:text-gray-200',
    label: (s) => `text-sm font-semibold truncate flex-1 ${s ? 'text-[#99334C]' : 'text-gray-800 dark:text-gray-200'}`,
  },
  chapter: {
    row: 'flex items-center gap-2 py-1.5 px-2 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg cursor-pointer group transition-all',
    selected: 'ring-2 ring-[#DC3545] ring-offset-1 bg-[#DC3545]/5 text-[#DC3545] shadow-sm rounded-lg',
    unselected: 'rounded-lg',
    focused: 'ring-2 ring-[#DC3545] ring-offset-1 bg-[#DC3545]/5',
    grip: 'text-gray-300 opacity-0 group-hover:opacity-100 cursor-grab',
    iconSize: 16,
    input: 'text-sm font-medium flex-1 bg-white dark:bg-gray-800 border border-[#DC3545] rounded px-1 outline-none text-gray-700 dark:text-gray-200',
    label: (s) => `text-sm truncate flex-1 font-medium cursor-pointer hover:underline ${s ? 'text-[#99334C]' : 'text-gray-700 dark:text-gray-300'}`,
  },
  paragraph: {
    row: 'flex items-center gap-2 py-1.5 px-2 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg cursor-pointer group transition-all',
    selected: 'ring-2 ring-amber-500 ring-offset-1 bg-amber-500/5 text-amber-600 shadow-sm rounded-lg',
    unselected: 'rounded-lg',
    focused: 'ring-2 ring-amber-500 ring-offset-1 bg-amber-500/5',
    grip: 'text-gray-300 opacity-0 group-hover:opacity-100 cursor-grab',
    iconSize: 16,
    input: 'text-sm flex-1 bg-white dark:bg-gray-800 border border-[#D97706] rounded px-1 outline-none text-gray-700 dark:text-gray-200',
    label: (s) => `text-sm truncate flex-1 cursor-pointer hover:underline ${s ? 'text-[#99334C]' : 'text-gray-600 dark:text-gray-400'}`,
  },
  notion: {
    row: 'flex items-center gap-2 py-1.5 px-2 rounded-lg cursor-pointer w-full text-left transition-all group',
    selected: 'bg-[#28A74515] dark:bg-[#10B98120] text-[#28A745] dark:text-[#10B981] border border-[#28A74540] dark:border-[#10B98140] shadow-sm rounded-lg',
    unselected: 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg',
    focused: 'ring-2 ring-[#28A745] dark:ring-[#10B981] ring-offset-1 bg-[#28A74508] dark:bg-[#10B98108]',
    grip: 'text-gray-300 opacity-0 group-hover:opacity-100 cursor-grab',
    iconSize: 14,
    input: 'text-sm font-medium flex-1 bg-white dark:bg-gray-800 border border-[#28A745] rounded px-1 outline-none text-gray-700 dark:text-gray-200',
    label: (s) => `text-sm truncate flex-1 ${s ? 'font-medium' : 'dark:text-gray-400 dark:group-hover:text-gray-200'}`,
  },
};

/** Délai pendant lequel un second clic transforme le clic en double-clic. */
const DOUBLE_CLICK_DELAY_MS = 250;

export interface TocRowProps {
  type: TocItemType;
  label: string;
  /** Position dans la liste aplatie (défilement de la navigation clavier). */
  tocIndex?: number;
  isSelected: boolean;
  isPulsing: boolean;
  isFocused: boolean;
  dropClass: string;
  /** Absent pour les notions (pas d'enfants). */
  expand?: { hasChildren: boolean; expanded: boolean; onToggle: () => void };
  rename: {
    active: boolean;
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    onKeyDown: (e: React.KeyboardEvent) => void;
    onStart: (e: React.MouseEvent) => void;
  };
  /** Clic sur le titre (parties, chapitres, paragraphes). */
  onLabelClick?: (e: React.MouseEvent) => void;
  /** Clic n'importe où sur la ligne (notions). */
  onRowClick?: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  dragHandlers: {
    draggable: boolean;
    onDragStart: (e: React.DragEvent) => void;
    onDragOver: (e: React.DragEvent) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (e: React.DragEvent) => void;
    onDragEnd: () => void;
  };
  /** Boutons à droite (ex. « + » pour ajouter un enfant). */
  actions?: React.ReactNode;
}

/** Une ligne de l'arbre, quel que soit son niveau. */
export default function TocRow({
  type, label, tocIndex, isSelected, isPulsing, isFocused, dropClass,
  expand, rename, onLabelClick, onRowClick, onContextMenu, onMouseEnter, onMouseLeave,
  dragHandlers, actions,
}: TocRowProps) {
  const s = ROW_STYLES[type];
  const iconColor = isSelected ? '#99334C' : getIconColor(type);

  // Le simple clic ouvre l'élément, avec une transition animée qui capte le
  // second clic : le double-clic (renommer) n'arrivait jamais. On attend donc
  // un court instant avant d'ouvrir, et un double-clic annule l'ouverture.
  const clickTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => { if (clickTimer.current) clearTimeout(clickTimer.current); }, []);

  const deferClick = <E extends React.MouseEvent>(handler?: (e: E) => void) => handler && ((e: E) => {
    if (e.detail > 1) return; // 2e clic d'un double-clic
    if (clickTimer.current) clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      handler(e);
    }, DOUBLE_CLICK_DELAY_MS);
  });

  const handleLabelDoubleClick = (e: React.MouseEvent) => {
    if (clickTimer.current) {
      clearTimeout(clickTimer.current);
      clickTimer.current = null;
    }
    rename.onStart(e);
  };

  const handleLabelClick = deferClick(onLabelClick);
  const handleRowClick = deferClick(onRowClick ? () => onRowClick() : undefined);

  return (
    <div
      data-toc-index={tocIndex}
      data-toc-type={type}
      className={`${s.row}
      ${isSelected ? s.selected : s.unselected}
      ${isPulsing ? 'animate-pulse ring-2 ring-[#99334C]' : ''}
      ${dropClass}
      ${isFocused ? s.focused : ''}`}
      {...dragHandlers}
      onClick={handleRowClick}
      onContextMenu={onContextMenu}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <span className={s.grip}><GripVertical size={14} /></span>

      {expand && (
        <button
          onClick={(e) => { e.stopPropagation(); expand.onToggle(); }}
          className="p-0.5 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
          aria-label={expand.expanded ? 'Replier' : 'Déplier'}
          aria-expanded={expand.expanded}
        >
          {expand.hasChildren ? (
            <motion.div
              variants={chevronVariants}
              animate={expand.expanded ? "expanded" : "collapsed"}
              transition={{ duration: 0.2 }}
            >
              <ChevronRight size={14} />
            </motion.div>
          ) : <div className="w-3.5" />}
        </button>
      )}

      {type === 'notion' ? (
        <FileText size={s.iconSize} className="shrink-0" color={iconColor} />
      ) : expand?.expanded ? (
        <FolderOpen size={s.iconSize} className="stroke-[1.5px]" color={iconColor} />
      ) : (
        <Folder size={s.iconSize} className="stroke-[1.5px]" color={iconColor} />
      )}

      {rename.active ? (
        <input
          autoFocus
          className={s.input}
          value={rename.value}
          onChange={(e) => rename.onChange(e.target.value)}
          onBlur={rename.onSubmit}
          onKeyDown={rename.onKeyDown}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span
          className={s.label(isSelected)}
          onClick={handleLabelClick && ((e) => { e.stopPropagation(); handleLabelClick(e); })}
          onDoubleClick={handleLabelDoubleClick}
        >
          {label}
        </span>
      )}

      {actions}
    </div>
  );
}

/** Zone invisible en fin de liste, qui accepte un dépôt « à la fin ». */
export function TocDropZone({ active, activeClass, onDragOver, onDrop }: {
  active: boolean;
  activeClass: string;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  return (
    <div
      className={`h-2 transition-all ${active ? activeClass : 'opacity-0'}`}
      onDragOver={onDragOver}
      onDrop={onDrop}
    />
  );
}
