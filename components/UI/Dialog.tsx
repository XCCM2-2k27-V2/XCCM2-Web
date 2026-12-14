"use client";

import React, { useEffect, useRef } from 'react';

// Éléments que le clavier peut atteindre à l'intérieur de la fenêtre.
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

interface DialogProps {
  /** Identifiant du titre de la fenêtre : relie le titre à la fenêtre pour les lecteurs d'écran. */
  titleId: string;
  /** Appelé quand on appuie sur Échap. */
  onClose: () => void;
  children: React.ReactNode;
  /** Classes du fond assombri (position, couleur, flou). */
  backdropClassName?: string;
  /** Classes du panneau de la fenêtre. */
  className?: string;
  /** Un clic sur le fond assombri (hors du panneau) ferme la fenêtre. Désactivé par défaut. */
  closeOnBackdropClick?: boolean;
}

/**
 * Fenêtre modale accessible (la mise en page reste celle de l'appelant) :
 *  - rôle « dialog » + aria-modal + titre relié (annoncée par les lecteurs d'écran) ;
 *  - Échap ferme la fenêtre ;
 *  - le focus est placé dans la fenêtre à l'ouverture (sauf s'il y est déjà, par exemple via
 *    autoFocus sur un champ), Tab / Maj+Tab restent dans la fenêtre, et le focus est rendu
 *    à l'élément qui l'avait avant l'ouverture quand la fenêtre se ferme.
 *
 * À utiliser en rendu conditionnel : <Dialog>…</Dialog> n'existe dans la page que lorsqu'elle est ouverte.
 */
const Dialog: React.FC<DialogProps> = ({
  titleId,
  onClose,
  children,
  backdropClassName = 'fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4',
  className = '',
  closeOnBackdropClick = false,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  // Élément qui avait le focus AVANT l'ouverture : lu pendant le premier rendu, c'est-à-dire avant que
  // un éventuel autoFocus ne déplace le focus (il s'exécute pendant l'affichage, avant les effets).
  const previouslyFocused = useRef<HTMLElement | null>(
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null,
  );

  // Dernière version de onClose, lue par la référence : l'écouteur clavier n'est pas réinstallé à chaque rendu.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    if (!panel.contains(document.activeElement)) {
      panel.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;

      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const toRestore = previouslyFocused.current;
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      // Le bouton qui a ouvert la fenêtre est encore dans la page : on lui rend le focus.
      if (toRestore && document.contains(toRestore)) toRestore.focus();
    };
  }, []);

  return (
    <div
      className={backdropClassName}
      // e.target === e.currentTarget : seul un clic sur le fond lui-même ferme (pas un clic dans le panneau)
      onClick={closeOnBackdropClick ? (e) => { if (e.target === e.currentTarget) onClose(); } : undefined}
    >
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className={className}>
        {children}
      </div>
    </div>
  );
};

export default Dialog;
