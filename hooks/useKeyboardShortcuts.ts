import { useEffect, useCallback, useRef } from 'react';

type ModifierKey = 'ctrl' | 'cmd' | 'alt' | 'shift' | 'meta';
type KeyCombo = string; // e.g., "cmd+k", "ctrl+shift+s", "esc"

interface ShortcutHandler {
    (event: KeyboardEvent): void;
}

export interface ShortcutConfig {
    handler: ShortcutHandler;
    enabled?: boolean;
    preventDefault?: boolean;
    stopPropagation?: boolean;
    description?: string;
    /**
     * Actif aussi pendant la saisie (champ texte, éditeur).
     * Non précisé : seuls Ctrl/⌘+S et Échap le sont (comportement historique).
     */
    allowInInputs?: boolean;
}

export type ShortcutMap = Record<KeyCombo, ShortcutHandler | ShortcutConfig>;

interface UseKeyboardShortcutsOptions {
    enabled?: boolean;
    target?: 'window' | 'document' | React.RefObject<HTMLElement>;
    /** Ignorer les raccourcis pendant la saisie dans un champ. */
    ignoreInputs?: boolean;
    /** Considérer aussi les zones éditables (l'éditeur de texte) comme des champs. */
    ignoreContentEditable?: boolean;
    /** Ignorer une touche déjà traitée par un autre composant (ex. Ctrl+Z dans l'éditeur). */
    ignoreHandled?: boolean;
}

const isMacPlatform = () =>
    typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

/**
 * Parse a key combo string into its parts
 * Examples: "cmd+k" -> { modifiers: ['cmd'], key: 'k' }
 *           "ctrl+shift+s" -> { modifiers: ['ctrl', 'shift'], key: 's' }
 */
function parseKeyCombo(combo: string): { modifiers: ModifierKey[]; key: string } {
    const parts = combo.toLowerCase().split('+');
    const key = parts.pop() || '';
    const modifiers = parts as ModifierKey[];
    return { modifiers, key };
}

/**
 * La touche pressée correspond-elle à la combinaison ?
 * Les modificateurs doivent être exactement ceux demandés.
 */
export function matchesKeyCombo(
    event: KeyboardEvent,
    combo: { modifiers: ModifierKey[]; key: string } | string
): boolean {
    const { modifiers, key } = typeof combo === 'string' ? parseKeyCombo(combo) : combo;

    const eventKey = (event.key || '').toLowerCase();
    const eventCode = (event.code || '').toLowerCase();

    // Avec Alt (Option sur Mac), la touche produit souvent un autre caractère
    // (Option+M = « µ ») : on se rabat alors sur la touche physique.
    const altFallback =
        event.altKey && !/^[a-z0-9]$/.test(eventKey) && /^[a-z0-9]$/.test(key) &&
        (eventCode === `key${key}` || eventCode === `digit${key}`);

    const keyMatches =
        eventKey === key ||
        eventCode === key ||
        altFallback ||
        (key === 'esc' && eventKey === 'escape') ||
        (key === 'space' && eventKey === ' ') ||
        (key === 'up' && eventKey === 'arrowup') ||
        (key === 'down' && eventKey === 'arrowdown') ||
        (key === 'left' && eventKey === 'arrowleft') ||
        (key === 'right' && eventKey === 'arrowright');

    if (!keyMatches) return false;

    // cmd = ⌘ sur Mac, Ctrl ailleurs
    const isMac = isMacPlatform();
    const hasCtrl = modifiers.includes('ctrl');
    const hasCmd = modifiers.includes('cmd');
    const hasAlt = modifiers.includes('alt');
    const hasShift = modifiers.includes('shift');
    const hasMeta = modifiers.includes('meta');

    return (
        event.ctrlKey === (hasCtrl || (hasCmd && !isMac)) &&
        event.metaKey === (hasMeta || (hasCmd && isMac)) &&
        event.altKey === hasAlt &&
        event.shiftKey === hasShift
    );
}

