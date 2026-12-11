import { describe, it, expect } from 'vitest';
import {
  ancestorExpandKeys,
  childrenOf,
  findGranule,
  flattenStructure,
  granuleTitle,
  highlightParts,
  moveInTree,
  searchStructure,
  stripHtml,
  updateTree,
} from '@/components/Editor/toc/tocTree';
import { evaluateDragOver, planDrop, type DraggedTocItem } from '@/components/Editor/toc/dropRules';

const structure: any[] = [
  {
    part_id: 'p1', part_title: 'Les bases', part_number: 1, part_intro: '<p>Intro générale</p>',
    chapters: [
      {
        chapter_id: 'c1', chapter_title: 'Variables', chapter_number: 1, chapter_intro: '',
        paragraphs: [
          {
            para_id: 'pa1', para_name: 'Introduction', para_number: 1, para_intro: '',
            notions: [
              { notion_id: 'n1', notion_name: 'Définition', notion_content: '<p>Une variable stocke une valeur.</p>' },
              { notion_id: 'n2', notion_name: 'Types', notion_content: '<p>Entiers, chaînes.</p>' },
            ],
          },
          { para_id: 'pa2', para_name: 'Portée', para_number: 2, notions: [] },
        ],
      },
      { chapter_id: 'c2', chapter_title: 'Fonctions', chapter_number: 2, paragraphs: [] },
    ],
  },
  { part_id: 'p2', part_title: 'Avancé', part_number: 2, chapters: [] },
];

describe('tocTree', () => {
  it('findGranule retrouve un élément et ses ancêtres', () => {
    const loc = findGranule(structure, 'notion', 'n2');
    expect(loc?.part.part_id).toBe('p1');
    expect(loc?.chapter?.chapter_id).toBe('c1');
    expect(loc?.paragraph?.para_id).toBe('pa1');
    expect(granuleTitle('notion', loc?.item)).toBe('Types');
    expect(findGranule(structure, 'chapter', 'inconnu')).toBeNull();
    // Un id de notion ne doit pas être trouvé comme chapitre
    expect(findGranule(structure, 'chapter', 'n1')).toBeNull();
  });

  it('ancestorExpandKeys donne les parents à déplier', () => {
    expect(ancestorExpandKeys(structure, 'notion', 'n1')).toEqual(['part-p1', 'chapter-c1', 'paragraph-pa1']);
    expect(ancestorExpandKeys(structure, 'chapter', 'c2')).toEqual(['part-p1']);
    expect(ancestorExpandKeys(structure, 'part', 'p1')).toEqual([]);
  });

  it('flattenStructure ne garde que les éléments visibles, ou tout avec null', () => {
    expect(flattenStructure(structure, {}).map(i => i.id)).toEqual(['p1', 'p2']);
    expect(flattenStructure(structure, { 'part-p1': true }).map(i => i.id)).toEqual(['p1', 'c1', 'c2', 'p2']);
    expect(flattenStructure(structure, null).map(i => i.id)).toEqual(['p1', 'c1', 'pa1', 'n1', 'n2', 'pa2', 'c2', 'p2']);
  });

  it('childrenOf renvoie une copie des enfants', () => {
    const items = childrenOf(structure, 'notion', 'pa1');
    expect(items.map(n => n.notion_id)).toEqual(['n1', 'n2']);
    items.pop();
    expect(structure[0].chapters[0].paragraphs[0].notions).toHaveLength(2);
    expect(childrenOf(structure, 'chapter', 'p1').map(c => c.chapter_id)).toEqual(['c1', 'c2']);
  });

  it('updateTree et moveInTree ne modifient pas la structure d’origine', () => {
    const reordered = updateTree(structure, 'chapter', 'p1', [structure[0].chapters[1], structure[0].chapters[0]]);
    expect(reordered[0].chapters!.map(c => c.chapter_id)).toEqual(['c2', 'c1']);
    expect(structure[0].chapters.map((c: any) => c.chapter_id)).toEqual(['c1', 'c2']);

    const moved = moveInTree(structure, 'chapter', 'c2', 'p2');
    expect(moved[0].chapters!.map(c => c.chapter_id)).toEqual(['c1']);
    expect(moved[1].chapters!.map(c => c.chapter_id)).toEqual(['c2']);
    expect(structure[1].chapters).toHaveLength(0);
  });

  it('searchStructure cherche titres et contenus, même repliés', () => {
    const res = searchStructure(structure, 'variable');
    // Titre « Variables » (score 2) avant le contenu de « Définition » (score 1)
    expect(res.map(r => r.id)).toEqual(['c1', 'n1']);
    expect(res[1].path).toBe('Les bases > Variables > Introduction > Définition');
    expect(res[1].snippet).toContain('variable stocke');
    expect(searchStructure(structure, '   ')).toEqual([]);
  });

  it('stripHtml ne renvoie que le texte', () => {
    expect(stripHtml('<p>Bonjour <b>toi</b></p>')).toBe('Bonjour toi');
    expect(stripHtml('')).toBe('');
    expect(stripHtml('<h1>Titre</h1><p>Texte</p>')).toBe('Titre Texte');
  });

  it('highlightParts marque les correspondances, caractères spéciaux compris', () => {
    expect(highlightParts('a (b) c (B)', '(b)')).toEqual([
      { text: 'a ', match: false },
      { text: '(b)', match: true },
      { text: ' c ', match: false },
      { text: '(B)', match: true },
    ]);
    expect(highlightParts('texte', '')).toEqual([{ text: 'texte', match: false }]);
  });
});

