/**
 * Graphe de connaissances : les notions d'un cours et les mentions qui les relient, calculés
 * à partir du HTML du cours. Partagé par la carte mentale de l'éditeur et par les lecteurs,
 * sans dépendre de l'éditeur.
 */
import { extractMentionedNotionIds, type GranuleType, type StructureLike } from '@/lib/notionMentions';

export const NODE_W = 160;
export const NODE_H = 50;
const GRAPH_NODE_GAP = 40;
const GRAPH_MIN_RADIUS = 220;
const MISSING_NODE_PREFIX = 'missing-';

export interface MentionNode {
    id: string;
    label: string;
    /** `missing` : cible d'une mention rompue (notion supprimée). */
    type: GranuleType | 'missing';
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
    partTitle?: string;
    chapterTitle?: string;
    paraName?: string;
}

/** Mention d'une notion par une notion ou une introduction ; `broken` : la cible a été supprimée. */
export interface MentionLink { id: string; source: string; target: string; broken: boolean; }

export interface MentionGraphData { nodes: MentionNode[]; links: MentionLink[]; radius: number; }

/**
 * Graphe des mentions : chaque notion est un nœud, placé sur un cercle dans l'ordre
 * du cours ; chaque mention est une arête orientée. Une partie, un chapitre ou un
 * paragraphe n'y figure que si son introduction mentionne une notion. Une mention vers
 * une notion supprimée pointe vers un nœud nommé `missingLabel` (texte traduit par l'appelant).
 * Coordonnées centrées sur (0, 0) ; `radius` sert à cadrer la vue.
 *
 * `linkedNotionsOnly` (lecteurs) : seulement les notions reliées à une autre. Les introductions
 * sont écartées, car les lecteurs ne les affichent pas : un clic n'y mènerait nulle part.
 */
export function buildMentionGraph(
    parts: StructureLike[] | null | undefined,
    missingLabel: string,
    { linkedNotionsOnly = false }: { linkedNotionsOnly?: boolean } = {},
): MentionGraphData {
    let texts: { type: GranuleType; id: string; label: string; html: string; mentioned: string[]; ctx: Pick<MentionNode, 'partTitle' | 'chapterTitle' | 'paraName'> }[] = [];
    const addText = (type: GranuleType, id: string, label: string, html: string | null | undefined, ctx: typeof texts[number]['ctx']) => {
        const mentioned = extractMentionedNotionIds(html).filter(targetId => targetId !== id);
        if (type === 'notion' || mentioned.length > 0) texts.push({ type, id, label, html: html ?? '', mentioned, ctx });
    };
    for (const part of parts ?? []) {
        const partCtx = { partTitle: part.part_title };
        addText('part', part.part_id ?? '', part.part_title ?? '', part.part_intro, partCtx);
        for (const chapter of part.chapters ?? []) {
            const chapterCtx = { ...partCtx, chapterTitle: chapter.chapter_title };
            addText('chapter', chapter.chapter_id ?? '', chapter.chapter_title ?? '', chapter.chapter_intro, chapterCtx);
            for (const para of chapter.paragraphs ?? []) {
                const paraCtx = { ...chapterCtx, paraName: para.para_name };
                addText('paragraph', para.para_id ?? '', para.para_name ?? '', para.para_intro, paraCtx);
                for (const notion of para.notions ?? []) {
                    addText('notion', notion.notion_id, notion.notion_name, notion.notion_content, paraCtx);
                }
            }
        }
    }

    if (linkedNotionsOnly) {
        const notions = texts.filter(({ type }) => type === 'notion');
        const mentioned = new Set(notions.flatMap((notion) => notion.mentioned));
        texts = notions.filter((notion) => notion.mentioned.length > 0 || mentioned.has(notion.id));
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

    const nodes: MentionNode[] = [
        ...texts.map(({ type, id, label, html, ctx }, i) => ({
            ...baseNode, ...ctx, ...position(i),
            id, label, type, editContent: html, granuleId: id,
            editLevel: type === 'notion' ? 'notion' as const : 'intro' as const,
        })),
        ...missingTargets.map((id, i) => ({
            ...baseNode, ...position(texts.length + i),
            id, label: missingLabel, type: 'missing' as const,
            editContent: null, editLevel: null, granuleId: id,
        })),
    ];
    return { nodes, links, radius };
}
