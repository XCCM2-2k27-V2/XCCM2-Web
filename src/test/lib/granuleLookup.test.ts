import { describe, it, expect } from 'vitest';
import {
  resolveGranuleById,
  resolveGranuleByTitles,
  synapseDocIdFor,
  parseSynapseDocId,
  contextGranuleId,
  findGranuleTitle,
  flattenNotions,
} from '@/app/edit/lib/granuleLookup';

const structure: any[] = [
  {
    part_id: 'p1', part_title: 'Les bases', part_intro: '<p>Intro partie</p>', part_number: 1,
    chapters: [
      {
        chapter_id: 'c1', chapter_title: 'Variables', chapter_intro: '<p>Intro chapitre</p>', chapter_number: 1,
        paragraphs: [
          {
            para_id: 'pa1', para_name: 'Introduction', para_intro: null, para_number: 1,
            notions: [
              { notion_id: 'n1', notion_name: 'Définition', notion_content: '<p>Une variable…</p>', notion_number: 1 },
              { notion_id: 'n2', notion_name: 'Types', notion_content: '', notion_number: 2 },
            ],
          },
        ],
      },
    ],
  },
];

describe('resolveGranuleById', () => {
  it('construit le contexte complet d une notion avec ses ancêtres', () => {
    const r = resolveGranuleById(structure, 'notion', 'n1', 'demo');
    expect(r?.content).toBe('<p>Une variable…</p>');
    expect(r?.context).toMatchObject({
      type: 'notion',
      projectName: 'demo',
      partTitle: 'Les bases',
      chapterTitle: 'Variables',
      chapterId: 'c1',
      paraName: 'Introduction',
      paraId: 'pa1',
      notionName: 'Définition',
    });
    expect(r?.context.part?.part_id).toBe('p1');
    expect(r?.context.paragraph?.para_id).toBe('pa1');
  });

  it('renvoie l introduction d une partie, d un chapitre et d un paragraphe', () => {
    expect(resolveGranuleById(structure, 'part', 'p1', '')?.content).toBe('<p>Intro partie</p>');
    expect(resolveGranuleById(structure, 'chapter', 'c1', '')?.content).toBe('<p>Intro chapitre</p>');
    expect(resolveGranuleById(structure, 'paragraph', 'pa1', '')?.content).toBe('');
  });

  it('renvoie null pour un identifiant inconnu ou un mauvais type', () => {
    expect(resolveGranuleById(structure, 'notion', 'inconnu', '')).toBeNull();
    expect(resolveGranuleById(structure, 'chapter', 'n1', '')).toBeNull();
  });
});

describe('resolveGranuleByTitles', () => {
  it('retrouve une notion par les titres de ses ancêtres', () => {
    const r = resolveGranuleByTitles(structure, {
      type: 'notion', partTitle: 'Les bases', chapterTitle: 'Variables', paraName: 'Introduction', notionName: 'Types',
    }, 'demo');
    expect(r?.context.notion?.notion_id).toBe('n2');
  });

  it('renvoie null si un ancêtre est introuvable', () => {
    expect(resolveGranuleByTitles(structure, { type: 'chapter', partTitle: 'Les bases', chapterTitle: 'Absent' }, '')).toBeNull();
  });
});

describe('identifiants de documents collaboratifs', () => {
  it('fait l aller-retour entre contexte et identifiant Synapse', () => {
    const notionCtx = resolveGranuleById(structure, 'notion', 'n1', '')!.context;
    const partCtx = resolveGranuleById(structure, 'part', 'p1', '')!.context;
    expect(synapseDocIdFor(notionCtx)).toBe('notion-n1');
    expect(synapseDocIdFor(partCtx)).toBe('part-p1');
    expect(parseSynapseDocId('notion-n1')).toEqual({ type: 'notion', id: 'n1' });
    expect(parseSynapseDocId('part-p1')).toEqual({ type: 'part', id: 'p1' });
  });

  it('donne aussi un document collaboratif aux chapitres et paragraphes (pas d écrasement entre auteurs)', () => {
    const chapterCtx = resolveGranuleById(structure, 'chapter', 'c1', '')!.context;
    const paraCtx = resolveGranuleById(structure, 'paragraph', 'pa1', '')!.context;
    expect(synapseDocIdFor(chapterCtx)).toBe('chapter-c1');
    expect(synapseDocIdFor(paraCtx)).toBe('paragraph-pa1');
    expect(parseSynapseDocId('chapter-c1')).toEqual({ type: 'chapter', id: 'c1' });
    expect(parseSynapseDocId('paragraph-pa1')).toEqual({ type: 'paragraph', id: 'pa1' });
  });

  it('refuse les identifiants inconnus ou vides', () => {
    expect(synapseDocIdFor(null)).toBe('');
    expect(parseSynapseDocId('exercise-e1')).toBeNull();
    expect(parseSynapseDocId('notion-')).toBeNull();
  });
});

describe('utilitaires', () => {
  it('donne l identifiant du granule courant quel que soit son type', () => {
    expect(contextGranuleId(resolveGranuleById(structure, 'paragraph', 'pa1', '')!.context)).toBe('pa1');
    expect(contextGranuleId(null)).toBeUndefined();
  });

  it('trouve le titre d un granule', () => {
    expect(findGranuleTitle(structure, 'chapter', 'c1')).toBe('Variables');
    expect(findGranuleTitle(structure, 'notion', 'n2')).toBe('Types');
    expect(findGranuleTitle(structure, 'part', 'absent')).toBe('');
  });

  it('liste toutes les notions à plat', () => {
    expect(flattenNotions(structure)).toEqual([
      { notion_id: 'n1', notion_name: 'Définition', para_name: 'Introduction', chapter_title: 'Variables', part_title: 'Les bases' },
      { notion_id: 'n2', notion_name: 'Types', para_name: 'Introduction', chapter_title: 'Variables', part_title: 'Les bases' },
    ]);
  });
});
