import { describe, it, expect } from 'vitest';
import { countWords, computeCourseStats } from '@/components/Editor/Panels/InfoPanel';

describe('InfoPanel : statistiques', () => {
  it('countWords ignore les balises et la ponctuation', () => {
    expect(countWords('<p>Une variable <b>stocke</b> une valeur.</p>')).toBe(5);
    expect(countWords("<p>Qu'est-ce qu’une variable ?</p>")).toBe(3);
    expect(countWords('<p>x = 42 ; y = 3,5</p>')).toBe(5);
    expect(countWords('<p> — ! </p>')).toBe(0);
    expect(countWords('')).toBe(0);
    expect(countWords(undefined)).toBe(0);
  });

  it('computeCourseStats compte granules et mots de tout le cours', () => {
    const structure = [
      {
        part_intro: '<p>Intro de partie</p>',
        chapters: [
          {
            chapter_intro: '<p>Deux mots</p>',
            paragraphs: [
              {
                para_intro: '',
                notions: [
                  { notion_content: '<p>Une notion</p>' },
                  { notion_content: '<h1>Titre</h1><p>et texte</p>' },
                ],
              },
              { notions: [] },
            ],
          },
        ],
      },
      { chapters: [] },
    ];
    expect(computeCourseStats(structure)).toEqual({ parts: 2, chapters: 1, paragraphs: 2, notions: 2, words: 3 + 2 + 2 + 3 });
    expect(computeCourseStats([])).toEqual({ parts: 0, chapters: 0, paragraphs: 0, notions: 0, words: 0 });
  });
});
