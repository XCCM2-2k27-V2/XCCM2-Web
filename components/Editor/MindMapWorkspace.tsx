/**
 * MindMapWorkspace - Refactored for Drag & Drop + Context Menu + Theme
 * Deux vues : la hiérarchie du cours, et le graphe des mentions entre notions
 * (graphe de connaissances, construit à partir du HTML des notions et des introductions).
 */
"use client";

import React, { useRef, useState, useEffect, useCallback, useMemo, forwardRef, useImperativeHandle } from 'react';
import {
    X, FileText, BookOpen, Layout, AlignLeft,
    HelpCircle, GitFork, Minimize2, ZoomIn, ZoomOut, RotateCcw,
    Plus, Edit2, Trash2, Network, ListTree, Unlink
} from 'lucide-react';
import TiptapEditor from './TiptapEditor';
import EditorToolBar from './EditorToolBar';
import { exerciseService, Exercise } from '@/services/exerciseService';
import { NotionMentionPicker } from './NotionMentionPicker';
import { useNotionMentions } from '@/hooks/useNotionMentions';
import { extractMentionedNotionIds, type GranuleType } from '@/lib/notionMentions';

// ─── Types ──────────────────────────────────────────────────────────────────

interface Notion { notion_id: string; notion_name: string; notion_content: string; notion_number: number; }
interface Para { para_id: string; para_name: string; para_intro?: string | null; para_number: number; notions: Notion[]; }
interface Chapter { chapter_id: string; chapter_title: string; chapter_intro?: string | null; chapter_number: number; paragraphs: Para[]; }
interface Part { part_id: string; part_title: string; part_intro?: string | null; part_number: number; chapters: Chapter[]; }

interface NodeDef {
    id: string;
    label: string;
    type: 'project' | 'part' | 'chapter' | 'paragraph' | 'notion' | 'exercise' | 'missing';
    x: number;
    y: number;
    width: number;
    height: number;
    editContent: string | null;
    editLevel: 'intro' | 'notion' | null;
    granuleId: string;
    hasChildren: boolean;
    isCollapsed: boolean;
    direction: 1 | -1;
    // Context paths
    partTitle?: string;
    chapterTitle?: string;
    paraName?: string;
}

interface EdgeDef { id: string; source: string; target: string; }

// ─── Constants ───────────────────────────────────────────────────────────────

type NodeType = NodeDef['type'];

// We will use classes for theming instead of hardcoded hex, but colors need to be dynamic for borders/text.
// Let's use CSS variables or tailwind class names mapped to a style object.
const NODE_THEME: Record<NodeType, { borderLight: string, borderDark: string, textLight: string, textDark: string, icon: React.ReactNode }> = {
    project:   { borderLight: '#ff8aac', borderDark: '#ff8aac', textLight: '#e11d48', textDark: '#ffb3c6', icon: <GitFork size={14} /> },
    part:      { borderLight: '#93c5fd', borderDark: '#60a5fa', textLight: '#2563eb', textDark: '#93c5fd', icon: <Layout size={14} /> },
    chapter:   { borderLight: '#6ee7b7', borderDark: '#34d399', textLight: '#059669', textDark: '#6ee7b7', icon: <BookOpen size={14} /> },
    paragraph: { borderLight: '#fcd34d', borderDark: '#fbbf24', textLight: '#d97706', textDark: '#fcd34d', icon: <AlignLeft size={14} /> },
    notion:    { borderLight: '#d1d5db', borderDark: '#9ca3af', textLight: '#4b5563', textDark: '#d1d5db', icon: <FileText size={14} /> },
    exercise:  { borderLight: '#c4b5fd', borderDark: '#a78bfa', textLight: '#7c3aed', textDark: '#c4b5fd', icon: <HelpCircle size={14} /> },
    // Cible d'une mention rompue (notion supprimée), vue graphe uniquement
    missing:   { borderLight: '#fca5a5', borderDark: '#f87171', textLight: '#b91c1c', textDark: '#fca5a5', icon: <Unlink size={14} /> },
};

const NODE_W = 160;
const NODE_H = 50;
const H_GAP = 90;
const V_GAP = 20;

// ─── Engine ──────────────────────────────────────────────────────────────────