/** La cible est-elle un champ de saisie (ou une zone éditable si demandé) ? */
function isInputElement(element: EventTarget | null, includeContentEditable = true): boolean {
    if (!element || !(element instanceof HTMLElement)) return false;

    const tagName = element.tagName.toLowerCase();
    return (
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        (includeContentEditable && (element.isContentEditable || !!element.closest?.('[contenteditable="true"]')))
    );
}

/** Raccourcis actifs par défaut pendant la saisie. */
const LEGACY_ALLOWED_IN_INPUTS = ['cmd+s', 'ctrl+s', 'esc'];

/**
 * useKeyboardShortcuts - Centralized keyboard shortcut management
 *
 * @example
 * useKeyboardShortcuts({
 *   'cmd+k': openCommandPalette,
 *   'cmd+s': { handler: () => saveDocument(), allowInInputs: true },
 *   'esc': closeModals,
 * });
 */
export function useKeyboardShortcuts(
    shortcuts: ShortcutMap,
    options: UseKeyboardShortcutsOptions = {}
): void {
    const {
        enabled = true,
        target = 'window',
        ignoreInputs = true,
        ignoreContentEditable = true,
        ignoreHandled = true,
    } = options;

    const shortcutsRef = useRef(shortcuts);
    shortcutsRef.current = shortcuts;

    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            if (!enabled) return;
            if (ignoreHandled && event.defaultPrevented) return;

            const typing = ignoreInputs && isInputElement(event.target, ignoreContentEditable);

            for (const [combo, configOrHandler] of Object.entries(shortcutsRef.current)) {
                if (!matchesKeyCombo(event, parseKeyCombo(combo))) continue;

                const config: ShortcutConfig =
                    typeof configOrHandler === 'function'
                        ? { handler: configOrHandler }
                        : configOrHandler;

                if (config.enabled === false) continue;

                if (typing) {
                    const allowed = config.allowInInputs ?? LEGACY_ALLOWED_IN_INPUTS.includes(combo.toLowerCase());
                    if (!allowed) continue;
                }

                if (config.preventDefault !== false) event.preventDefault();
                if (config.stopPropagation) event.stopPropagation();

                config.handler(event);
                break;
            }
        },
        [enabled, ignoreInputs, ignoreContentEditable, ignoreHandled]
    );

    useEffect(() => {
        if (!enabled) return;

        let targetElement: Window | Document | HTMLElement | null = null;

        if (target === 'window') {
            targetElement = window;
        } else if (target === 'document') {
            targetElement = document;
        } else if (target && 'current' in target) {
            targetElement = target.current;
        }

        if (!targetElement) return;

        targetElement.addEventListener('keydown', handleKeyDown as EventListener);

        return () => {
            targetElement?.removeEventListener('keydown', handleKeyDown as EventListener);
        };
    }, [enabled, target, handleKeyDown]);
}

// ============= CATALOGUE DES RACCOURCIS =============

export type ShortcutGroup = 'Général' | 'Navigation' | 'Panneaux' | 'Mise en forme' | 'Blocs' | 'Table des matières';

/** Ordre d'affichage des groupes dans l'aide. */
export const SHORTCUT_GROUPS: ShortcutGroup[] = ['Général', 'Navigation', 'Panneaux', 'Mise en forme', 'Blocs', 'Table des matières'];

export interface ShortcutInfo {
    /** Identifiant stable (utilisé pour brancher l'action). */
    id: string;
    /** Combinaisons acceptées, au format du hook (« cmd+s »). La première est affichée. */
    combos: string[];
    label: string;
    group: ShortcutGroup;
    /** Précision affichée à côté du libellé. */
    hint?: string;
}

/**
 * Tous les raccourcis de l'éditeur, en un seul endroit.
 * - Général, Navigation et Panneaux : branchés par l'éditeur
 *   (app/edit/XCCM2Editor.tsx) et par useGlobalKeyboardShortcuts.
 * - Mise en forme et Blocs : fournis par l'éditeur de texte (TipTap),
 *   listés ici pour l'aide (panneau Tutoriel).
 */
