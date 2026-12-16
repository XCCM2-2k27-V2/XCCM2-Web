"use client";

import React, { useMemo } from 'react';
import type { MentionLink } from '@/lib/mentionGraph';

interface GraphNode { id: string; x: number; y: number; width: number; height: number; }

/** Point du bord d'un rectangle (centre, taille) sur la droite qui va vers `toward`. */
function rectBorderPoint(cx: number, cy: number, w: number, h: number, toward: { x: number; y: number }) {
    const dx = toward.x - cx;
    const dy = toward.y - cy;
    if (dx === 0 && dy === 0) return { x: cx, y: cy };
    const t = Math.min(dx !== 0 ? (w / 2) / Math.abs(dx) : Infinity, dy !== 0 ? (h / 2) / Math.abs(dy) : Infinity);
    return { x: cx + dx * t, y: cy + dy * t };
}

/** Arêtes du graphe des mentions, en flèches ; celles des mentions rompues sont rouges et pointillées. */
export const MentionEdges: React.FC<{
    nodes: GraphNode[];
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