function buildTreeRadial(
    projectName: string,
    projectId: string,
    parts: Part[],
    exercises: Exercise[],
    collapsedNodes: Set<string>
): { nodes: NodeDef[]; edges: EdgeDef[] } {
    const nodes: NodeDef[] = [];
    const edges: EdgeDef[] = [];

    const getEx = (id: string, type: 'part'|'chapter'|'paragraph'|'notion') => exercises.filter(e => {
        if (type === 'part') return e.part_id === id && !e.chapter_id && !e.para_id && !e.notion_id;
        if (type === 'chapter') return e.chapter_id === id && !e.para_id && !e.notion_id;
        if (type === 'paragraph') return e.para_id === id && !e.notion_id;
        if (type === 'notion') return e.notion_id === id;
        return false;
    });

    const rightParts = parts.filter((_, i) => i % 2 === 0);
    const leftParts = parts.filter((_, i) => i % 2 !== 0);

    const projectNodeId = `project-${projectId}`;

    function traverse(
        item: any,
        type: NodeType,
        id: string,
        label: string,
        content: string | null,
        editLevel: 'intro' | 'notion' | null,
        level: number,
        parentId: string | null,
        direction: 1 | -1,
        yCounterRef: { y: number },
        ctx: { partTitle?: string, chapterTitle?: string, paraName?: string } = {}
    ): number {
        let children: Array<{ item: any; type: NodeType; id: string; label: string; content: string | null; editLevel: 'intro' | 'notion' | null }> = [];
        
        let exs: any[] = [];
        if (type !== 'project' && type !== 'exercise') {
             exs = getEx(id, type as any).map(ex => ({
                item: ex, type: 'exercise', id: `ex-${ex.id}`, label: ex.title, content: null, editLevel: null
            }));
        }

        const nextCtx = { ...ctx };
        if (type === 'part') nextCtx.partTitle = label;
        if (type === 'chapter') nextCtx.chapterTitle = label;
        if (type === 'paragraph') nextCtx.paraName = label;

        if (type === 'part') {
            children = (item.chapters || []).map((c: any) => ({
                item: c, type: 'chapter', id: c.chapter_id, label: c.chapter_title, content: c.chapter_intro || '', editLevel: 'intro'
            })).concat(exs);
        } else if (type === 'chapter') {
            children = (item.paragraphs || []).map((p: any) => ({
                item: p, type: 'paragraph', id: p.para_id, label: p.para_name, content: p.para_intro || '', editLevel: 'intro'
            })).concat(exs);
        } else if (type === 'paragraph') {
            children = (item.notions || []).map((n: any) => ({
                item: n, type: 'notion', id: n.notion_id, label: n.notion_name, content: n.notion_content, editLevel: 'notion'
            })).concat(exs);
        } else if (type === 'notion') {
            children = exs;
        }

        const isCollapsed = collapsedNodes.has(id);
        const hasChildren = children.length > 0;
        const myY = yCounterRef.y;
        let centeredY = myY;

        if (hasChildren && !isCollapsed) {
            const childStartY = yCounterRef.y;
            children.forEach(child => traverse(child.item, child.type, child.id, child.label, child.content, child.editLevel, level + 1, id, direction, yCounterRef, nextCtx));
            const childEndY = yCounterRef.y;
            centeredY = childStartY + (childEndY - childStartY - NODE_H) / 2;
        } else {
            yCounterRef.y += NODE_H + V_GAP;
        }

        nodes.push({
            id, label, type,
            ...nextCtx,
            x: direction * level * (NODE_W + H_GAP),
            y: centeredY,
            width: NODE_W, height: NODE_H,
            editContent: content, editLevel,
            granuleId: type === 'exercise' ? item.id : id,
            hasChildren, isCollapsed, direction
        });

        if (parentId) edges.push({ id: `${parentId}->${id}`, source: parentId, target: id });
        return centeredY;
    }

    let rightY = { y: 0 };
    let leftY = { y: 0 };

    rightParts.forEach(part => traverse(part, 'part', part.part_id, part.part_title, part.part_intro || '', 'intro', 1, projectNodeId, 1, rightY));
    leftParts.forEach(part => traverse(part, 'part', part.part_id, part.part_title, part.part_intro || '', 'intro', 1, projectNodeId, -1, leftY));

    const maxTotalY = Math.max(rightY.y, leftY.y);
    const rightOffset = maxTotalY > 0 ? (maxTotalY - rightY.y) / 2 : 0;
    const leftOffset = maxTotalY > 0 ? (maxTotalY - leftY.y) / 2 : 0;

    nodes.forEach(n => {
        if (n.x > 0) n.y += rightOffset;
        if (n.x < 0) n.y += leftOffset;
    });

    nodes.push({
        id: projectNodeId, label: projectName, type: 'project',
        x: 0, y: maxTotalY > 0 ? (maxTotalY - NODE_H) / 2 : 0,
        width: NODE_W, height: NODE_H,
        editContent: null, editLevel: null,
        granuleId: projectId, hasChildren: parts.length > 0,
        isCollapsed: false, direction: 1
    });

    return { nodes, edges };
}

/** Identifiants des ancêtres d'un granule (partie, chapitre, paragraphe), du haut vers le bas. */
export function granuleAncestorIds(parts: Part[], granuleId: string | null | undefined): string[] {
    if (!granuleId) return [];
    for (const part of parts || []) {
        if (part.part_id === granuleId) return [];
        for (const chap of part.chapters || []) {
            if (chap.chapter_id === granuleId) return [part.part_id];
            for (const para of chap.paragraphs || []) {
                if (para.para_id === granuleId) return [part.part_id, chap.chapter_id];
                if (para.notions?.some(n => n.notion_id === granuleId)) return [part.part_id, chap.chapter_id, para.para_id];
            }
        }
    }
    return [];
}

/** Déplacement qui place le centre d'un nœud au centre de la zone visible. */
export function centerOnNode(
    node: { x: number; y: number; width: number; height: number },
    viewport: { width: number; height: number },
    scale: number
) {
    return {
        scale,
        x: viewport.width / 2 - (node.x + node.width / 2) * scale,
        y: viewport.height / 2 - (node.y + node.height / 2) * scale,
    };
}

type ViewMode = 'tree' | 'graph';

export interface MindMapViewState {
    transform: { x: number; y: number; scale: number };
    collapsed: string[];
    selectedId: string | null;
    /** Vue affichée : hiérarchie (par défaut) ou graphe des mentions. */
    mode?: ViewMode;
}

const DEFAULT_SCALE = 0.9;

// ─── Graphe des mentions ─────────────────────────────────────────────────────

/** Mention d'une notion par une notion ou une introduction ; `broken` : la cible a été supprimée. */
export interface MentionLink { id: string; source: string; target: string; broken: boolean; }

const GRAPH_NODE_GAP = 40;
const GRAPH_MIN_RADIUS = 220;
const MISSING_NODE_PREFIX = 'missing-';

/**
 * Graphe des mentions : chaque notion est un nœud, placé sur un cercle dans l'ordre
 * du cours ; chaque mention est une arête orientée. Une partie, un chapitre ou un
 * paragraphe n'y figure que si son introduction mentionne une notion. Une mention vers
 * une notion supprimée pointe vers un nœud « Notion supprimée ».
 * Coordonnées centrées sur (0, 0) ; `radius` sert à cadrer la vue.
 */