export const SHORTCUT_CATALOG: ShortcutInfo[] = [
    // Général
    { id: 'save', combos: ['cmd+s'], label: 'Enregistrer', group: 'Général' },
    { id: 'palette', combos: ['cmd+k'], label: 'Palette de commandes', group: 'Général' },
    { id: 'undoStructure', combos: ['cmd+z'], label: 'Annuler un changement de structure', group: 'Général', hint: 'Hors du texte : renommage, déplacement…' },
    { id: 'redoStructure', combos: ['cmd+y', 'cmd+shift+z'], label: 'Rétablir un changement de structure', group: 'Général', hint: 'Hors du texte' },
    { id: 'zen', combos: ['alt+z'], label: 'Mode zen', group: 'Général' },
    { id: 'shortcuts', combos: ['f1', 'shift+?'], label: 'Afficher les raccourcis', group: 'Général', hint: '« ? » hors du texte' },
    { id: 'escape', combos: ['esc'], label: 'Quitter la carte mentale ou le mode zen', group: 'Général', hint: 'Hors du texte' },

    // Navigation
    { id: 'mindMap', combos: ['alt+m'], label: 'Basculer carte mentale / éditeur', group: 'Navigation' },
    { id: 'prevNotion', combos: ['alt+up'], label: 'Notion précédente', group: 'Navigation' },
    { id: 'nextNotion', combos: ['alt+down'], label: 'Notion suivante', group: 'Navigation' },

    // Panneaux
    { id: 'panelAI', combos: ['alt+i'], label: 'Assistant IA', group: 'Panneaux' },
    { id: 'panelComments', combos: ['alt+c'], label: 'Commentaires', group: 'Panneaux' },
    { id: 'panelExercises', combos: ['alt+x'], label: 'Exercices', group: 'Panneaux' },
    { id: 'history', combos: ['alt+h'], label: 'Historique de la notion', group: 'Panneaux' },

    // Mise en forme (TipTap)
    { id: 'bold', combos: ['cmd+b'], label: 'Gras', group: 'Mise en forme' },
    { id: 'italic', combos: ['cmd+i'], label: 'Italique', group: 'Mise en forme' },
    { id: 'underline', combos: ['cmd+u'], label: 'Souligné', group: 'Mise en forme' },
    { id: 'strike', combos: ['cmd+shift+s'], label: 'Barré', group: 'Mise en forme' },
    { id: 'highlight', combos: ['cmd+shift+h'], label: 'Surligner', group: 'Mise en forme' },
    { id: 'code', combos: ['cmd+e'], label: 'Code', group: 'Mise en forme' },
    { id: 'alignLeft', combos: ['cmd+shift+l'], label: 'Aligner à gauche', group: 'Mise en forme' },
    { id: 'alignCenter', combos: ['cmd+shift+e'], label: 'Centrer', group: 'Mise en forme' },
    { id: 'alignRight', combos: ['cmd+alt+r'], label: 'Aligner à droite', group: 'Mise en forme', hint: 'Ctrl+Maj+R est réservé au navigateur' },
    { id: 'alignJustify', combos: ['cmd+shift+j'], label: 'Justifier', group: 'Mise en forme' },
    { id: 'undoText', combos: ['cmd+z'], label: 'Annuler la frappe', group: 'Mise en forme', hint: 'Dans le texte' },
    { id: 'redoText', combos: ['cmd+shift+z', 'cmd+y'], label: 'Rétablir la frappe', group: 'Mise en forme', hint: 'Dans le texte' },

    // Blocs (TipTap)
    { id: 'slash', combos: ['/'], label: 'Insérer un bloc (image, tableau, formule…)', group: 'Blocs', hint: 'En début de ligne' },
    { id: 'mention', combos: ['@'], label: 'Mentionner une notion', group: 'Blocs', hint: 'En début de mot' },
    { id: 'openMention', combos: ['cmd+enter'], label: 'Ouvrir la notion mentionnée', group: 'Blocs', hint: 'Mention sélectionnée, ou Ctrl+clic' },
    { id: 'heading1', combos: ['cmd+alt+1'], label: 'Titre 1', group: 'Blocs' },
    { id: 'heading2', combos: ['cmd+alt+2'], label: 'Titre 2', group: 'Blocs' },
    { id: 'heading3', combos: ['cmd+alt+3'], label: 'Titre 3', group: 'Blocs' },
    { id: 'bulletList', combos: ['cmd+shift+8'], label: 'Liste à puces', group: 'Blocs' },
    { id: 'orderedList', combos: ['cmd+shift+7'], label: 'Liste numérotée', group: 'Blocs' },
    { id: 'blockquote', combos: ['cmd+shift+b'], label: 'Citation', group: 'Blocs' },

    // Table des matières (hooks/useKeyboardNavigation.ts, quand elle a le focus)
    { id: 'tocMove', combos: ['up', 'down'], label: 'Élément précédent / suivant', group: 'Table des matières', hint: 'Cliquez d’abord dans la table' },
    { id: 'tocExpand', combos: ['right', 'left'], label: 'Déplier / replier', group: 'Table des matières' },
    { id: 'tocOpen', combos: ['enter'], label: 'Ouvrir la notion ou la partie', group: 'Table des matières' },
    { id: 'tocRename', combos: ['f2'], label: 'Renommer', group: 'Table des matières' },
    { id: 'tocDelete', combos: ['delete'], label: 'Supprimer', group: 'Table des matières' },
    { id: 'tocFirstLast', combos: ['home', 'end'], label: 'Premier / dernier élément', group: 'Table des matières' },
];

