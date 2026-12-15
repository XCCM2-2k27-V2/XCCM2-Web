/**
 * Tests — lecture des mentions de notions (lib/notionMentions.ts)
 *
 * Lancer : npm test -- __tests__/lib/notionMentions.test.tsx
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const { toastMock } = vi.hoisted(() => {
    const toastMock = Object.assign(vi.fn(), { error: vi.fn() });
    return { toastMock };
});
vi.mock('react-hot-toast', () => ({ default: toastMock }));

import {
    annotateNotionMentions,
    extractMentionedNotionIds,
    createMentionResolver,
    notionNamesFromStructure,
    mentionedNotionIdAt,
    useNotionMentionReading,
    retargetNotionMentions,
    granuleIdsUnder,
    mentionSources,
    countMentionSources,
} from '@/lib/notionMentions';

const STRUCTURE = [
    {
        chapters: [{
            paragraphs: [{
                notions: [
                    { notion_id: 'n1', notion_name: 'Récursivité' },
                    { notion_id: 'n2', notion_name: 'Pile' },
                ],
            }],
        }],
    },
];

const mention = (id: string, label: string) =>
    `<a data-type="notion-mention" data-reference-id="${id}" href="#${id}" class="notion-mention-link">${label}</a>`;

/** Attributs et texte de la première ancre d'un HTML. */
function firstAnchor(html: string) {
    const anchor = new DOMParser().parseFromString(html, 'text/html').querySelector('a')!;
    return {
        text: anchor.textContent,
        attributes: Object.fromEntries(Array.from(anchor.attributes).map((a) => [a.name, a.value])),
    };
}

describe('notionNamesFromStructure / createMentionResolver', () => {
    const resolve = createMentionResolver(notionNamesFromStructure(STRUCTURE), new Set(['n2']));

    it('distingue notion disponible, verrouillée et supprimée', () => {
        expect(resolve('n1')).toEqual({ status: 'available', name: 'Récursivité' });
        expect(resolve('n2')).toEqual({ status: 'locked', name: 'Pile' });
        expect(resolve('inconnue')).toEqual({ status: 'broken' });
    });

    it('tolère une structure absente ou incomplète', () => {
        expect(notionNamesFromStructure(undefined).size).toBe(0);
        expect(notionNamesFromStructure([{}, { chapters: [{}] }]).size).toBe(0);
    });
});

describe('annotateNotionMentions', () => {
    const resolve = createMentionResolver(notionNamesFromStructure(STRUCTURE), new Set(['n2']));

    it('remet le libellé au nom actuel de la notion (notion renommée)', () => {
        const { text, attributes } = firstAnchor(annotateNotionMentions(`<p>Voir ${mention('n1', 'Ancien nom')}</p>`, resolve));

        expect(text).toBe('Récursivité');
        expect(attributes.href).toBe('#n1');
        expect(attributes.title).toBe('Aller à « Récursivité »');
        expect(attributes.class).toBe('notion-mention-link');
        expect(attributes['aria-disabled']).toBeUndefined();
    });

    it('marque une mention rompue, sans lien, en gardant son libellé', () => {
        const { text, attributes } = firstAnchor(annotateNotionMentions(mention('disparue', 'Tas'), resolve));

        expect(text).toBe('Tas');
        expect(attributes.href).toBeUndefined();
        expect(attributes.class).toBe('notion-mention-link notion-mention-broken');
        expect(attributes['aria-disabled']).toBe('true');
    });

    it('marque une mention verrouillée, qui reste atteignable au clavier', () => {
        const { attributes } = firstAnchor(annotateNotionMentions(mention('n2', 'Pile'), resolve));

        expect(attributes.class).toBe('notion-mention-link notion-mention-locked');
        expect(attributes.href).toBe('#n2');
        expect(attributes['aria-disabled']).toBe('true');
    });

    it('laisse intacts le texte et les liens ordinaires', () => {
        const html = '<p>Un <a href="https://exemple.org">lien</a> et du <strong>texte</strong>.</p>';
        expect(annotateNotionMentions(html, resolve)).toBe(html);
    });

    it('échappe un nom de notion contenant du HTML', () => {
        const hostile = createMentionResolver(new Map([['n1', '<img src=x onerror=alert(1)>']]));
        const html = annotateNotionMentions(mention('n1', 'x'), hostile);

        expect(html).not.toContain('<img');
        expect(firstAnchor(html).text).toBe('<img src=x onerror=alert(1)>');
    });

    it('accepte le HTML resérialisé par le navigateur (guillemets, ordre des attributs)', () => {
        const html = `<a class='notion-mention-link' href='#n1' data-reference-id='n1' data-type='notion-mention'>R</a>`;
        expect(firstAnchor(annotateNotionMentions(html, resolve)).text).toBe('Récursivité');
    });

    it.each([null, undefined, ''])('renvoie une chaîne vide pour %j', (html) => {
        expect(annotateNotionMentions(html, resolve)).toBe('');
    });
});