describe('dropRules', () => {
  const drag = (type: any, id: string, parentId: string | null): DraggedTocItem => ({ type, id, parentId, item: {} });

  it('refuse les dépôts impossibles avec une raison', () => {
    expect(evaluateDragOver(drag('notion', 'n1', 'pa1'), 'notion', 'n1', 'pa1').kind).toBe('forbidden');
    expect(evaluateDragOver(drag('part', 'p1', null), 'chapter', 'c1', 'p1')).toMatchObject({ kind: 'forbidden' });
    expect(evaluateDragOver(drag('chapter', 'c1', 'p1'), 'notion', 'n1', 'pa1')).toMatchObject({ kind: 'forbidden' });
    expect(evaluateDragOver(drag('paragraph', 'pa1', 'c1'), 'notion', 'n1', 'pa1')).toMatchObject({ kind: 'forbidden' });
    expect(evaluateDragOver(drag('part', 'p1', null), 'part', 'part-p2-chapters-end', 'p2')).toMatchObject({ kind: 'forbidden' });
  });

  it('distingue réordonner et déplacer dedans', () => {
    expect(evaluateDragOver(drag('notion', 'n1', 'pa1'), 'notion', 'n2', 'pa1'))
      .toEqual({ kind: 'target', target: { type: 'notion', id: 'n2', mode: 'reorder' } });
    expect(evaluateDragOver(drag('chapter', 'c1', 'p1'), 'part', 'p2', null))
      .toEqual({ kind: 'target', target: { type: 'part', id: 'p2', mode: 'move-into' } });
    expect(evaluateDragOver(drag('chapter', 'c1', 'p1'), 'part', 'p1', null)).toEqual({ kind: 'none' });
    expect(evaluateDragOver(drag('notion', 'n1', 'pa1'), 'paragraph', 'paragraph-pa1-notions-end', 'pa1'))
      .toEqual({ kind: 'target', target: { type: 'notion', id: 'paragraph-pa1-notions-end', mode: 'reorder' } });
  });

  it('planDrop calcule le nouvel ordre ou le déplacement', () => {
    const reorder = planDrop(structure, drag('notion', 'n2', 'pa1'), 'notion', 'n1', 'pa1');
    expect(reorder.kind).toBe('reorder');
    if (reorder.kind === 'reorder') expect(reorder.items.map(n => n.notion_id)).toEqual(['n2', 'n1']);

    const toEnd = planDrop(structure, drag('chapter', 'c1', 'p1'), 'chapter', 'part-p1-chapters-end', 'p1');
    expect(toEnd.kind === 'reorder' && toEnd.items.map(c => c.chapter_id)).toEqual(['c2', 'c1']);

    expect(planDrop(structure, drag('chapter', 'c1', 'p1'), 'part', 'p2', null))
      .toEqual({ kind: 'move', type: 'chapter', id: 'c1', newParentId: 'p2', optimistic: true });

    expect(planDrop(structure, drag('notion', 'n1', 'pa1'), 'notion', 'paragraph-pa2-notions-end', 'pa2'))
      .toEqual({ kind: 'move', type: 'notion', id: 'n1', newParentId: 'pa2', optimistic: false });
  });
});