/** Combinaisons d'un raccourci du catalogue. */
export function shortcutCombos(id: string): string[] {
    return SHORTCUT_CATALOG.find(s => s.id === id)?.combos ?? [];
}

/** Libellé affichable de la 1re combinaison d'un raccourci (« Ctrl+S »). */
export function shortcutLabel(id: string): string | undefined {
    const combo = shortcutCombos(id)[0];
    return combo ? formatShortcut(combo) : undefined;
}

/**
 * Construit la table du hook à partir du catalogue :
 * `{ save: {...} }` devient `{ 'cmd+s': {...} }`.
 */
export function shortcutsFromCatalog(
    actions: Record<string, ShortcutHandler | ShortcutConfig | undefined>
): ShortcutMap {
    const map: ShortcutMap = {};
    for (const [id, action] of Object.entries(actions)) {
        if (!action) continue;
        for (const combo of shortcutCombos(id)) map[combo] = action;
    }
    return map;
}

/**
 * Helper to get a human-readable shortcut string
 */
export function formatShortcut(combo: string): string {
    const isMac = isMacPlatform();

    return combo
        .split('+')
        .map((part) => {
            switch (part.toLowerCase()) {
                case 'cmd':
                    return isMac ? '⌘' : 'Ctrl';
                case 'ctrl':
                    return isMac ? '⌃' : 'Ctrl';
                case 'alt':
                    return isMac ? '⌥' : 'Alt';
                case 'shift':
                    return isMac ? '⇧' : 'Shift';
                case 'meta':
                    return isMac ? '⌘' : 'Win';
                case 'esc':
                    return 'Esc';
                case 'enter':
                    return '↵';
                case 'backspace':
                    return '⌫';
                case 'delete':
                    return 'Del';
                case 'up':
                    return '↑';
                case 'down':
                    return '↓';
                case 'left':
                    return '←';
                case 'right':
                    return '→';
                case 'space':
                    return 'Space';
                default:
                    return part.toUpperCase();
            }
        })
        .join(isMac ? '' : '+');
}

/**
 * ShortcutDisplay component helper
 */
export function getShortcutParts(combo: string): string[] {
    const isMac = isMacPlatform();

    return combo.split('+').map((part) => {
        switch (part.toLowerCase()) {
            case 'cmd':
                return isMac ? '⌘' : 'Ctrl';
            case 'ctrl':
                return isMac ? '⌃' : 'Ctrl';
            case 'alt':
                return isMac ? '⌥' : 'Alt';
            case 'shift':
                return isMac ? '⇧' : 'Shift';
            case 'esc':
                return 'Esc';
            case 'up':
                return '↑';
            case 'down':
                return '↓';
            case 'left':
                return '←';
            case 'right':
                return '→';
            case 'enter':
                return 'Entrée';
            case 'delete':
                return 'Suppr';
            case 'home':
                return 'Début';
            case 'end':
                return 'Fin';
            default:
                return part.toUpperCase();
        }
    });
}

export default useKeyboardShortcuts;