export function buildMentionGraph(parts: Part[]): { nodes: NodeDef[]; links: MentionLink[]; radius: number } {
    const texts: { type: GranuleType; id: string; label: string; html: string; mentioned: string[]; ctx: Pick<NodeDef, 'partTitle' | 'chapterTitle' | 'paraName'> }[] = [];
    const addText = (type: GranuleType, id: string, label: string, html: string | null | undefined, ctx: typeof texts[number]['ctx']) => {
        const mentioned = extractMentionedNotionIds(html).filter(targetId => targetId !== id);
        if (type === 'notion' || mentioned.length > 0) texts.push({ type, id, label, html: html ?? '', mentioned, ctx });
    };
    for (const part of parts ?? []) {
        const partCtx = { partTitle: part.part_title };
        addText('part', part.part_id, part.part_title, part.part_intro, partCtx);
        for (const chapter of part.chapters ?? []) {
            const chapterCtx = { ...partCtx, chapterTitle: chapter.chapter_title };
            addText('chapter', chapter.chapter_id, chapter.chapter_title, chapter.chapter_intro, chapterCtx);
            for (const para of chapter.paragraphs ?? []) {
                const paraCtx = { ...chapterCtx, paraName: para.para_name };
                addText('paragraph', para.para_id, para.para_name, para.para_intro, paraCtx);
                for (const notion of para.notions ?? []) {
                    addText('notion', notion.notion_id, notion.notion_name, notion.notion_content, paraCtx);
                }
            }
        }
    }

    const existing = new Set(texts.filter(({ type }) => type === 'notion').map(({ id }) => id));
    const missingTargets: string[] = [];
    const links: MentionLink[] = [];
    for (const { id: source, mentioned } of texts) {
        for (const targetId of mentioned) {
            const broken = !existing.has(targetId);
            const target = broken ? `${MISSING_NODE_PREFIX}${targetId}` : targetId;
            if (broken && !missingTargets.includes(target)) missingTargets.push(target);
            links.push({ id: `${source}->${target}`, source, target, broken });
        }
    }

    const count = texts.length + missingTargets.length;
    const radius = Math.max(GRAPH_MIN_RADIUS, (count * (NODE_W + GRAPH_NODE_GAP)) / (2 * Math.PI));
    const position = (index: number) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(count, 1);
        return { x: radius * Math.cos(angle) - NODE_W / 2, y: radius * Math.sin(angle) - NODE_H / 2 };
    };
    const baseNode = { width: NODE_W, height: NODE_H, hasChildren: false, isCollapsed: false, direction: 1 as const };

    const nodes: NodeDef[] = [
        ...texts.map(({ type, id, label, html, ctx }, i) => ({
            ...baseNode, ...ctx, ...position(i),
            id, label, type, editContent: html, granuleId: id,
            editLevel: type === 'notion' ? 'notion' as const : 'intro' as const,
        })),
        ...missingTargets.map((id, i) => ({
            ...baseNode, ...position(texts.length + i),
            id, label: 'Notion supprimée', type: 'missing' as const,
            editContent: null, editLevel: null, granuleId: id,
        })),
    ];
    return { nodes, links, radius };
}

/** Point du bord d'un rectangle (centre, taille) sur la droite qui va vers `toward`. */
function rectBorderPoint(cx: number, cy: number, w: number, h: number, toward: { x: number; y: number }) {
    const dx = toward.x - cx;
    const dy = toward.y - cy;
    if (dx === 0 && dy === 0) return { x: cx, y: cy };
    const t = Math.min(dx !== 0 ? (w / 2) / Math.abs(dx) : Infinity, dy !== 0 ? (h / 2) / Math.abs(dy) : Infinity);
    return { x: cx + dx * t, y: cy + dy * t };
}

const MentionEdges: React.FC<{
    nodes: NodeDef[];
    links: MentionLink[];
    transform: { x: number; y: number; scale: number };
}> = React.memo(({ nodes, links, transform }) => {
    const nodeMap = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
    const linkIds = useMemo(() => new Set(links.map(l => l.id)), [links]);
    const toScreen = (p: { x: number; y: number }) => ({ x: p.x * transform.scale + transform.x, y: p.y * transform.scale + transform.y });
    const strokeWidth = Math.max(1, 1.5 * transform.scale);

    return (
        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-0" aria-hidden="true">
            <defs>
                {[['mention-arrow', '#99334c'], ['mention-arrow-broken', '#ef4444']].map(([id, color]) => (
                    <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                        <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
                    </marker>
                ))}
            </defs>
            {links.map(link => {
                const src = nodeMap.get(link.source);
                const tgt = nodeMap.get(link.target);
                if (!src || !tgt) return null;

                const sc = { x: src.x + src.width / 2, y: src.y + src.height / 2 };
                const tc = { x: tgt.x + tgt.width / 2, y: tgt.y + tgt.height / 2 };
                // Mention réciproque : on courbe les deux arêtes de part et d'autre pour qu'elles ne se superposent pas
                const bend = linkIds.has(`${link.target}->${link.source}`) ? 40 : 0;
                const length = Math.hypot(tc.x - sc.x, tc.y - sc.y) || 1;
                const control = {
                    x: (sc.x + tc.x) / 2 + (-(tc.y - sc.y) / length) * bend,
                    y: (sc.y + tc.y) / 2 + ((tc.x - sc.x) / length) * bend,
                };
                const start = toScreen(rectBorderPoint(sc.x, sc.y, src.width, src.height, control));
                const end = toScreen(rectBorderPoint(tc.x, tc.y, tgt.width, tgt.height, control));
                const c = toScreen(control);

                return (
                    <path
                        key={link.id}
                        d={`M ${start.x} ${start.y} Q ${c.x} ${c.y} ${end.x} ${end.y}`}
                        fill="none"
                        stroke={link.broken ? '#ef4444' : '#99334c'}
                        strokeOpacity={0.75}
                        strokeWidth={strokeWidth}
                        strokeDasharray={link.broken ? `${6 * transform.scale} ${4 * transform.scale}` : undefined}
                        markerEnd={`url(#${link.broken ? 'mention-arrow-broken' : 'mention-arrow'})`}
                    />
                );
            })}
        </svg>
    );
});
MentionEdges.displayName = 'MentionEdges';

// ─── Components ──────────────────────────────────────────────────────────────

