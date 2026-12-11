/**
 * Règles du glisser-déposer de la table des matières (fonctions pures).
 * - `evaluateDragOver` : la cible survolée est-elle permise, et en quel mode ?
 * - `planDrop`        : que faire concrètement au moment du dépôt ?
 */
import type { Part } from '@/services/structureService';
import { childrenOf, granuleId, type TocItemType } from './tocTree';

export interface DraggedTocItem {
  type: TocItemType;
  id: string;
  parentId: string | null;
  item: any;
}

export type DropMode = 'reorder' | 'move-into';

export interface DropTarget {
  type: TocItemType;
  id: string;
  mode: DropMode;
}

export type DragOverResult =
  | { kind: 'forbidden'; reason: string }
  | { kind: 'target'; target: DropTarget }
  | { kind: 'none' };

/** Évalue la cible survolée pendant un glisser interne. */
export function evaluateDragOver(
  dragged: DraggedTocItem,
  targetType: TocItemType,
  targetId: string,
  targetParentId: string | null
): DragOverResult {
  const { type: dragType, id: dragId, parentId: dragParentId } = dragged;

  // 1. Pas sur soi-même
  if (dragId === targetId) {
    return { kind: 'forbidden', reason: '❌ Impossible de déposer un élément sur lui-même' };
  }
  // 2. Règles hiérarchiques strictes
  if (dragType === 'part' && targetType !== 'part') {
    return { kind: 'forbidden', reason: "❌ Une partie ne peut être déplacée que parmi d'autres parties" };
  }
  if (dragType === 'chapter' && (targetType === 'paragraph' || targetType === 'notion')) {
    return { kind: 'forbidden', reason: "❌ Un chapitre ne peut aller que dans une partie ou parmi d'autres chapitres" };
  }
  if (dragType === 'paragraph' && targetType === 'notion') {
    return { kind: 'forbidden', reason: '❌ Un paragraphe ne peut pas être déplacé dans une notion' };
  }
  // 3. Pas de parent dans son propre enfant (zone de fin des chapitres d'une partie)
  if (dragType === 'part' && targetId.includes('chapter')) {
    return { kind: 'forbidden', reason: '❌ Impossible de déplacer un parent dans son propre enfant' };
  }

  // Zones « fin de liste »
  if (targetId.endsWith('-end')) {
    if (
      (targetId === 'root-end' && dragType === 'part') ||
      (targetId.endsWith('-chapters-end') && dragType === 'chapter') ||
      (targetId.endsWith('-paragraphs-end') && dragType === 'paragraph') ||
      (targetId.endsWith('-notions-end') && dragType === 'notion')
    ) {
      return { kind: 'target', target: { type: dragType, id: targetId, mode: 'reorder' } };
    }
  }

  // Sur un élément du même type
  if (dragType === targetType) {
    const mode: DropMode = dragParentId === targetParentId ? 'reorder' : 'move-into';
    return { kind: 'target', target: { type: targetType, id: targetId, mode } };
  }

  // Directement dans un nouveau parent
  if (
    (dragType === 'chapter' && targetType === 'part') ||
    (dragType === 'paragraph' && targetType === 'chapter') ||
    (dragType === 'notion' && targetType === 'paragraph')
  ) {
    if (targetId !== dragParentId) {
      return { kind: 'target', target: { type: targetType, id: targetId, mode: 'move-into' } };
    }
  }

  return { kind: 'none' };
}

export type DropPlan =
  | { kind: 'reorder'; type: TocItemType; parentId: string | null; items: any[] }
  /** `optimistic: false` : déplacement envoyé tel quel, sans mise à jour locale préalable. */
  | { kind: 'move'; type: 'chapter' | 'paragraph' | 'notion'; id: string; newParentId: string; optimistic: boolean }
  | { kind: 'none' };

/** Calcule l'action à effectuer pour un dépôt interne. */
export function planDrop(
  structure: Part[],
  dragged: DraggedTocItem,
  targetType: TocItemType,
  targetId: string,
  targetParentId: string | null
): DropPlan {
  const { type: dragType, id: dragId, parentId: dragParentId } = dragged;

  // Dépôt en fin de liste
  if (targetId.endsWith('-end')) {
    const items = childrenOf(structure, dragType, targetParentId);
    const dragIndex = items.findIndex(i => granuleId(i) === dragId);
    if (dragIndex !== -1) {
      const [moved] = items.splice(dragIndex, 1);
      items.push(moved);
      return { kind: 'reorder', type: dragType, parentId: targetParentId, items };
    }
    if (dragType !== 'part' && dragParentId !== targetParentId && targetParentId) {
      return { kind: 'move', type: dragType, id: dragId, newParentId: targetParentId, optimistic: false };
    }
    return { kind: 'none' };
  }

  // Réordonnancement parmi les frères
  if (dragType === targetType && dragParentId === targetParentId) {
    if (dragId === targetId) return { kind: 'none' };
    const items = childrenOf(structure, dragType, targetParentId);
    const dragIndex = items.findIndex(i => granuleId(i) === dragId);
    const dropIndex = items.findIndex(i => granuleId(i) === targetId);
    if (dragIndex === -1 || dropIndex === -1) return { kind: 'none' };
    const [moved] = items.splice(dragIndex, 1);
    items.splice(dropIndex, 0, moved);
    return { kind: 'reorder', type: dragType, parentId: targetParentId, items };
  }

  // Changement de parent
  if (dragType === 'part') return { kind: 'none' };
  if (
    (dragType === 'chapter' && targetType === 'part') ||
    (dragType === 'paragraph' && targetType === 'chapter') ||
    (dragType === 'notion' && targetType === 'paragraph')
  ) {
    return { kind: 'move', type: dragType, id: dragId, newParentId: targetId, optimistic: true };
  }
  if (dragType === targetType && dragParentId !== targetParentId && targetParentId) {
    // Déposé sur un frère d'un autre parent : rejoint ce parent
    return { kind: 'move', type: dragType, id: dragId, newParentId: targetParentId, optimistic: true };
  }
  return { kind: 'none' };
}
