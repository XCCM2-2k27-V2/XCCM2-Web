/**
 * Mentions de notions (graphe de connaissances) — lecture.
 *
 * Contrat HTML d'une mention, écrit par l'éditeur (components/Editor/Blocks/NotionMention.ts)
 * et lu par les lecteurs, l'aperçu et l'API (XCCM2-api, src/lib/notion-links.ts) :
 *   <a data-type="notion-mention" data-reference-id="<notion_id>"
 *      href="#<notion_id>" class="notion-mention-link">Libellé</a>
 *
 * À la lecture, `annotateNotionMentions` réécrit chaque mention selon l'état de sa cible :
 * libellé remis au nom actuel de la notion, mention rompue (notion supprimée) ou
 * verrouillée (derrière un point d'étape). Le traitement est textuel, sans DOM, pour
 * donner le même résultat au rendu serveur et dans le navigateur.
 *
 * Côté édition, `notionsMentioningAny` donne les rétroliens d'une notion et les notions
 * dont des mentions seront rompues par une suppression.
 */
import { useCallback, useMemo, type MouseEvent as ReactMouseEvent } from 'react';
import toast from 'react-hot-toast';

export const NOTION_MENTION_HTML_TYPE = 'notion-mention';
export const NOTION_MENTION_CLASS = 'notion-mention-link';
export const NOTION_MENTION_BROKEN_CLASS = 'notion-mention-broken';
export const NOTION_MENTION_LOCKED_CLASS = 'notion-mention-locked';

/** État de la notion visée par une mention, au moment de la lecture. */
export type MentionTargetState =
    | { status: 'available'; name: string }
    | { status: 'locked'; name: string }
    | { status: 'broken' };

export type MentionResolver = (notionId: string) => MentionTargetState;

/** Forme minimale d'une structure de cours (lecteurs, aperçu, éditeur). */
interface StructureLike {
    part_id?: string;
    chapters?: {
        chapter_id?: string;
        paragraphs?: {
            para_id?: string;
            notions?: { notion_id: string; notion_name: string; notion_content?: string | null }[];
        }[];
    }[];
}

type StructureNotion = NonNullable<NonNullable<NonNullable<StructureLike['chapters']>[number]['paragraphs']>[number]['notions']>[number];

/** Notions de la structure dans l'ordre du cours. */
function* notionsOf(structure: StructureLike[] | null | undefined): Generator<StructureNotion> {
    for (const part of structure ?? []) {
        for (const chapter of part.chapters ?? []) {
            for (const paragraph of chapter.paragraphs ?? []) yield* paragraph.notions ?? [];
        }
    }
}

/** Nom de chaque notion de la structure, par identifiant. */
export function notionNamesFromStructure(structure: StructureLike[] | null | undefined): Map<string, string> {
    const names = new Map<string, string>();
    for (const notion of notionsOf(structure)) names.set(notion.notion_id, notion.notion_name);
    return names;
}

/** Résolveur d'état : rompue si absente, verrouillée si dans `lockedIds`, disponible sinon. */
export function createMentionResolver(names: Map<string, string>, lockedIds?: ReadonlySet<string>): MentionResolver {
    return (notionId) => {
        const name = names.get(notionId);
        if (name === undefined) return { status: 'broken' };
        return lockedIds?.has(notionId) ? { status: 'locked', name } : { status: 'available', name };
    };
}

// Une mention est un nœud atomique : son contenu est du texte seul, sans balise.
const ANCHOR = /<a\b([^>]*)>([^<]*)<\/a>/gi;
const ATTRIBUTE = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

function escapeHtml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseAttributes(source: string): Map<string, string> {
    const attributes = new Map<string, string>();
    for (const [, name, doubleQuoted, singleQuoted, bare] of source.matchAll(ATTRIBUTE)) {
        attributes.set(name.toLowerCase(), doubleQuoted ?? singleQuoted ?? bare ?? '');
    }
    return attributes;
}

function serializeAttributes(attributes: Map<string, string>): string {
    return [...attributes].map(([name, value]) => ` ${name}="${escapeHtml(value)}"`).join('');
}

/**
 * Identifiants des notions mentionnées dans un HTML, sans doublon, dans l'ordre d'apparition.
 * Même règle que l'API (src/lib/notion-links.ts) : seules les ancres de type mention comptent.
 */
export function extractMentionedNotionIds(html: string | null | undefined): string[] {
    if (!html) return [];
    const ids = new Set<string>();
    for (const [, rawAttributes] of html.matchAll(ANCHOR)) {
        const attributes = parseAttributes(rawAttributes);
        const notionId = attributes.get('data-reference-id');
        if (attributes.get('data-type') === NOTION_MENTION_HTML_TYPE && notionId) ids.add(notionId);
    }
    return [...ids];
}

