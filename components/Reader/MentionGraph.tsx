"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Lock, Network, RotateCcw, Unlink, X, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Dialog from '@/components/UI/Dialog';
import { MentionEdges } from '@/components/MentionEdges';
import type { Part } from '@/services/documentService';
import { buildMentionGraph, NODE_W, type MentionGraphData, type MentionNode } from '@/lib/mentionGraph';

const MIN_SCALE = 0.3;
const MAX_SCALE = 2.5;
/** En dessous, les noms ne sont plus lisibles : on montre alors les alentours de la notion lue. */
const MIN_READABLE_SCALE = 0.7;
const MARGIN = 40;

interface Props {
    structure: Part[];
    /** Notion en cours de lecture. */
    notionId: string;
    lockedIds: ReadonlySet<string>;
    /** Ouvre une notion ; renvoie faux si elle n'est pas accessible. */
    onOpen: (notionId: string) => boolean;
}

/**
 * Graphe des notions, côté étudiant : bouton, puis fenêtre en lecture seule où un clic ouvre
 * la notion. Rien ne s'affiche si aucune notion du cours n'en mentionne une autre.
 */
export default function MentionGraph({ structure, notionId, lockedIds, onOpen }: Props) {
    const t = useTranslations('reader.mentions');
    const [isOpen, setIsOpen] = useState(false);
    const missingLabel = t('deletedNotion');
    const graph = useMemo(
        () => buildMentionGraph(structure, missingLabel, { linkedNotionsOnly: true }),
        [structure, missingLabel],
    );
    const openNotion = useCallback((id: string) => { if (onOpen(id)) setIsOpen(false); }, [onOpen]);
    if (graph.links.length === 0) return null;

    return (
        <div className="mt-6 print:hidden">
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setIsOpen(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#99334C]"
            >
                <Network className="w-4 h-4 text-[#99334C] dark:text-[#f0a3b6]" aria-hidden="true" />
                {t('graph.open')}
            </button>
            {/* Hors du contenu animé du lecteur, qui décalerait une fenêtre en position fixe */}
            {isOpen && createPortal(
                <GraphDialog graph={graph} notionId={notionId} lockedIds={lockedIds} onOpen={openNotion} onClose={() => setIsOpen(false)} />,
                document.body,
            )}
        </div>
    );
}

interface GraphDialogProps {
    graph: MentionGraphData;
    notionId: string;
    lockedIds: ReadonlySet<string>;
    onOpen: (notionId: string) => void;
    onClose: () => void;
}

const centerOf = (node: MentionNode) => ({ x: node.x + node.width / 2, y: node.y + node.height / 2 });

function GraphDialog({ graph, notionId, lockedIds, onOpen, onClose }: GraphDialogProps) {
    const t = useTranslations('reader.mentions');
    const viewportRef = useRef<HTMLDivElement>(null);
    const panRef = useRef<{ x: number; y: number } | null>(null);
    const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });

    const mentionedNames = useMemo(() => {
        const labels = new Map(graph.nodes.map(({ id, label }) => [id, label]));
        const names = new Map<string, string[]>();
        for (const { source, target } of graph.links) names.set(source, [...(names.get(source) ?? []), labels.get(target) ?? '']);
        return names;
    }, [graph]);

    /** Tout le graphe s'il reste lisible, sinon centré sur la notion lue. */
    const resetView = useCallback(() => {
        const el = viewportRef.current;
        if (!el) return;
        const fit = (Math.min(el.clientWidth, el.clientHeight) / 2 - MARGIN) / (graph.radius + NODE_W / 2);
        const scale = Math.max(MIN_READABLE_SCALE, Math.min(1, fit));
        const focused = graph.nodes.find(({ id }) => id === notionId) ?? graph.nodes[0];
        const center = fit >= MIN_READABLE_SCALE ? { x: 0, y: 0 } : centerOf(focused);
        setTransform({ scale, x: el.clientWidth / 2 - center.x * scale, y: el.clientHeight / 2 - center.y * scale });
    }, [graph, notionId]);
    useLayoutEffect(resetView, [resetView]);

    /** Zoome autour du centre de la fenêtre. */
    const zoom = useCallback((factor: number) => {
        const el = viewportRef.current;
        if (!el) return;
        const center = { x: el.clientWidth / 2, y: el.clientHeight / 2 };
        setTransform((prev) => {
            const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale * factor));
            const ratio = scale / prev.scale;
            return { scale, x: center.x - (center.x - prev.x) * ratio, y: center.y - (center.y - prev.y) * ratio };
        });
    }, []);

    // Écouteur natif : celui de React est passif et laisserait la page défiler derrière la fenêtre
    useEffect(() => {
        const el = viewportRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            if (e.deltaY !== 0) zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [zoom]);

    /** Notion atteinte au clavier hors de la zone visible : on déplace le graphe jusqu'à elle. */
    const reveal = useCallback((node: MentionNode) => {
        const el = viewportRef.current;
        if (!el) return;
        el.scrollTo?.(0, 0); // le navigateur a pu faire défiler la zone pour montrer le bouton
        setTransform((prev) => {
            const { scale } = prev;
            const left = node.x * scale + prev.x;
            const top = node.y * scale + prev.y;
            const visible = left >= 0 && top >= 0
                && left + node.width * scale <= el.clientWidth && top + node.height * scale <= el.clientHeight;
            if (visible) return prev;
            const center = centerOf(node);
            return { scale, x: el.clientWidth / 2 - center.x * scale, y: el.clientHeight / 2 - center.y * scale };
        });
    }, []);

    // Le déplacement est porté par le calque, pas par chaque élément : seul le zoom les redessine
    const edgesTransform = useMemo(() => ({ x: 0, y: 0, scale: transform.scale }), [transform.scale]);
    const brokenCount = graph.links.filter(({ broken }) => broken).length;

    return (
        <Dialog
            titleId="reader-graph-title"
            onClose={onClose}
            closeOnBackdropClick
            // Sous l’en-tête du lecteur, que globals.css garde au-dessus de tout (y compris des messages)
            backdropClassName="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm px-2 pb-2 pt-[88px] sm:px-6 sm:pb-6 print:hidden"
            className="flex flex-col w-full h-full max-w-6xl bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 rounded-2xl shadow-2xl overflow-hidden"
        >
            <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-200 dark:border-gray-800">
                <div className="flex-1 min-w-0">
                    <h2 id="reader-graph-title" className="font-bold">{t('graph.title')}</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{t('graph.help')}</p>
                </div>
                <button type="button" onClick={onClose} aria-label={t('graph.close')} className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">
                    <X size={18} />
                </button>
            </div>

            <div
                ref={viewportRef}
                className="relative flex-1 overflow-hidden bg-gray-50 dark:bg-gray-950 cursor-grab active:cursor-grabbing touch-none select-none"
                onPointerDown={(e) => {
                    if ((e.target as Element).closest('button')) return;
                    panRef.current = { x: e.clientX, y: e.clientY };
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                }}
                onPointerMove={(e) => {
                    const last = panRef.current;
                    if (!last) return;
                    const dx = e.clientX - last.x;
                    const dy = e.clientY - last.y;
                    panRef.current = { x: e.clientX, y: e.clientY };
                    setTransform((prev) => ({ ...prev, x: prev.x + dx, y: prev.y + dy }));
                }}
                onPointerUp={() => { panRef.current = null; }}
                onPointerCancel={() => { panRef.current = null; }}
            >
                <div className="absolute inset-0" style={{ transform: `translate(${transform.x}px, ${transform.y}px)` }}>
                    <MentionEdges nodes={graph.nodes} links={graph.links} transform={edgesTransform} />
                    {graph.nodes.map((node) => (
                        <GraphNode
                            key={node.id}
                            node={node}
                            scale={transform.scale}
                            isCurrent={node.id === notionId}
                            isLocked={lockedIds.has(node.id)}
                            mentions={mentionedNames.get(node.id)}
                            onOpen={onOpen}
                            onFocus={reveal}
                        />
                    ))}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 border-t border-gray-200 dark:border-gray-800 text-xs text-gray-600 dark:text-gray-300">
                <Legend color="#99334c">{t('graph.legendMentions')}</Legend>
                {brokenCount > 0 && <Legend color="#ef4444" dashed>{t('graph.legendBroken', { count: brokenCount })}</Legend>}
                <div className="ml-auto flex items-center gap-1">
                    <ControlButton label={t('graph.zoomIn')} icon={ZoomIn} onClick={() => zoom(1.2)} />
                    <ControlButton label={t('graph.zoomOut')} icon={ZoomOut} onClick={() => zoom(1 / 1.2)} />
                    <ControlButton label={t('graph.recenter')} icon={RotateCcw} onClick={resetView} />
                </div>
            </div>
        </Dialog>
    );
}

