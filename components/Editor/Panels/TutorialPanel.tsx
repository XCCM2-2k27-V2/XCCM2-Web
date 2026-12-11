"use client";

import React, { useMemo, useState } from 'react';
import { BookOpen, Zap, Slash, Code, Type, List, Layout, FileText, PlusCircle, ImageIcon, Bot, Maximize, Info, Sigma, HelpCircle, Eye, Search } from 'lucide-react';
import { SHORTCUT_CATALOG, SHORTCUT_GROUPS, getShortcutParts, type ShortcutInfo } from '@/hooks/useKeyboardShortcuts';

/** Une combinaison affichée touche par touche : Ctrl + Shift + S. */
const KeyCombo: React.FC<{ combo: string }> = ({ combo }) => (
    <span className="inline-flex items-center gap-0.5">
        {getShortcutParts(combo).map((part, i) => (
            <React.Fragment key={i}>
                {i > 0 && <span className="text-[10px] text-gray-400">+</span>}
                <kbd className="min-w-[1.5rem] text-center px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 border-b-2 rounded text-[11px] font-mono text-gray-700 dark:text-gray-200">
                    {part}
                </kbd>
            </React.Fragment>
        ))}
    </span>
);

/** Filtre les raccourcis sur le libellé, la précision, le groupe ou les touches. */
export function filterShortcuts(list: ShortcutInfo[], query: string): ShortcutInfo[] {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(s =>
        [s.label, s.hint ?? '', s.group, ...s.combos, ...s.combos.flatMap(getShortcutParts)]
            .some(text => text.toLowerCase().includes(q))
    );
}

type Tab = 'shortcuts' | 'slash';

