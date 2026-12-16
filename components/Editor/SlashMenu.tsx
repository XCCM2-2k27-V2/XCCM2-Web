"use client";

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Heading1,
    Heading2,
    List,
    ListOrdered,
    Image as ImageIcon,
    Bot,
    Layout,
    BookOpen,
    FileText,
    PlusCircle,
    Maximize,
    Sigma,
    HelpCircle,
    Eye,
    Code,
    Link,
    GitFork,
    Table as TableIcon,
    BookMarked,
    Lightbulb,
    AlertTriangle,
    Target,
    Video,
    AudioLines,
    Globe
} from 'lucide-react';
import GlassPanel from '../UI/GlassPanel';

interface SlashCommand {
    id: string;
    label: string;
    description: string;
    icon: React.ReactNode;
    action: () => void;
    category: string;
    aliases?: string[];
}

interface SlashMenuProps {
    position: { top: number; left: number };
    onClose: () => void;
    onSelect: (command: SlashCommand) => void;
    filter: string;
}

export const SlashMenu: React.FC<SlashMenuProps> = ({
    position,
    onClose,
    onSelect,
    filter
}) => {
    const [selectedIndex, setSelectedIndex] = useState(0);
    const menuRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

    const commands: SlashCommand[] = [
        {
            id: 'h1',
            label: 'Titre 1',
            description: 'Grand titre de section',
            icon: <Heading1 size={18} />,
            action: () => { },
            category: 'Formatage',
            aliases: ['h1', 't1', 'titre1']
        },
        {
            id: 'h2',
            label: 'Titre 2',
            description: 'Sous-titre moyen',
            icon: <Heading2 size={18} />,
            action: () => { },
            category: 'Formatage',
            aliases: ['h2', 't2', 'titre2']
        },
        {
            id: 'ul',
            label: 'Liste à puces',
            description: 'Liste non-ordonnée simple',
            icon: <List size={18} />,
            action: () => { },
            category: 'Formatage',
            aliases: ['ul', 'liste', 'bullet']
        },
        {
            id: 'ol',
            label: 'Liste numérotée',
            description: 'Liste ordonnée séquentielle',
            icon: <ListOrdered size={18} />,
            action: () => { },
            category: 'Formatage',
            aliases: ['ol', 'num', 'ordered']
        },
        {
            id: 'video',
            label: 'Vidéo',
            description: 'Insérer une vidéo (MP4, WebM, Ogg)',
            icon: <Video size={18} />,
            action: () => { },
            category: 'Média',
            aliases: ['video', 'vidéo', 'film', 'mp4', 'clip']
        },
        {
            id: 'audio',
            label: 'Audio',
            description: 'Insérer un fichier audio (MP3, WAV, Ogg, M4A)',
            icon: <AudioLines size={18} />,
            action: () => { },
            category: 'Média',
            aliases: ['audio', 'son', 'musique', 'mp3', 'wav', 'podcast']
        },
        {
            id: 'embed',
            label: 'Contenu externe',
            description: 'Intégrer YouTube, Vimeo, Dailymotion, Loom, Google Slides',
            icon: <Globe size={18} />,
            action: () => { },
            category: 'Média',
            aliases: ['embed', 'iframe', 'youtube', 'vimeo', 'dailymotion', 'loom', 'slides', 'externe', 'integrer', 'intégrer']
        },
        {
            id: 'table',
            label: 'Tableau',
            description: 'Insérer un tableau 3 × 3 éditable',
            icon: <TableIcon size={18} />,
            action: () => { },
            category: 'Structure',
            aliases: ['table', 'tableau', 'tab', 'grille', 'grid']
        },
        {
            id: 'image',
            label: 'Image',
            description: 'Insérer une image depuis votre PC',
            icon: <ImageIcon size={18} />,
            action: () => { },
            category: 'Média',
            aliases: ['img', 'image', 'photo', 'pic']
        },
        {
            id: 'ai',
            label: 'Assistant IA',
            description: 'Demander à l\'IA de rédiger',
            icon: <Bot size={18} />,
            action: () => { },
            category: 'Avancé',
            aliases: ['ai', 'ia', 'bot', 'chat', 'gen']
        },
        {
            id: 'part',
            label: 'Nouvelle Partie',
            description: 'Ajouter une Part structurelle',
            icon: <Layout size={18} />,
            action: () => { },
            category: 'Structure',
            aliases: ['part', 'partie', 'p']
        },
        {
            id: 'chapter',
            label: 'Nouveau Chapitre',
            description: 'Ajouter un Chapitre au plan',
            icon: <BookOpen size={18} />,
            action: () => { },
            category: 'Structure',
            aliases: ['chap', 'chapter', 'chapitre', 'c']
        },
        {
            id: 'paragraph',
            label: 'Nouveau Paragraphe',
            description: 'Ajouter une section de texte',
            icon: <PlusCircle size={18} />,
            action: () => { },
            category: 'Structure',
            aliases: ['para', 'p', 'paragraph', 'paragraphe']
        },
        {
            id: 'notion',
            label: 'Nouvelle Notion',
            description: 'Ajouter un grain de contenu',
            icon: <FileText size={18} />,
            action: () => { },
            category: 'Structure',
            aliases: ['notion', 'n', 'grain', 'concept']
        },
        {
            id: 'capture',
            label: 'Zone de Capture',
            description: 'Encadré pour capture d\'écran',
            icon: <Maximize size={18} />,
            action: () => { },
            category: 'Design',
            aliases: ['capt', 'capture', 'zone', 'screen']
        },
        {
            id: 'note-definition',
            label: 'Encadré : Définition',
            description: 'Mettre en avant une définition',
            icon: <BookMarked size={18} />,
            action: () => { },
            category: 'Encadrés',
            aliases: ['note', 'definition', 'def', 'info', 'remarque', 'bloc']
        },
        {
            id: 'note-exemple',
            label: 'Encadré : Exemple',
            description: 'Illustrer par un exemple',
            icon: <Lightbulb size={18} />,
            action: () => { },
            category: 'Encadrés',
            aliases: ['exemple', 'example', 'illustration', 'cas']
        },
        {
            id: 'note-attention',
            label: 'Encadré : Attention',
            description: 'Signaler un piège ou une erreur fréquente',
            icon: <AlertTriangle size={18} />,
            action: () => { },
            category: 'Encadrés',
            aliases: ['attention', 'warning', 'erreur', 'piege', 'piège']
        },
        {
            id: 'note-a-retenir',
            label: 'Encadré : À retenir',
            description: 'Résumer l’essentiel à mémoriser',
            icon: <Target size={18} />,
            action: () => { },
            category: 'Encadrés',
            aliases: ['a-retenir', 'retenir', 'essentiel', 'resume', 'résumé', 'key']
        },
        {
            id: 'math',
            label: 'Mathématiques',
            description: 'Formule LaTeX (KaTeX)',
            icon: <Sigma size={18} />,
            action: () => { },
            category: 'Pédagogie',
            aliases: ['math', 'latex', 'sigma', 'formule', 'eq']
        },
        {
            id: 'quiz',
            label: 'Quiz Rapide',
            description: 'Question à choix multiples',
            icon: <HelpCircle size={18} />,
            action: () => { },
            category: 'Pédagogie',
            aliases: ['quiz', 'qcm', 'question', 'exam']
        },
        {
            id: 'hint',
            label: 'Indice / Découverte',
            description: 'Bloc pliable pour révéler des infos',
            icon: <Eye size={18} />,
            action: () => { },
            category: 'Pédagogie',
            aliases: ['hint', 'indice', 'discovery', 'secret']
        },
        {
            id: 'code',
            label: 'Code Interactif',
            description: 'Bloc de code avec exécution',
            icon: <Code size={18} />,
            action: () => { },
            category: 'Pédagogie',
            aliases: ['code', 'js', 'script', 'run']
        },
        {
            id: 'refnotion',
            label: 'Référencer une Notion',
            description: 'Mentionner une notion du projet (raccourci : @)',
            icon: <Link size={18} />,
            action: () => { },
            category: 'Graphe de Connaissances',
            aliases: ['ref', 'lien', 'xref', 'refnotion', 'link', 'notion', 'renvoi', 'mention', '@']
        },
        {
            id: 'diagram',
            label: 'Diagramme',
            description: 'Flowchart, séquence, Gantt… (Mermaid)',
            icon: <GitFork size={18} />,
            action: () => { },
            category: 'Pédagogie',
            aliases: ['diagram', 'mermaid', 'flow', 'graph', 'chart', 'diagramme', 'sequence', 'gantt']
        },
    ];

    const filteredCommands = commands.filter(cmd =>
        cmd.label.toLowerCase().includes(filter.toLowerCase()) ||
        cmd.category.toLowerCase().includes(filter.toLowerCase()) ||
        cmd.aliases?.some(alias => alias.toLowerCase().includes(filter.toLowerCase()))
    );

    useEffect(() => {
        setSelectedIndex(0);
    }, [filter]);

    // Le filtre peut réduire la liste : garder un index valide.
    useEffect(() => {
        setSelectedIndex((prev) =>
            filteredCommands.length === 0 ? 0 : Math.min(prev, filteredCommands.length - 1)
        );
    }, [filteredCommands.length]);

    // Garder l'élément actif visible dans la liste (et non déplacer le curseur
    // dans l'éditeur, qui se trouve derrière le menu).
    useEffect(() => {
        const item = itemRefs.current[selectedIndex];
        if (item && typeof item.scrollIntoView === 'function') {
            item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
    }, [selectedIndex, filteredCommands.length]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;

            const handledKeys = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', 'Escape'];
            if (!handledKeys.includes(e.key)) return;

            // Capture : ProseMirror ne doit pas recevoir les flèches/Entrée et
            // déplacer la sélection derrière le menu.
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            if (e.key === 'ArrowDown') {
                setSelectedIndex(prev => (prev + 1) % Math.max(1, filteredCommands.length));
            } else if (e.key === 'ArrowUp') {
                setSelectedIndex(prev => (prev - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length));
            } else if (e.key === 'Home') {
                setSelectedIndex(0);
            } else if (e.key === 'End') {
                setSelectedIndex(Math.max(0, filteredCommands.length - 1));
            } else if (e.key === 'Enter') {
                if (filteredCommands[selectedIndex]) {
                    onSelect(filteredCommands[selectedIndex]);
                }
            } else if (e.key === 'Escape') {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [filteredCommands, selectedIndex, onSelect, onClose]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                onClose();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [onClose]);

    return (
        <AnimatePresence>
            {filteredCommands.length > 0 && (
                <GlassPanel
                    ref={menuRef}
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="fixed z-[999] rounded-xl overflow-hidden w-72 max-h-[384px] flex flex-col"
                    style={{
                        top: position.top + 400 > (typeof window !== 'undefined' ? window.innerHeight : 1000)
                            ? Math.max(10, position.top - 400)
                            : position.top + 25,
                        left: Math.min(position.left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 300),
                    }}
                    intensity="high"
                    blur="lg"
                >
                    <div className="p-2 bg-gray-50/50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-700/50">
                        <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest px-2">Actions Rapides</span>
                    </div>

                    <div
                        ref={listRef}
                        className="overflow-y-auto py-1 custom-scrollbar"
                        role="listbox"
                        aria-label="Blocs à insérer"
                        aria-activedescendant={filteredCommands[selectedIndex] ? `slash-option-${filteredCommands[selectedIndex].id}` : undefined}
                    >
                        {filteredCommands.map((cmd, index) => (
                            <button
                                key={cmd.id}
                                id={`slash-option-${cmd.id}`}
                                ref={(element) => { itemRefs.current[index] = element; }}
                                type="button"
                                role="option"
                                aria-selected={index === selectedIndex}
                                className={`w-full px-3 py-2.5 flex items-start gap-3 transition-colors text-left ${index === selectedIndex ? 'bg-[#99334C15] dark:bg-[#99334C20] border-l-2 border-[#99334C]' : 'border-l-2 border-transparent hover:bg-gray-50 dark:hover:bg-gray-800/50'
                                    }`}
                                onClick={() => onSelect(cmd)}
                                onMouseEnter={() => setSelectedIndex(index)}
                            >
                                <div className={`p-2 rounded-lg ${index === selectedIndex ? 'bg-[#99334C] text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'}`}>
                                    {cmd.icon}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between">
                                        <span className={`text-sm font-semibold ${index === selectedIndex ? 'text-[#99334C] dark:text-[#ff4d7d]' : 'text-gray-700 dark:text-gray-200'}`}>
                                            {cmd.label}
                                        </span>
                                        <span className="text-[10px] text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded uppercase font-medium">
                                            {cmd.category}
                                        </span>
                                    </div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                        {cmd.description}
                                    </p>
                                </div>
                            </button>
                        ))}
                    </div>

                    <div className="p-2 border-t border-gray-100 dark:border-gray-700/50 bg-gray-50/50 dark:bg-gray-800/50 flex justify-between items-center">
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-1">
                            <kbd className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-1 rounded shadow-sm">↑↓</kbd> Naviguer
                            <kbd className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-1 rounded shadow-sm">⏎</kbd> Choisir
                        </span>
                    </div>
                </GlassPanel>
            )}
        </AnimatePresence>
    );
};