describe('extractMentionedNotionIds', () => {
    it('lit les mentions dans l’ordre, sans doublon, en ignorant les liens ordinaires', () => {
        const html = `<p>${mention('n2', 'B')} <a href="https://x.org">x</a> ${mention('n1', 'A')} ${mention('n2', 'B')}</p>`;
        expect(extractMentionedNotionIds(html)).toEqual(['n2', 'n1']);
    });

    it('ignore une mention sans cible', () => {
        expect(extractMentionedNotionIds('<a data-type="notion-mention">x</a>')).toEqual([]);
        expect(extractMentionedNotionIds(null)).toEqual([]);
    });
});

describe('mentionedNotionIdAt', () => {
    it('trouve la mention depuis un élément qu’elle contient', () => {
        const container = document.createElement('div');
        container.innerHTML = `<p>${mention('n1', '<b>R</b>')}</p>`;
        expect(mentionedNotionIdAt(container.querySelector('b'))).toBe('n1');
    });

    it('ignore les clics hors d’une mention', () => {
        const paragraph = document.createElement('p');
        expect(mentionedNotionIdAt(paragraph)).toBeNull();
        expect(mentionedNotionIdAt(null)).toBeNull();
    });
});

describe('useNotionMentionReading', () => {
    beforeEach(() => vi.clearAllMocks());

    function clickOn(html: string, handler: (e: React.MouseEvent<HTMLElement>) => void) {
        const container = document.createElement('div');
        container.innerHTML = html;
        const event = { target: container.querySelector('a') ?? container, preventDefault: vi.fn() };
        act(() => handler(event as unknown as React.MouseEvent<HTMLElement>));
        return event;
    }

    it('ouvre la notion d’une mention disponible', () => {
        const onNavigate = vi.fn();
        const { result } = renderHook(() => useNotionMentionReading({ structure: STRUCTURE, onNavigate }));

        const event = clickOn(mention('n1', 'R'), result.current.handleContentClick);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(onNavigate).toHaveBeenCalledWith('n1');
    });

    it('n’ouvre pas une notion verrouillée et l’explique', () => {
        const onNavigate = vi.fn();
        const { result } = renderHook(() =>
            useNotionMentionReading({ structure: STRUCTURE, lockedIds: new Set(['n1']), onNavigate }));

        clickOn(mention('n1', 'R'), result.current.handleContentClick);

        expect(onNavigate).not.toHaveBeenCalled();
        expect(toastMock).toHaveBeenCalledWith(expect.stringContaining('Récursivité'), expect.anything());
    });

    it('signale une mention rompue', () => {
        const onNavigate = vi.fn();
        const { result } = renderHook(() => useNotionMentionReading({ structure: STRUCTURE, onNavigate }));

        clickOn(mention('disparue', 'Tas'), result.current.handleContentClick);

        expect(onNavigate).not.toHaveBeenCalled();
        expect(toastMock.error).toHaveBeenCalled();
    });

    it('laisse passer les clics hors des mentions', () => {
        const onNavigate = vi.fn();
        const { result } = renderHook(() => useNotionMentionReading({ structure: STRUCTURE, onNavigate }));

        const event = clickOn('<p>texte</p>', result.current.handleContentClick);

        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(onNavigate).not.toHaveBeenCalled();
    });

    it('annote avec le nom actuel', () => {
        const { result } = renderHook(() => useNotionMentionReading({ structure: STRUCTURE }));
        expect(firstAnchor(result.current.annotate(mention('n2', 'x'))).text).toBe('Pile');
    });
});

// ─── Rétroliens et mentions rompues par une suppression ──────────────────────

/** Partie p1 › chapitre c1 › paragraphes pa1 (n1, n2) et pa2 (n3) ; partie p2 › c2 › pa3 (n4). */
const COURSE = [
    {
        part_id: 'p1',
        chapters: [{
            chapter_id: 'c1',
            paragraphs: [
                {
                    para_id: 'pa1',
                    notions: [
                        { notion_id: 'n1', notion_name: 'Récursivité', notion_content: `<p>${mention('n2', 'Pile')} ${mention('n4', 'Arbre')}</p>` },
                        { notion_id: 'n2', notion_name: 'Pile', notion_content: `<p>${mention('n2', 'moi')}</p>` },
                    ],
                },
                {
                    para_id: 'pa2',
                    notions: [{ notion_id: 'n3', notion_name: 'File', notion_content: `<p>${mention('n2', 'Pile')}</p>` }],
                },
            ],
        }],
    },
    {
        part_id: 'p2',
        chapters: [{
            chapter_id: 'c2',
            paragraphs: [{
                para_id: 'pa3',
                notions: [{ notion_id: 'n4', notion_name: 'Arbre', notion_content: `<p>${mention('n1', 'Récursivité')}</p>` }],
            }],
        }],
    },
];