const MapNode: React.FC<{
    node: NodeDef;
    transform: { x: number; y: number; scale: number };
    onDoubleClick: (node: NodeDef) => void;
    onToggleCollapse: (id: string, e: React.MouseEvent) => void;
    onContextMenu: (e: React.MouseEvent, node: NodeDef) => void;
    onDragStart: (e: React.DragEvent, node: NodeDef) => void;
    onDrop: (e: React.DragEvent, node: NodeDef) => void;
    isDropTarget: boolean;
    isSelected: boolean;
    onSelect: (node: NodeDef) => void;
}> = React.memo(({ node, transform, onDoubleClick, onToggleCollapse, onContextMenu, onDragStart, onDrop, isDropTarget, isSelected, onSelect }) => {
    const theme = NODE_THEME[node.type];
    const screenX = node.x * transform.scale + transform.x;
    const screenY = node.y * transform.scale + transform.y;
    const sw = node.width * transform.scale;
    const sh = node.height * transform.scale;
    
    return (
        <div
            draggable={node.type !== 'project'}
            onDragStart={(e) => onDragStart(e, node)}
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onDrop={(e) => { e.preventDefault(); e.stopPropagation(); onDrop(e, node); }}
            data-node-id={node.id}
            data-selected={isSelected || undefined}
            aria-selected={isSelected}
            className={`absolute flex items-center shadow-sm hover:shadow-md transition-shadow overflow-visible rounded-lg
                bg-white dark:bg-gray-800 ${isDropTarget ? 'ring-4 ring-blue-400 dark:ring-blue-500 scale-105 z-50' : isSelected ? 'ring-2 ring-[#99334C] ring-offset-2 dark:ring-offset-gray-900 shadow-md z-20' : 'z-10'}`}
            onClick={(e) => { e.stopPropagation(); onSelect(node); }}
            onDoubleClick={(e) => { e.stopPropagation(); node.editContent !== null && onDoubleClick(node); }}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, node); }}
            style={{
                left: screenX, top: screenY, width: sw, height: sh,
                borderTop: `1px solid ${isDropTarget ? '#60a5fa' : 'currentColor'}`,
                borderRight: `1px solid ${isDropTarget ? '#60a5fa' : 'currentColor'}`,
                borderBottom: `1px solid ${isDropTarget ? '#60a5fa' : 'currentColor'}`,
                borderLeft: `1px solid ${isDropTarget ? '#60a5fa' : 'currentColor'}`, // Minimal solid border, actual thickness comes from strip
                padding: `0 ${10 * transform.scale}px`, gap: 6 * transform.scale,
                cursor: 'grab', userSelect: 'none',
                color: 'currentColor', // Relies on dark/light flow class
                borderColor: 'transparent' // Fallback handled by classes
            }}
            title={node.label}
        >
            {/* Color Strip (Light Mode) */}
            <div className="absolute inset-y-[-1px] left-[-1px] rounded-l-lg dark:hidden" style={{ width: 6, backgroundColor: theme.borderLight }} />
            {/* Color Strip (Dark Mode) */}
            <div className="hidden dark:block absolute inset-y-[-1px] left-[-1px] rounded-l-lg" style={{ width: 6, backgroundColor: theme.borderDark }} />

            <div className="dark:hidden opacity-20 absolute inset-0 pointer-events-none rounded-lg border border-gray-200" />
            <div className="hidden dark:block opacity-20 absolute inset-0 pointer-events-none rounded-lg border border-gray-700" />

            <span className="flex-shrink-0 flex dark:hidden" style={{ transform: `scale(${transform.scale})`, color: theme.textLight }}>
                {theme.icon}
            </span>
            <span className="hidden flex-shrink-0 dark:flex" style={{ transform: `scale(${transform.scale})`, color: theme.textDark }}>
                {theme.icon}
            </span>
            <span className="text-gray-800 dark:text-gray-200 font-semibold truncate flex-1" style={{ fontSize: Math.max(9, 12 * transform.scale) }}>
                {node.label}
            </span>

            {node.hasChildren && node.type !== 'project' && (
                <button
                    onClick={(e) => onToggleCollapse(node.id, e)}
                    className="absolute bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-full flex items-center justify-center hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 shadow-sm"
                    style={{
                        [node.direction === -1 ? 'left' : 'right']: -8 * transform.scale,
                        top: '50%', transform: 'translateY(-50%)',
                        width: 16 * transform.scale, height: 16 * transform.scale,
                        fontSize: 12 * transform.scale, lineHeight: 1
                    }}
                >
                    {node.isCollapsed ? '+' : '-'}
                </button>
            )}
        </div>
    );
});
MapNode.displayName = 'MapNode';

// ─── SVG Edges ───────────────────────────────────────────────────────────────

const Edges: React.FC<{
    nodes: NodeDef[];
    edges: EdgeDef[];
    transform: { x: number; y: number; scale: number };
}> = React.memo(({ nodes, edges, transform }) => {
    const nodeMap = useMemo(() => {
        const m: Record<string, NodeDef> = {};
        nodes.forEach(n => (m[n.id] = n));
        return m;
    }, [nodes]);

    const toScreen = (x: number, y: number) => ({
        x: x * transform.scale + transform.x,
        y: y * transform.scale + transform.y,
    });

    return (
        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-0">
            {edges.map(edge => {
                const src = nodeMap[edge.source];
                const tgt = nodeMap[edge.target];
                if (!src || !tgt) return null;

                const sx = src.type === 'project' ? (tgt.direction === -1 ? src.x : src.x + src.width) : (src.direction === -1 ? src.x : src.x + src.width);
                const tx = tgt.direction === -1 ? tgt.x + tgt.width : tgt.x;
                const s = toScreen(sx, src.y + src.height / 2);
                const t = toScreen(tx, tgt.y + tgt.height / 2);
                const cx = (s.x + t.x) / 2;

                return (
                    <path
                        key={edge.id}
                        d={`M ${s.x} ${s.y} C ${cx} ${s.y}, ${cx} ${t.y}, ${t.x} ${t.y}`}
                        fill="none"
                        className="stroke-gray-300 dark:stroke-gray-700"
                        strokeWidth={Math.max(1, 1.5 * transform.scale)}
                    />
                );
            })}
        </svg>
    );
});
Edges.displayName = 'Edges';

// ─── Context Menu ────────────────────────────────────────────────────────────

