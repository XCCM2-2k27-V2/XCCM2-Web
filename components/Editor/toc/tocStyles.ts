/** Animations, couleurs et icônes de la table des matières. */
import type { TocItemType } from './tocTree';

/** Conteneurs dépliables. */
export const expandVariants = {
  hidden: {
    opacity: 0,
    height: 0,
    transition: {
      height: { duration: 0.2 },
      opacity: { duration: 0.15 }
    }
  },
  visible: {
    opacity: 1,
    height: "auto",
    transition: {
      height: { duration: 0.2 },
      opacity: { duration: 0.15, delay: 0.05 }
    }
  }
};

/** Apparition décalée des éléments. */
export const itemVariants = {
  hidden: { opacity: 0, x: -10 },
  visible: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: {
      delay: i * 0.03,
      duration: 0.2
    }
  })
};

/** Rotation du chevron. */
export const chevronVariants = {
  collapsed: { rotate: 0 },
  expanded: { rotate: 90 }
};

/** Couleur de chaque niveau (icônes, fantôme de glisser). */
export const typeColors: Record<TocItemType, string> = {
  part: '#99334C',
  chapter: '#DC3545',
  paragraph: '#D97706',
  notion: '#28A745'
};

/** Emoji de chaque niveau (fantôme de glisser). */
export const typeIcons: Record<TocItemType, string> = {
  part: '📁',
  chapter: '📖',
  paragraph: '📄',
  notion: '📝'
};

export const getIconColor = (type: TocItemType) => typeColors[type] ?? '#000';