describe('granuleIdsUnder', () => {
    it('renvoie le granule et tout ce qu’il contient', () => {
        expect([...granuleIdsUnder(COURSE, 'part', 'p1')]).toEqual(expect.arrayContaining(['p1', 'c1', 'pa1', 'n1', 'n2', 'n3']));
        expect([...granuleIdsUnder(COURSE, 'paragraph', 'pa1')]).toEqual(['pa1', 'n1', 'n2']);
        expect([...granuleIdsUnder(COURSE, 'notion', 'n3')]).toEqual(['n3']);
        expect(granuleIdsUnder(COURSE, 'part', 'p1').has('n4')).toBe(false);
    });

    it('renvoie un ensemble vide pour un granule inconnu', () => {
        expect(granuleIdsUnder(COURSE, 'part', 'inconnue').size).toBe(0);
        expect(granuleIdsUnder(COURSE, 'notion', 'inconnue').size).toBe(0);
        expect(granuleIdsUnder(null, 'part', 'p1').size).toBe(0);
    });
});

describe('mentionSources', () => {
    const notionSource = (id: string, name: string) => ({ type: 'notion', id, name });

    it('donne les rétroliens d’une notion, dans l’ordre du cours, sans la notion elle-même', () => {
        expect(mentionSources(COURSE, new Set(['n2']))).toEqual([notionSource('n1', 'Récursivité'), notionSource('n3', 'File')]);
    });

    it('ne garde que les textes extérieurs à l’élément supprimé', () => {
        // Supprimer le paragraphe pa1 (n1, n2) : seules n3 (→ n2) et n4 (→ n1) perdent une mention.
        expect(mentionSources(COURSE, granuleIdsUnder(COURSE, 'paragraph', 'pa1')))
            .toEqual([notionSource('n3', 'File'), notionSource('n4', 'Arbre')]);
        // Supprimer la partie p2 (n4) : n1 la mentionnait.
        expect(mentionSources(COURSE, granuleIdsUnder(COURSE, 'part', 'p2'))).toEqual([notionSource('n1', 'Récursivité')]);
    });

    it('lit aussi les introductions, sauf celle de l’élément supprimé', () => {
        const course = [{
            part_id: 'p', part_title: 'Partie', part_intro: mention('n', 'N'),
            chapters: [{
                chapter_id: 'c', chapter_title: 'Chapitre', chapter_intro: mention('n', 'N'),
                paragraphs: [{
                    para_id: 'pa', para_name: 'Paragraphe', para_intro: mention('n', 'N'),
                    notions: [{ notion_id: 'n', notion_name: 'N', notion_content: '' }],
                }],
            }],
        }];
        expect(mentionSources(course, new Set(['n']))).toEqual([
            { type: 'part', id: 'p', name: 'Partie' },
            { type: 'chapter', id: 'c', name: 'Chapitre' },
            { type: 'paragraph', id: 'pa', name: 'Paragraphe' },
        ]);
        expect(mentionSources(course, granuleIdsUnder(course, 'chapter', 'c'))).toEqual([{ type: 'part', id: 'p', name: 'Partie' }]);
    });

    it('renvoie une liste vide quand rien n’est visé ou mentionné', () => {
        expect(mentionSources(COURSE, new Set())).toEqual([]);
        expect(mentionSources(COURSE, new Set(['n3']))).toEqual([]);
        expect(mentionSources(undefined, new Set(['n1']))).toEqual([]);
    });
});

describe('countMentionSources', () => {
    const of = (...types: ('notion' | 'part' | 'chapter')[]) => countMentionSources(types.map((type, i) => ({ type, id: `${i}`, name: '' })));
    it('accorde et sépare notions et introductions', () => {
        expect(of('notion')).toBe('1 notion');
        expect(of('part', 'chapter')).toBe('2 introductions');
        expect(of('notion', 'part', 'notion')).toBe('2 notions et 1 introduction');
    });
});

describe('retargetNotionMentions', () => {
    const html = `<p>${mention('n1', 'A &amp; B')} <a href="https://x.cm">site</a></p>`;
    it('change la cible, garde la mention telle quelle ou la met en texte ; les autres liens restent', () => {
        expect(retargetNotionMentions(html, () => 'z')).toBe(`<p>${mention('z', 'A &amp; B')} <a href="https://x.cm">site</a></p>`);
        expect(retargetNotionMentions(html, (id) => id)).toBe(html);
        expect(retargetNotionMentions(html, () => null)).toBe('<p>A &amp; B <a href="https://x.cm">site</a></p>');
        expect(retargetNotionMentions(null, () => 'z')).toBe('');
    });
});