function ControlButton({ label, icon: Icon, onClick }: { label: string; icon: LucideIcon; onClick: () => void }) {
    return (
        <button type="button" onClick={onClick} aria-label={label} title={label} className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">
            <Icon size={16} aria-hidden="true" />
        </button>
    );
}

function Legend({ color, dashed, children }: { color: string; dashed?: boolean; children: React.ReactNode }) {
    return (
        <span className="flex items-center gap-2">
            <svg width="28" height="8" aria-hidden="true">
                <line x1="0" y1="4" x2="22" y2="4" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '4 3' : undefined} />
                <path d="M 21 0 L 28 4 L 21 8 z" fill={color} />
            </svg>
            {children}
        </span>
    );
}

interface GraphNodeProps {
    node: MentionNode;
    scale: number;
    isCurrent: boolean;
    isLocked: boolean;
    /** Noms des notions mentionnées : les flèches ne sont pas lisibles par un lecteur d'écran. */
    mentions?: string[];
    onOpen: (notionId: string) => void;
    onFocus: (node: MentionNode) => void;
}

/** Mémoïsé : déplacer le graphe ne redessine aucune notion. */
const GraphNode = React.memo(function GraphNode({ node, scale, isCurrent, isLocked, mentions, onOpen, onFocus }: GraphNodeProps) {
    const t = useTranslations('reader.mentions');
    const box = {
        className: `absolute z-10 flex items-center rounded-lg border shadow-sm font-semibold bg-white dark:bg-gray-800 ${
            isCurrent ? 'border-[#99334C] ring-2 ring-[#99334C] dark:ring-[#f0a3b6]' : 'border-gray-300 dark:border-gray-600'}`,
        style: {
            left: node.x * scale, top: node.y * scale,
            width: node.width * scale, height: node.height * scale,
            padding: `0 ${10 * scale}px`, gap: 6 * scale, fontSize: Math.max(9, 12 * scale),
        },
        'data-node-id': node.id,
    };

    // Notion supprimée : rien à ouvrir
    if (node.type === 'missing') {
        return (
            <div {...box} className={`${box.className} border-dashed text-red-700 dark:text-red-300 cursor-not-allowed`}>
                <Unlink size={14 * scale} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{node.label}</span>
            </div>
        );
    }

    const Icon = isLocked ? Lock : FileText;
    return (
        <button
            {...box}
            type="button"
            onClick={() => onOpen(node.id)}
            // Au clavier seulement : à la souris, déplacer le graphe ferait manquer le clic
            onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onFocus(node); }}
            aria-current={isCurrent || undefined}
            aria-disabled={isLocked || undefined}
            title={t(isLocked ? 'locked' : 'goTo', { name: node.label })}
            className={`${box.className} text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#99334C] ${
                isLocked ? 'text-gray-500 dark:text-gray-400 cursor-not-allowed' : 'hover:shadow-md hover:border-[#99334C]'}`}
        >
            <Icon size={14 * scale} className="shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
            <span className="truncate">{node.label}</span>
            {mentions && <span className="sr-only">{t('graph.srMentions', { names: mentions.join(', ') })}</span>}
        </button>
    );
});
