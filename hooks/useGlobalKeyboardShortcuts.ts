"use client";

import { useCommandPalette } from '@/hooks/useCommandPalette';
import { shortcutsFromCatalog, useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

/**
 * Raccourcis valables sur toutes les pages (branché dans app/providers.tsx).
 * Les raccourcis propres à l'éditeur sont dans app/edit/XCCM2Editor.tsx ;
 * la liste complète est dans SHORTCUT_CATALOG.
 */
export function useGlobalKeyboardShortcuts() {
    const toggle = useCommandPalette((s) => s.toggle);

    useKeyboardShortcuts(shortcutsFromCatalog({
        // Palette de commandes, même pendant la saisie
        palette: { handler: () => toggle(), allowInInputs: true },
        // Mode zen : passe par la commande enregistrée par l'éditeur (absente ailleurs)
        zen: {
            allowInInputs: true,
            handler: () => {
                useCommandPalette.getState().commands.find((c) => c.id === 'editor.zen')?.action();
            },
        },
    }), { ignoreHandled: false });
}