const ContextMenu: React.FC<{
    x: number; y: number;
    node: NodeDef;
    onClose: () => void;
    onAction: (action: string, type: string, id: string, label: string) => void;
}> = ({ x, y, node, onClose, onAction }) => {
    useEffect(() => {
        const h = () => onClose();
        window.addEventListener('click', h);
        return () => window.removeEventListener('click', h);
    }, [onClose]);

    const actions = [];
    if (node.type !== 'project' && node.type !== 'exercise') {
        actions.push({ label: "Ouvrir dans l'éditeur", icon: <FileText size={14}/>, id: 'open' });
    }
    if (node.type === 'project') actions.push({ label: 'Ajouter une Partie', icon: <Plus size={14}/>, id: 'addPart' });
    if (node.type === 'part') actions.push({ label: 'Ajouter un Chapitre', icon: <Plus size={14}/>, id: 'addChapter' });
    if (node.type === 'chapter') actions.push({ label: 'Ajouter un Paragraphe', icon: <Plus size={14}/>, id: 'addParagraph' });
    if (node.type === 'paragraph') actions.push({ label: 'Ajouter une Notion', icon: <Plus size={14}/>, id: 'addNotion' });
    
    if (node.type !== 'project' && node.type !== 'exercise') {
        actions.push({ label: 'Renommer', icon: <Edit2 size={14}/>, id: 'rename' });
        actions.push({ label: 'Supprimer', icon: <Trash2 size={14} color="#ef4444"/>, id: 'delete', danger: true });
    }

    if (actions.length === 0) return null;

    return (
        <div style={{ left: x, top: y }} className="fixed z-[9999] w-48 bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 py-1 overflow-hidden" onClick={e => e.stopPropagation()}>
            {actions.map(a => (
                <button key={a.id} onClick={() => { onAction(a.id, node.type, node.granuleId, node.label); onClose(); }}
                    className={`w-full flex items-center gap-2 px-4 py-2 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 ${a.danger ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-200'}`}>
                    {a.icon} {a.label}
                </button>
            ))}
        </div>
    );
};


// ─── Main Component ──────────────────────────────────────────────────────────

// Vue graphe : ni glisser-déposer ni menu contextuel (ils réorganisent la hiérarchie)
const noop = () => {};

export interface MindMapWorkspaceProps {
    projectName: string;
    projectId: string;
    parts: any[];
    onClose: () => void;
    /** Enregistre le texte du panneau d'édition. false = échec (le texte reste dans le panneau). */
    onSaveContent: (granuleId: string, html: string) => Promise<boolean | void> | boolean | void;
    /** Lecteur seul : pas de panneau d'édition. */
    readOnly?: boolean;

    // CRUD propagation
    onUpdateContext: (type: string, id: string) => void;
    onCreatePart: (partTitle?: string) => void;
    onCreateChapter: (partTitle: string) => void;
    onCreateParagraph: (partTitle: string, chapterTitle: string) => void;
    onCreateNotion: (partTitle: string, chapterTitle: string, paraName: string) => void;
    onRename: (type: string, id: string, name: string) => void;
    onDelete: (type: string, id: string, title: string) => void;
    onMove: (type: string, sourceId: string, targetId: string) => void;

    // Conservation entre les modes éditeur / carte
    /** Granule ouvert dans l'éditeur : mis en évidence, et la carte se centre dessus. */
    selectedGranuleId?: string | null;
    /** Vue retrouvée à l'ouverture (zoom, déplacement, nœuds repliés). */
    initialView?: MindMapViewState | null;
    /** Appelé à la fermeture avec la vue courante. */
    onViewChange?: (view: MindMapViewState) => void;
}

/** Actions de la carte appelées par l'éditeur (Ctrl+S, fermeture, Alt+M). */
export interface MindMapWorkspaceHandle {
    /**
     * Enregistre le texte du panneau d'édition s'il a été modifié.
     * Renvoie false si l'enregistrement a échoué : ne pas fermer la carte.
     */
    flushDraft: () => Promise<boolean>;
}

/** Texte du panneau d'édition en cours de saisie. */
interface DrawerDraft { granuleId: string; html: string; dirty: boolean; }

