/**
 * Variantes d'encadré pédagogique (NoteBlock).
 * `note` est conservée pour l'affichage des encadrés créés avant les variantes.
 */
export type NoteVariant = 'note' | 'definition' | 'exemple' | 'attention' | 'a-retenir';

export interface NoteVariantConfig {
    label: string;
    title: string;
    icon: string;
    /** Classe utilitaire appliquée au bloc (couleurs de fond/bordure). */
    className: string;
}

export const NOTE_VARIANTS: Record<NoteVariant, NoteVariantConfig> = {
    note: {
        label: 'Note',
        title: 'Note',
        icon: '📝',
        className: 'note-block--note',
    },
    definition: {
        label: 'Définition',
        title: 'Définition',
        icon: '📘',
        className: 'note-block--definition',
    },
    exemple: {
        label: 'Exemple',
        title: 'Exemple',
        icon: '💡',
        className: 'note-block--exemple',
    },
    attention: {
        label: 'Attention',
        title: 'Attention',
        icon: '⚠️',
        className: 'note-block--attention',
    },
    'a-retenir': {
        label: 'À retenir',
        title: 'À retenir',
        icon: '🎯',
        className: 'note-block--a-retenir',
    },
};

/** Variantes proposées dans le menu « / » et le sélecteur. */
export const SELECTABLE_NOTE_VARIANTS: NoteVariant[] = [
    'definition',
    'exemple',
    'attention',
    'a-retenir',
];

export function getNoteVariant(variant: string | null | undefined): NoteVariantConfig {
    return NOTE_VARIANTS[(variant as NoteVariant) || 'note'] || NOTE_VARIANTS.note;
}
