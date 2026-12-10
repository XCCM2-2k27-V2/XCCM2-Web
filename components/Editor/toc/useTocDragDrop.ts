"use client";

import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import type { Part } from '@/services/structureService';
import { createDragGhost } from './dragGhost';
import { evaluateDragOver, planDrop, type DraggedTocItem, type DropTarget } from './dropRules';
import { granuleId, moveInTree, updateTree, type TocItemType } from './tocTree';

type ExecuteOptimistic = (
  previous: Part[],
  next: Part[],
  options: {
    onOptimisticUpdate: (value: Part[]) => void;
    onRollback: (value: Part[]) => void;
    apiCall: () => Promise<any>;
    errorMessage?: string;
  }
) => any;

interface UseTocDragDropOptions {
  structure: Part[];
  setStructure: (value: Part[]) => void;
  execute: ExecuteOptimistic;
  onReorder?: (type: TocItemType, parentId: string | null, items: any[]) => Promise<void>;
  onMove?: (type: 'chapter' | 'paragraph' | 'notion', itemId: string, newParentId: string) => Promise<void>;
  onExternalDrop?: (granule: any, targetType?: string, targetId?: string, targetParentId?: string | null) => Promise<void>;
}

const showInvalidDropToast = (reason: string) => {
  toast.error(reason, {
    icon: '🚫',
    duration: 3000,
    style: { background: '#FEE2E2', color: '#991B1B', border: '1px solid #FCA5A5' },
  });
};

/**
 * Glisser-déposer de la table des matières : réordonner, changer de parent,
 * et recevoir un granule venu d'un autre panneau (dépôt « externe »).
 */
export function useTocDragDrop({
  structure,
  setStructure,
  execute,
  onReorder,
  onMove,
  onExternalDrop,
}: UseTocDragDropOptions) {
  const [draggedItem, setDraggedItem] = useState<DraggedTocItem | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [forbidden, setForbidden] = useState<{ id: string; reason: string } | null>(null);
  const [activeShake, setActiveShake] = useState<string | null>(null);
  const dragGhostRef = useRef<HTMLElement | null>(null);

  const triggerShake = (id: string) => {
    setActiveShake(id);
    if ('vibrate' in navigator) navigator.vibrate(50);
    setTimeout(() => setActiveShake(null), 500);
  };

  const removeGhost = () => {
    dragGhostRef.current?.remove();
    dragGhostRef.current = null;
  };

  const handleDragStart = (e: React.DragEvent, type: TocItemType, item: any, parentId: string | null) => {
    e.stopPropagation();
    const id = granuleId(item);
    const title = item.part_title || item.chapter_title || item.para_name || item.notion_name || 'Élément';

    removeGhost();
    const ghost = createDragGhost(type, title);
    dragGhostRef.current = ghost;

    if (e.dataTransfer) {
      e.dataTransfer.setDragImage(ghost.firstElementChild as HTMLElement, 20, 20);
      e.dataTransfer.setData('application/x-toc-item', JSON.stringify({ type, id, parentId }));
      e.dataTransfer.effectAllowed = 'move';
    }

    setDraggedItem({ type, id, parentId, item });
  };

  const handleDragOver = (e: React.DragEvent, targetType: TocItemType, targetId: string, targetParentId: string | null) => {
    e.preventDefault();
    e.stopPropagation();

    // Granule externe (pas de glisser interne en cours) : dépôt autorisé
    if (!draggedItem) {
      if (e.dataTransfer.types.includes('granule')) {
        setDropTarget({ type: targetType, id: targetId, mode: 'move-into' });
      }
      return;
    }

    const result = evaluateDragOver(draggedItem, targetType, targetId, targetParentId);
    if (result.kind === 'forbidden') {
      setForbidden({ id: targetId, reason: result.reason });
      setDropTarget(null);
      e.dataTransfer.dropEffect = 'none';
      return;
    }
    setForbidden(null);
    if (result.kind === 'target') setDropTarget(result.target);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setDropTarget(null);
      setForbidden(null);
    }
  };

  const handleDrop = async (e: React.DragEvent, targetType: TocItemType, targetId: string, targetParentId: string | null) => {
    e.preventDefault();
    e.stopPropagation();

    if (forbidden?.id === targetId) {
      triggerShake(targetId);
      showInvalidDropToast(forbidden.reason || "❌ Cette opération n'est pas permise ici");
      setDropTarget(null);
      setForbidden(null);
      return;
    }

    setDropTarget(null);
    setForbidden(null);

    // Dépôt externe (granule venu du panneau de droite)
    if (!draggedItem && onExternalDrop) {
      try {
        const granuleData = e.dataTransfer.getData('granule');
        if (granuleData) {
          await onExternalDrop(JSON.parse(granuleData), targetType, targetId, targetParentId);
          return;
        }
      } catch (err) {
        console.error("Erreur parsing granule drop:", err);
      }
    }

    if (!draggedItem) return;
    const dragged = draggedItem;
    setDraggedItem(null);

    const plan = planDrop(structure, dragged, targetType, targetId, targetParentId);

    if (plan.kind === 'reorder' && onReorder) {
      execute(structure, updateTree(structure, plan.type, plan.parentId, plan.items), {
        onOptimisticUpdate: setStructure,
        onRollback: setStructure,
        apiCall: async () => await onReorder(plan.type, plan.parentId, plan.items),
        errorMessage: "Erreur lors du réordonnancement",
      });
    } else if (plan.kind === 'move' && onMove) {
      if (!plan.optimistic) {
        await onMove(plan.type, plan.id, plan.newParentId);
        return;
      }
      execute(structure, moveInTree(structure, plan.type, plan.id, plan.newParentId), {
        onOptimisticUpdate: setStructure,
        onRollback: setStructure,
        apiCall: async () => await onMove(plan.type, plan.id, plan.newParentId),
        errorMessage: "Erreur lors du déplacement",
      });
    }
  };

  const handleDragEnd = () => {
    removeGhost();
    setDraggedItem(null);
    setDropTarget(null);
    setForbidden(null);
  };

  /** Classes CSS de retour visuel pour une cible (interdite, réordonner, déplacer dedans). */
  const getDropStyle = (id: string) => {
    let classes = '';
    if (activeShake === id) classes += ' animate-shake';
    if (forbidden?.id === id) return classes + ' drop-forbidden animate-pulse border-2 border-red-500 bg-red-50';
    if (dropTarget?.id === id) {
      if (dropTarget.mode === 'reorder') classes += ' border-t-2 border-t-[#99334C] bg-[#99334C]/5';
      else classes += ' ring-2 ring-blue-500 bg-blue-50';
    }
    return classes;
  };

  /** Gestionnaires à poser sur une ligne de l'arbre. */
  const rowHandlers = (type: TocItemType, item: any, parentId: string | null) => {
    const id = granuleId(item);
    return {
      draggable: true,
      onDragStart: (e: React.DragEvent) => handleDragStart(e, type, item, parentId),
      onDragOver: (e: React.DragEvent) => handleDragOver(e, type, id, parentId),
      onDragLeave: handleDragLeave,
      onDrop: (e: React.DragEvent) => handleDrop(e, type, id, parentId),
      onDragEnd: handleDragEnd,
    };
  };

  return {
    draggedItem,
    dropTarget,
    setDropTarget,
    handleDragOver,
    handleDrop,
    getDropStyle,
    rowHandlers,
  };
}
