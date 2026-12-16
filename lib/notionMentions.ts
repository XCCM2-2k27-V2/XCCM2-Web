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
 * Côté édition, `mentionSources` donne les textes (notions et introductions) qui mentionnent
 * une notion, ou dont des mentions seront rompues par une suppression.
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
export interface StructureLike {
    part_id?: string;
    part_title?: string;
    part_intro?: string | null;
    chapters?: {
        chapter_id?: string;
        chapter_title?: string;
        chapter_intro?: string | null;
        paragraphs?: {
            para_id?: string;
            para_name?: string;
            para_intro?: string | null;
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

/**
 * Change la cible des mentions d'un HTML : `targetOf` donne le nouvel identifiant, ou null
 * pour remplacer la mention par son libellé en simple texte. Les autres liens sont laissés
 * tels quels.
 */
export function retargetNotionMentions(
    html: string | null | undefined, targetOf: (notionId: string) => string | null,
): string {
    if (!html) return '';
    return html.replace(ANCHOR, (anchor, rawAttributes: string, label: string) => {
        const attributes = parseAttributes(rawAttributes);
        const notionId = attributes.get('data-reference-id');
        if (attributes.get('data-type') !== NOTION_MENTION_HTML_TYPE || !notionId) return anchor;

        const target = targetOf(notionId);
        if (target === null) return label;
        if (target === notionId) return anchor;
        attributes.set('data-reference-id', target);
        attributes.set('href', `#${target}`);
        return `<a${serializeAttributes(attributes)}>${label}</a>`;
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

/** Texte qui contient au moins une mention : une notion, ou l'introduction d'un autre granule. */
export interface MentionSource { type: GranuleType; id: string; name: string; }

/**
 * Identifiants d'un granule et de tout ce qu'il contient. Les identifiants sont uniques
 * dans tout le projet, quel que soit le type de granule.
 */
export function granuleIdsUnder(
    structure: StructureLike[] | null | undefined, type: GranuleType | string, granuleId: string,
): Set<string> {
    const ids = new Set<string>();
    const add = (id: string | undefined) => { if (id) ids.add(id); };
    for (const part of structure ?? []) {
        const inPart = type === 'part' && part.part_id === granuleId;
        if (inPart) add(part.part_id);
        for (const chapter of part.chapters ?? []) {
            const inChapter = inPart || (type === 'chapter' && chapter.chapter_id === granuleId);
            if (inChapter) add(chapter.chapter_id);
            for (const paragraph of chapter.paragraphs ?? []) {
                const inParagraph = inChapter || (type === 'paragraph' && paragraph.para_id === granuleId);
                if (inParagraph) add(paragraph.para_id);
                for (const notion of paragraph.notions ?? []) {
                    if (inParagraph || (type === 'notion' && notion.notion_id === granuleId)) add(notion.notion_id);
                }
            }
        }
    }
    return ids;
}

/** Tous les textes du cours (introductions et notions), dans l'ordre de lecture. */
function* textsOf(structure: StructureLike[] | null | undefined): Generator<MentionSource & { html?: string | null }> {
    for (const part of structure ?? []) {
        yield { type: 'part', id: part.part_id ?? '', name: part.part_title ?? '', html: part.part_intro };
        for (const chapter of part.chapters ?? []) {
            yield { type: 'chapter', id: chapter.chapter_id ?? '', name: chapter.chapter_title ?? '', html: chapter.chapter_intro };
            for (const paragraph of chapter.paragraphs ?? []) {
                yield { type: 'paragraph', id: paragraph.para_id ?? '', name: paragraph.para_name ?? '', html: paragraph.para_intro };
                for (const notion of paragraph.notions ?? []) {
                    yield { type: 'notion', id: notion.notion_id, name: notion.notion_name, html: notion.notion_content };
                }
            }
        }
    }
}

/**
 * Textes, hors de `granuleIds`, qui mentionnent au moins une notion de `granuleIds`, dans
 * l'ordre du cours. Avec une seule notion : ses rétroliens. Avec un granule à supprimer et
 * son contenu (`granuleIdsUnder`) : les textes dont des mentions seront rompues.
 */
export function mentionSources(
    structure: StructureLike[] | null | undefined, granuleIds: ReadonlySet<string>,
): MentionSource[] {
    if (granuleIds.size === 0) return [];
    const sources: MentionSource[] = [];
    for (const { html, ...source } of textsOf(structure)) {
        if (granuleIds.has(source.id)) continue;
        if (extractMentionedNotionIds(html).some((id) => granuleIds.has(id))) sources.push(source);
    }
    return sources;
}

/** Nom affiché d'une source : une introduction se distingue d'une notion. */
export function mentionSourceLabel({ type, name }: MentionSource): string {
    return type === 'notion' ? name : `Introduction de « ${name} »`;
}

/** « 2 notions », « 1 introduction », « 2 notions et 1 introduction ». */
export function countMentionSources(sources: MentionSource[]): string {
    const notions = sources.filter(({ type }) => type === 'notion').length;
    return ([['notion', notions], ['introduction', sources.length - notions]] as const)
        .filter(([, count]) => count > 0)
        .map(([word, count]) => `${count} ${word}${count > 1 ? 's' : ''}`)
        .join(' et ');
}

interface UseNotionMentionReadingOptions {
    structure: StructureLike[] | null | undefined;
    lockedIds?: ReadonlySet<string>;
    /** Ouvre la notion visée ; sans cette fonction, la mention n'a aucun effet. */
    onNavigate?: (notionId: string) => void;
}

/**
 * Lecture des mentions dans un lecteur : HTML annoté, gestionnaire de clic à poser
 * sur le conteneur du contenu (délégation d'événement ; l'activation au clavier d'un
 * lien produit aussi un clic), et `openNotion` pour les rétroliens et le graphe.
 */
export function useNotionMentionReading({ structure, lockedIds, onNavigate }: UseNotionMentionReadingOptions) {
    const resolve = useMemo(
        () => createMentionResolver(notionNamesFromStructure(structure), lockedIds),
        [structure, lockedIds],
    );

    const annotate = useCallback((html: string | null | undefined) => annotateNotionMentions(html, resolve), [resolve]);

    /** Ouvre une notion du cours, ou explique pourquoi c'est impossible. Renvoie vrai si elle s'ouvre. */
    const openNotion = useCallback((notionId: string): boolean => {
        const state = resolve(notionId);
        if (state.status === 'broken') {
            toast.error('Cette notion a été supprimée du cours.');
        } else if (state.status === 'locked') {
            toast(`« ${state.name} » sera accessible une fois l’étape en cours validée.`, { icon: '🔒' });
        } else {
            onNavigate?.(notionId);
            return true;
        }
        return false;
    }, [resolve, onNavigate]);

    const handleContentClick = useCallback((event: ReactMouseEvent<HTMLElement>) => {
        const notionId = mentionedNotionIdAt(event.target);
        if (!notionId) return;
        event.preventDefault();
        openNotion(notionId);
    }, [openNotion]);

    return { annotate, handleContentClick, openNotion };
}