const TutorialPanel: React.FC<{ initialTab?: Tab }> = ({ initialTab = 'shortcuts' }) => {
    const [tab, setTab] = useState<Tab>(initialTab);
    const [query, setQuery] = useState('');
    const visibleShortcuts = useMemo(() => filterShortcuts(SHORTCUT_CATALOG, query), [query]);

    const commandsByCategory = {
        'Formatage': [
            { command: '/h1', title: 'Titre 1', description: 'Grand titre de section', icon: Type },
            { command: '/h2', title: 'Titre 2', description: 'Sous-titre moyen', icon: Type },
            { command: '/ul', title: 'Liste à puces', description: 'Liste non-ordonnée simple', icon: List },
            { command: '/ol', title: 'Liste numérotée', description: 'Liste ordonnée séquentielle', icon: List },
        ],
        'Structure': [
            { command: '/part', title: 'Nouvelle Partie', description: 'Ajouter une Part structurelle', icon: Layout },
            { command: '/chapter', title: 'Nouveau Chapitre', description: 'Ajouter un Chapitre au plan', icon: BookOpen },
            { command: '/paragraph', title: 'Nouveau Paragraphe', description: 'Ajouter une section de texte', icon: PlusCircle },
            { command: '/notion', title: 'Nouvelle Notion', description: 'Ajouter un grain de contenu', icon: FileText },
        ],
        'Pédagogie': [
            { command: '/math', title: 'Mathématiques', description: 'Formule LaTeX (KaTeX)', icon: Sigma },
            { command: '/quiz', title: 'Quiz Rapide', description: 'Question à choix multiples', icon: HelpCircle },
            { command: '/hint', title: 'Indice / Découverte', description: 'Bloc pliable pour révéler des infos', icon: Eye },
            { command: '/code', title: 'Code Interactif', description: 'Bloc de code avec exécution', icon: Code },
        ],
        'Design': [
            { command: '/capture', title: 'Zone de Capture', description: 'Encadré pour capture d\'écran', icon: Maximize },
            { command: '/note', title: 'Bloc Note', description: 'Encadré bleu pour remarques', icon: Info },
        ],
        'Média & Avancé': [
            { command: '/image', title: 'Image', description: 'Insérer une image depuis votre PC', icon: ImageIcon },
            { command: '/ai', title: 'Assistant IA', description: 'Demander à l\'IA de rédiger', icon: Bot },
        ]
    };


    return (
        <div className="flex flex-col h-full overflow-y-auto custom-scrollbar">
            <div className="mb-6">
                <div className="flex items-center gap-2 mb-2">
                    <div className="p-2 bg-[#99334C]/10 rounded-lg">
                        <BookOpen className="w-5 h-5 text-[#99334C]" />
                    </div>
                    <h3 className="text-lg font-bold text-gray-900">Guide de l'Éditeur</h3>
                </div>
                <p className="text-sm text-gray-500">Maîtrisez toutes les fonctionnalités de l'éditeur XCCM2</p>
            </div>

            {/* Onglets */}
            <div role="tablist" aria-label="Guide" className="flex gap-1 p-1 mb-5 bg-gray-100 dark:bg-gray-800 rounded-xl">
                {([['shortcuts', 'Raccourcis clavier', Zap], ['slash', 'Commandes /', Slash]] as const).map(([id, label, Icon]) => (
                    <button
                        key={id}
                        role="tab"
                        aria-selected={tab === id}
                        onClick={() => setTab(id)}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${tab === id
                            ? 'bg-white dark:bg-gray-900 text-[#99334C] shadow-sm'
                            : 'text-gray-500 hover:text-[#99334C]'}`}
                    >
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                    </button>
                ))}
            </div>

            {/* Commandes Slash */}
            {tab === 'slash' && <div className="mb-6">
                <div className="flex items-center gap-2 mb-4">
                    <Slash className="w-4 h-4 text-[#99334C]" />
                    <h4 className="font-semibold text-gray-800">Commandes Slash</h4>
                </div>

                {Object.entries(commandsByCategory).map(([category, commands]) => (
                    <div key={category} className="mb-4">
                        <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 px-1">
                            {category}
                        </div>
                        <div className="space-y-2">
                            {commands.map((cmd) => {
                                const Icon = cmd.icon;
                                return (
                                    <div key={cmd.command} className="p-2 bg-gradient-to-br from-gray-50 to-white border border-gray-200 rounded-lg hover:border-[#99334C]/30 transition-colors">
                                        <div className="flex items-start gap-2">
                                            <div className="p-1 bg-[#99334C]/10 rounded shrink-0">
                                                <Icon className="w-3 h-3 text-[#99334C]" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-0.5">
                                                    <code className="px-1.5 py-0.5 bg-gray-900 text-white text-[10px] rounded font-mono">
                                                        {cmd.command}
                                                    </code>
                                                    <span className="font-medium text-xs text-gray-900">{cmd.title}</span>
                                                </div>
                                                <p className="text-[10px] text-gray-600">{cmd.description}</p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>}

            {/* Raccourcis Clavier (générés depuis SHORTCUT_CATALOG) */}
            {tab === 'shortcuts' && (
                <div data-testid="shortcut-list">
                    <div className="relative mb-4">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Chercher un raccourci (ex. : enregistrer, alt)…"
                            aria-label="Chercher un raccourci"
                            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-2 focus:ring-[#99334C]"
                        />
                    </div>

                    {visibleShortcuts.length === 0 && (
                        <p className="text-sm text-gray-400 text-center py-6">Aucun raccourci trouvé.</p>
                    )}

                    {SHORTCUT_GROUPS.map(group => {
                        const items = visibleShortcuts.filter(s => s.group === group);
                        if (items.length === 0) return null;
                        return (
                            <section key={group} className="mb-5" aria-label={group}>
                                <h5 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 px-1">{group}</h5>
                                <ul className="space-y-1">
                                    {items.map(s => (
                                        <li key={s.id} className="flex items-center justify-between gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors">
                                            <div className="min-w-0">
                                                <span className="text-sm text-gray-700 dark:text-gray-200">{s.label}</span>
                                                {s.hint && <span className="block text-[11px] text-gray-400">{s.hint}</span>}
                                            </div>
                                            <span className="flex flex-col items-end gap-1 shrink-0">
                                                {s.combos.map((combo, i) => (
                                                    <span key={combo} className="flex items-center gap-1">
                                                        {i > 0 && <span className="text-[10px] text-gray-400">ou</span>}
                                                        <KeyCombo combo={combo} />
                                                    </span>
                                                ))}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        );
                    })}

                    <p className="text-[11px] text-gray-400 px-1">
                        Sur Mac, Ctrl est remplacé par ⌘ et Alt par ⌥. Ouvrez cette liste à tout moment avec F1.
                    </p>
                </div>
            )}

            {/* Astuce finale */}
            <div className="mt-6 p-4 bg-gradient-to-br from-purple-50 to-pink-50 rounded-2xl border border-purple-100">
                <p className="text-xs text-purple-800 leading-relaxed">
                    <strong>💡 Astuce Pro :</strong> Tapez <code className="px-1 py-0.5 bg-white rounded">/</code> n'importe où dans l'éditeur pour ouvrir le menu des commandes. Utilisez les flèches ↑↓ pour naviguer et Entrée pour sélectionner.
                </p>
            </div>
        </div>
    );
};

export default TutorialPanel;