export const MindMapWorkspace = forwardRef<MindMapWorkspaceHandle, MindMapWorkspaceProps>(function MindMapWorkspace({
    projectName, projectId, parts, onClose, onSaveContent, readOnly = false,
    onUpdateContext, onCreatePart, onCreateChapter, onCreateParagraph, onCreateNotion, onRename, onDelete, onMove,
    selectedGranuleId = null, initialView = null, onViewChange
}, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [transform, setTransformState] = useState(initialView?.transform ?? { x: 0, y: 100, scale: DEFAULT_SCALE });
    const [isPanning, setIsPanning] = useState(false);
    const [panStart, setPanStart] = useState({ x: 0, y: 0, tx: 0, ty: 0 });
    const [editingNode, setEditingNode] = useState<NodeDef | null>(null);

    // Brouillon du panneau d'édition : jamais perdu par Ctrl+S, Alt+M, Échap ou « Fermer Vue »
    const draftRef = useRef<DrawerDraft | null>(null);
    const onSaveContentRef = useRef(onSaveContent);
    onSaveContentRef.current = onSaveContent;
    const flushDraft = useCallback(async () => {
        const draft = draftRef.current;
        if (!draft || !draft.dirty) return true;
        const html = draft.html;
        const ok = (await onSaveContentRef.current(draft.granuleId, html)) !== false;
        // Texte retapé pendant l'envoi : il reste à enregistrer
        if (ok && draftRef.current === draft && draft.html === html) draft.dirty = false;
        return ok;
    }, []);
    useImperativeHandle(ref, () => ({ flushDraft }), [flushDraft]);

    /** Ouvre le panneau d'édition (après avoir enregistré celui en cours). */
    const openDrawer = useCallback(async (node: NodeDef) => {
        if (readOnly) return;
        if (!(await flushDraft())) return;
        draftRef.current = { granuleId: node.granuleId, html: node.editContent || '', dirty: false };
        setEditingNode(node);
    }, [readOnly, flushDraft]);

    /** Ferme le panneau sans enregistrer (confirmation si du texte serait perdu). */
    const discardDrawer = useCallback(() => {
        if (draftRef.current?.dirty && !window.confirm('Abandonner les modifications non enregistrées ?')) return;
        draftRef.current = null;
        setEditingNode(null);
    }, []);

    const saveDrawer = useCallback(async () => {
        if (!(await flushDraft())) return;
        draftRef.current = null;
        setEditingNode(null);
    }, [flushDraft]);
    // Nœuds repliés retrouvés, sauf les ancêtres du granule ouvert (il doit rester visible)
    const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(() => {
        const ancestors = new Set(granuleAncestorIds(parts, selectedGranuleId));
        return new Set((initialView?.collapsed ?? []).filter(id => !ancestors.has(id)));
    });

    /**
     * Tant que l'utilisateur n'a ni déplacé ni zoomé la carte, elle se recentre
     * sur le granule ouvert (les exercices, chargés après, décalent les nœuds).
     * Si la carte est rouverte sur le même granule, on reprend la vue telle quelle.
     */
    const autoCenter = useRef(!(initialView && initialView.selectedId === selectedGranuleId));
    const setTransform: typeof setTransformState = (value) => {
        autoCenter.current = false;
        setTransformState(value);
    };
    
    // Context Menu
    const [contextMenu, setContextMenu] = useState<{ x: number, y: number, node: NodeDef } | null>(null);

    // D&D Internal reparenting
    const [draggedNode, setDraggedNode] = useState<NodeDef | null>(null);
    const [dropTargetId, setDropTargetId] = useState<string | null>(null);

    // TipTap Editor Ref for Toolbar
    const [tiptapEditor, setTiptapEditor] = useState<any>(null);
    const [textFormat, setTextFormat] = useState({ font: 'Inter', fontSize: '12', color: '#000000' });
    
    const [exercises, setExercises] = useState<Exercise[]>([]);
    useEffect(() => {
        if (projectId) exerciseService.getExercises({ project_id: projectId }).then(setExercises).catch(console.error);
    }, [projectId, parts]); // re-fetch if structure changes essentially

    const { nodes, edges } = useMemo(() => buildTreeRadial(projectName, projectId, parts, exercises, collapsedNodes), [projectName, projectId, parts, exercises, collapsedNodes]);

    // Vue graphe des mentions (retrouvée à la réouverture, comme le reste de la vue)
    const [viewMode, setViewMode] = useState<ViewMode>(initialView?.mode ?? 'tree');
    const mentionGraph = useMemo(() => buildMentionGraph(parts), [parts]);
    const brokenMentionCount = mentionGraph.links.filter(l => l.broken).length;
    const visibleNodes = viewMode === 'graph' ? mentionGraph.nodes : nodes;

    const resetView = (mode: ViewMode) => {
        const el = containerRef.current;
        if (!el) return;
        if (mode === 'tree') {
            setTransform({ x: el.clientWidth / 2 - NODE_W / 2, y: 100, scale: DEFAULT_SCALE });
        } else {
            // Cadrer le cercle des notions au centre de la vue
            const fit = (Math.min(el.clientWidth, el.clientHeight) / 2 - 40) / (mentionGraph.radius + NODE_W / 2);
            setTransform({ x: el.clientWidth / 2, y: el.clientHeight / 2, scale: Math.max(0.3, Math.min(1, fit)) });
        }
    };

    const switchView = (mode: ViewMode) => {
        setViewMode(mode);
        setContextMenu(null);
        resetView(mode);
    };

    // Cadrage : centré sur le granule ouvert, sinon sur le projet (comportement d'origine)
    useEffect(() => {
        const el = containerRef.current;
        if (!autoCenter.current || !el) return;
        const scale = initialView?.transform.scale ?? DEFAULT_SCALE;
        const selected = selectedGranuleId ? visibleNodes.find(n => n.id === selectedGranuleId) : undefined;
        if (selected) {
            setTransformState(centerOnNode(selected, { width: el.clientWidth, height: el.clientHeight }, scale));
        } else if (!initialView) {
            setTransformState(t => ({ ...t, x: el.clientWidth / 2 - NODE_W / 2 }));
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visibleNodes, selectedGranuleId]);

    // À la fermeture : transmettre la vue pour la retrouver à la prochaine ouverture
    const currentView: MindMapViewState = {
        transform, collapsed: [...collapsedNodes], selectedId: selectedGranuleId,
        ...(viewMode === 'graph' && { mode: viewMode }),
    };
    const viewRef = useRef(currentView);
    viewRef.current = currentView;
    const onViewChangeRef = useRef(onViewChange);
    onViewChangeRef.current = onViewChange;
    useEffect(() => () => onViewChangeRef.current?.(viewRef.current), []);

    /** Clic sur un nœud : il devient le granule ouvert (partagé avec l'éditeur). */
    const handleSelectNode = useCallback((node: NodeDef) => {
        if (node.type === 'project' || node.type === 'exercise' || node.type === 'missing') return;
        autoCenter.current = false; // ne pas faire sauter la carte sous le curseur
        if (node.granuleId !== selectedGranuleId) onUpdateContext(node.type, node.granuleId);
    }, [onUpdateContext, selectedGranuleId]);

    // Mentions dans le panneau d'édition : mêmes gestes que dans l'éditeur principal
    const mentionableNotions = useMemo(() => mentionGraph.nodes.filter(n => n.type === 'notion').map(n => ({
        notion_id: n.id, notion_name: n.label,
        part_title: n.partTitle ?? '', chapter_title: n.chapterTitle ?? '', para_name: n.paraName ?? '',
    })), [mentionGraph]);
    const mentions = useNotionMentions({
        editor: tiptapEditor,
        notions: mentionableNotions,
        currentNotionId: editingNode?.editLevel === 'notion' ? editingNode.granuleId : undefined,
        onOpen: async (notionId) => {
            const node = mentionGraph.nodes.find(n => n.id === notionId);
            // En cas d'échec d'enregistrement, on reste sur le texte en cours
            if (!node || !(await flushDraft())) return;
            handleSelectNode(node);
            openDrawer(node);
        },
    });

    // Events
    const onWheel = useCallback((e: React.WheelEvent) => {
        e.preventDefault();
        setTransform(t => ({ ...t, scale: Math.max(0.3, Math.min(2.5, t.scale - e.deltaY * 0.001)) }));
    }, []);

    const handleAction = useCallback((action: string, type: string, id: string, label: string, nodeCtx?: { partTitle?: string, chapterTitle?: string, paraName?: string }) => {
        if (action === 'open') {
            // Ouvrir le granule dans l'éditeur et quitter la carte mentale
            onUpdateContext(type, id);
            onClose();
            return;
        }
        if (action === 'rename') {
            const newName = window.prompt('Nouveau nom :', label)?.trim();
            if (newName && newName !== label) onRename(type, id, newName);
            return;
        }
        onUpdateContext(type, id);
        setTimeout(() => {
            if (action === 'addPart') onCreatePart();
            if (action === 'addChapter') onCreateChapter(nodeCtx?.partTitle || label);
            if (action === 'addParagraph') onCreateParagraph(nodeCtx?.partTitle || '', nodeCtx?.chapterTitle || label);
            if (action === 'addNotion') onCreateNotion(nodeCtx?.partTitle || '', nodeCtx?.chapterTitle || '', nodeCtx?.paraName || label);
            if (action === 'delete') onDelete(type, id, label);
        }, 50);
    }, [onUpdateContext, onClose, onCreatePart, onCreateChapter, onCreateParagraph, onCreateNotion, onRename, onDelete]);

    return (
        <div className="absolute inset-0 bg-gray-50 dark:bg-gray-900 flex flex-col overflow-hidden text-gray-800 dark:text-gray-100 outline-none" tabIndex={0}>
            
            {/* Viewport */}
            <div ref={containerRef} className={`flex-1 relative cursor-${isPanning ? 'grabbing' : 'grab'}`} 
                onMouseDown={(e) => { if ((e.target as HTMLElement).closest('[draggable]')) return; setIsPanning(true); setPanStart({ x: e.clientX, y: e.clientY, tx: transform.x, ty: transform.y }); }}
                onMouseMove={(e) => { if (!isPanning) return; setTransform(t => ({ ...t, x: panStart.tx + (e.clientX - panStart.x), y: panStart.ty + (e.clientY - panStart.y) })); }}
                onMouseUp={() => setIsPanning(false)} onMouseLeave={() => setIsPanning(false)} onWheel={onWheel}
                onContextMenu={e => e.preventDefault()}>
                
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                    <pattern id="mmgrid" width={40 * transform.scale} height={40 * transform.scale} patternUnits="userSpaceOnUse" patternTransform={`translate(${transform.x % (40 * transform.scale)},${transform.y % (40 * transform.scale)})`}>
                        <circle cx={1} cy={1} r={1} fill="currentColor" className="text-gray-300 dark:text-gray-700" />
                    </pattern>
                    <rect width="100%" height="100%" fill="url(#mmgrid)" />
                </svg>

                {viewMode === 'graph' ? (
                    <>
                        <MentionEdges nodes={mentionGraph.nodes} links={mentionGraph.links} transform={transform} />
                        {mentionGraph.nodes.map(node => (
                            <MapNode key={node.id} node={node} transform={transform}
                                onDoubleClick={openDrawer}
                                onToggleCollapse={noop}
                                onContextMenu={noop}
                                onDragStart={noop}
                                onDrop={noop}
                                isDropTarget={false}
                                isSelected={!!selectedGranuleId && node.id === selectedGranuleId}
                                onSelect={handleSelectNode}
                            />
                        ))}
                    </>
                ) : (
                <>
                <Edges nodes={nodes} edges={edges} transform={transform} />

                {nodes.map(node => (
                    <MapNode key={node.id} node={node} transform={transform} 
                        onDoubleClick={openDrawer}
                        onToggleCollapse={(id, e) => { e.stopPropagation(); setCollapsedNodes(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; }); }}
                        onContextMenu={(e, n) => setContextMenu({ x: e.clientX, y: e.clientY, node: n })}
                        onDragStart={(e, n) => setDraggedNode(n)}
                        onDrop={(e, n) => {
                            if (draggedNode && draggedNode.id !== n.id) {
                                // Reparenting
                                onMove(draggedNode.type, draggedNode.granuleId, n.granuleId);
                            }
                            setDraggedNode(null); setDropTargetId(null);
                        }}
                        isDropTarget={dropTargetId === node.id}
                        isSelected={!!selectedGranuleId && node.id === selectedGranuleId}
                        onSelect={handleSelectNode}
                    />
                ))}
                </>
                )}
            </div>

            {/* Choix de la vue */}
            <div role="group" aria-label="Vue de la carte" className="absolute top-4 left-4 z-20 flex items-center bg-white dark:bg-gray-800 shadow-lg rounded-full border border-gray-200 dark:border-gray-700 p-1">
                {([
                    { mode: 'tree' as const, label: 'Hiérarchie', icon: <ListTree size={14} /> },
                    { mode: 'graph' as const, label: `Mentions (${mentionGraph.links.length})`, icon: <Network size={14} /> },
                ]).map(({ mode, label, icon }) => (
                    <button key={mode} type="button" aria-pressed={viewMode === mode} onClick={() => switchView(mode)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#99334C] ${viewMode === mode ? 'bg-[#99334C] text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
                        {icon}{label}
                    </button>
                ))}
            </div>

            {/* Vue graphe : légende, ou explication quand il n'y a encore aucune mention */}
            {viewMode === 'graph' && (mentionGraph.links.length === 0 ? (
                <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                    <p className="max-w-sm text-center text-sm text-gray-600 dark:text-gray-300 bg-white/90 dark:bg-gray-800/90 rounded-xl px-5 py-4 shadow-md border border-gray-200 dark:border-gray-700">
                        Aucune mention pour l’instant. Dans une notion, tapez <kbd className="px-1 rounded border border-gray-300 dark:border-gray-600">@</kbd> pour en mentionner une autre : le lien apparaîtra ici.
                    </p>
                </div>
            ) : (
                <div className="absolute bottom-6 left-6 z-20 flex flex-col gap-1.5 bg-white dark:bg-gray-800 shadow-lg rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                    <span className="flex items-center gap-2">
                        <svg width="28" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke="#99334c" strokeWidth="2" /><path d="M 21 0 L 28 4 L 21 8 z" fill="#99334c" /></svg>
                        mentionne
                    </span>
                    {brokenMentionCount > 0 && (
                        <span className="flex items-center gap-2">
                            <svg width="28" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 3" /><path d="M 21 0 L 28 4 L 21 8 z" fill="#ef4444" /></svg>
                            {brokenMentionCount} mention{brokenMentionCount > 1 ? 's' : ''} rompue{brokenMentionCount > 1 ? 's' : ''}
                        </span>
                    )}
                </div>
            ))}

            {/* Controls Float */}
            <div className="absolute bottom-6 right-6 flex items-center bg-white dark:bg-gray-800 shadow-lg rounded-full border border-gray-200 dark:border-gray-700 p-1">
                <button onClick={() => setTransform(t => ({ ...t, scale: Math.min(2.5, t.scale * 1.2) }))} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full text-gray-500 dark:text-gray-400" title="Zoom In"><ZoomIn size={16}/></button>
                <button onClick={() => setTransform(t => ({ ...t, scale: Math.max(0.3, t.scale * 0.8) }))} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full text-gray-500 dark:text-gray-400" title="Zoom Out"><ZoomOut size={16}/></button>
                <button onClick={() => resetView(viewMode)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full text-gray-500 dark:text-gray-400" title="Reset View"><RotateCcw size={16}/></button>
                <div className="w-[1px] h-4 bg-gray-200 dark:bg-gray-700 mx-1" />
                <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full text-red-500 dark:text-red-400 flex items-center gap-1 pr-3 shadow-sm border border-transparent mx-1 bg-red-50 dark:bg-red-900/20"><Minimize2 size={14}/><span className="text-xs font-semibold">Fermer Vue</span></button>
            </div>

            {/* Editing Drawer */}
            {editingNode && (
                <div className="absolute top-0 right-0 bottom-0 w-[540px] bg-white dark:bg-gray-900 shadow-2xl border-l border-gray-200 dark:border-gray-800 z-50 flex flex-col transform transition-transform animate-in slide-in-from-right-8">
                    <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                            <span className="text-[10px] font-bold text-[#99334C] uppercase tracking-wider">{editingNode.type}</span>
                            <h3 className="text-base font-bold text-gray-900 dark:text-white truncate mt-0.5">{editingNode.label}</h3>
                        </div>
                        <button onClick={discardDrawer} aria-label="Fermer sans enregistrer" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-500 transition-colors">
                            <X size={18} />
                        </button>
                    </div>
                    <div className="flex-1 overflow-auto bg-gray-50/50 dark:bg-gray-900/50 flex flex-col relative w-full items-center">
                        {tiptapEditor && (
                            <div className="sticky top-0 z-10 w-full max-w-[500px] mt-4 mb-2 shadow-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
                                <EditorToolBar
                                    onFormatChange={(cmd) => {
                                        if (!tiptapEditor) return;
                                        const chain = tiptapEditor.chain().focus();
                                        if (cmd === 'bold') chain.toggleBold().run();
                                        else if (cmd === 'italic') chain.toggleItalic().run();
                                        else if (cmd === 'underline') chain.toggleUnderline().run();
                                        else if (cmd === 'strike') chain.toggleStrike().run();
                                        else if (cmd === 'left') chain.setTextAlign('left').run();
                                        else if (cmd === 'center') chain.setTextAlign('center').run();
                                        else if (cmd === 'right') chain.setTextAlign('right').run();
                                        else if (cmd === 'justify') chain.setTextAlign('justify').run();
                                        else if (cmd === 'bullet') chain.toggleBulletList().run();
                                        else if (cmd === 'ordered') chain.toggleOrderedList().run();
                                        else if (cmd === 'highlight') chain.toggleHighlight().run();
                                        else if (cmd === 'clear') chain.unsetAllMarks().run();
                                    }}
                                    onFontChange={(e) => setTextFormat(f => ({ ...f, font: e.target.value }))}
                                    onFontSizeChange={(e) => setTextFormat(f => ({ ...f, fontSize: e.target.value }))}
                                    onChatToggle={() => {}}
                                    textFormat={textFormat}
                                />
                            </div>
                        )}
                        <div className="w-full max-w-[500px] border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 p-4 mb-4" style={{ minHeight: '300px' }}>
                            <TiptapEditor
                               key={editingNode.id}
                               content={editingNode.editContent || ''}
                               onChange={(v: string) => {
                                   const draft = draftRef.current;
                                   if (draft && draft.granuleId === editingNode.granuleId) { draft.html = v; draft.dirty = true; }
                               }}
                               onReady={setTiptapEditor}
                               placeholder={`Rédigez le contenu pour ${editingNode.label}...`}
                            />
                        </div>
                    </div>
                    <div className="p-4 border-t border-gray-100 dark:border-gray-800 flex justify-end gap-2 bg-white dark:bg-gray-900">
                        <button onClick={discardDrawer} className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-800">
                            Annuler
                        </button>
                        <button onClick={saveDrawer} className="px-5 py-2 rounded-lg bg-[#99334C] hover:bg-[#80293f] text-white text-sm font-medium transition-colors shadow-sm">
                            Enregistrer
                        </button>
                    </div>
                </div>
            )}
            
            <NotionMentionPicker
                isOpen={mentions.isOpen}
                onClose={mentions.close}
                notions={mentions.mentionable}
                onSelect={mentions.insert}
            />

            {contextMenu && (
                <ContextMenu 
                    x={contextMenu.x} 
                    y={contextMenu.y} 
                    node={contextMenu.node} 
                    onClose={() => setContextMenu(null)} 
                    onAction={(a, t, i, l) => handleAction(a, t, i, l, contextMenu.node)} 
                />
            )}
        </div>
    );
});

export default MindMapWorkspace;