/** Réécrit les mentions d'un HTML selon l'état de leur cible. Les autres liens sont laissés tels quels. */
export function annotateNotionMentions(html: string | null | undefined, resolve: MentionResolver): string {
    if (!html) return '';
    return html.replace(ANCHOR, (anchor, rawAttributes: string, label: string) => {
        const attributes = parseAttributes(rawAttributes);
        const notionId = attributes.get('data-reference-id');
        if (attributes.get('data-type') !== NOTION_MENTION_HTML_TYPE || !notionId) return anchor;

        const state = resolve(notionId);
        const classes = new Set([NOTION_MENTION_CLASS]);
        attributes.delete('aria-disabled');

        if (state.status === 'broken') {
            // Sans href, le lien n'est plus activable ni atteignable au clavier.
            attributes.delete('href');
            classes.add(NOTION_MENTION_BROKEN_CLASS);
            attributes.set('aria-disabled', 'true');
            attributes.set('title', 'Cette notion a été supprimée');
            attributes.set('class', [...classes].join(' '));
            return `<a${serializeAttributes(attributes)}>${label}</a>`;
        }

        attributes.set('href', `#${notionId}`);
        if (state.status === 'locked') {
            classes.add(NOTION_MENTION_LOCKED_CLASS);
            attributes.set('aria-disabled', 'true');
            attributes.set('title', `« ${state.name} » sera accessible après l’étape en cours`);
        } else {
            attributes.set('title', `Aller à « ${state.name} »`);
        }
        attributes.set('class', [...classes].join(' '));
        return `<a${serializeAttributes(attributes)}>${escapeHtml(state.name)}</a>`;
    });
}

/** Identifiant de la notion visée si l'élément cliqué est dans une mention. */
export function mentionedNotionIdAt(target: EventTarget | null): string | null {
    if (!(target instanceof Element)) return null;
    const mention = target.closest(`a[data-type="${NOTION_MENTION_HTML_TYPE}"]`);
    return mention?.getAttribute('data-reference-id') ?? null;
}

// ─── Rétroliens ──────────────────────────────────────────────────────────────

export type GranuleType = 'part' | 'chapter' | 'paragraph' | 'notion';

/** Notion qui contient au moins une mention. */
export interface MentionSource { notion_id: string; notion_name: string; }

/** Identifiants des notions contenues dans un granule (la notion elle-même pour une notion). */
export function notionIdsUnderGranule(
    structure: StructureLike[] | null | undefined, type: GranuleType | string, granuleId: string,
): Set<string> {
    const ids = new Set<string>();
    for (const part of structure ?? []) {
        const inPart = type === 'part' && part.part_id === granuleId;
        for (const chapter of part.chapters ?? []) {
            const inChapter = inPart || (type === 'chapter' && chapter.chapter_id === granuleId);
            for (const paragraph of chapter.paragraphs ?? []) {
                const inParagraph = inChapter || (type === 'paragraph' && paragraph.para_id === granuleId);
                for (const notion of paragraph.notions ?? []) {
                    if (inParagraph || (type === 'notion' && notion.notion_id === granuleId)) ids.add(notion.notion_id);
                }
            }
        }
    }
    return ids;
}

/**
 * Notions, hors de `targetIds`, qui mentionnent au moins une notion de `targetIds`,
 * dans l'ordre du cours. Avec une seule notion : ses rétroliens. Avec les notions
 * d'un granule à supprimer : les notions dont des mentions seront rompues.
 */
export function notionsMentioningAny(
    structure: StructureLike[] | null | undefined, targetIds: ReadonlySet<string>,
): MentionSource[] {
    if (targetIds.size === 0) return [];
    const sources: MentionSource[] = [];
    for (const notion of notionsOf(structure)) {
        if (targetIds.has(notion.notion_id)) continue;
        if (extractMentionedNotionIds(notion.notion_content).some((id) => targetIds.has(id))) {
            sources.push({ notion_id: notion.notion_id, notion_name: notion.notion_name });
        }
    }
    return sources;
}

interface UseNotionMentionReadingOptions {
    structure: StructureLike[] | null | undefined;
    lockedIds?: ReadonlySet<string>;
    /** Ouvre la notion visée ; sans cette fonction, la mention n'a aucun effet. */
    onNavigate?: (notionId: string) => void;
}

/**
 * Lecture des mentions dans un lecteur : HTML annoté et gestionnaire de clic à poser
 * sur le conteneur du contenu (délégation d'événement ; l'activation au clavier d'un
 * lien produit aussi un clic).
 */
export function useNotionMentionReading({ structure, lockedIds, onNavigate }: UseNotionMentionReadingOptions) {
    const resolve = useMemo(
        () => createMentionResolver(notionNamesFromStructure(structure), lockedIds),
        [structure, lockedIds],
    );

    const annotate = useCallback((html: string | null | undefined) => annotateNotionMentions(html, resolve), [resolve]);

    const handleContentClick = useCallback((event: ReactMouseEvent<HTMLElement>) => {
        const notionId = mentionedNotionIdAt(event.target);
        if (!notionId) return;
        event.preventDefault();

        const state = resolve(notionId);
        if (state.status === 'broken') {
            toast.error('Cette notion a été supprimée du cours.');
        } else if (state.status === 'locked') {
            toast(`« ${state.name} » sera accessible une fois l’étape en cours validée.`, { icon: '🔒' });
        } else {
            onNavigate?.(notionId);
        }
    }, [resolve, onNavigate]);

    return { annotate, handleContentClick };
}
