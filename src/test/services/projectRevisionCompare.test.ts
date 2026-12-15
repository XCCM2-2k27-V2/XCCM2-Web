import { describe, it, expect } from 'vitest';
import { compareStructures, SnapshotPart } from '@/services/projectRevisionService';

const tree = (ids: { part: string; notion: string }, content: string, title = 'Boucles'): SnapshotPart[] => [
  {
    part_id: ids.part, part_title: 'Partie 1', part_number: 1, part_intro: '',
    chapters: [{
      chapter_id: `${ids.part}-c`, chapter_title: 'Chapitre 1', chapter_number: 1, chapter_intro: '',
      paragraphs: [{
        para_id: `${ids.part}-p`, para_name: 'Para', para_number: 1, para_intro: '',
        notions: [{ notion_id: ids.notion, notion_name: title, notion_number: 1, notion_content: content }],
      }],
    }],
  },
];

describe('compareStructures', () => {
  it('détecte une notion modifiée (mêmes identifiants)', () => {
    const changes = compareStructures(tree({ part: 'a', notion: 'n1' }, '<p>v1</p>'), tree({ part: 'a', notion: 'n1' }, '<p>v2</p>'));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ status: 'modified', kind: 'notion', contentBefore: '<p>v1</p>', contentAfter: '<p>v2</p>' });
  });

  it('rapproche par chemin les granules recréés par une restauration', () => {
    const changes = compareStructures(tree({ part: 'a', notion: 'n1' }, '<p>v1</p>'), tree({ part: 'b', notion: 'n2' }, '<p>v1</p>'));
    expect(changes).toEqual([]);
  });

  it('signale ajout et suppression quand le chemin change aussi', () => {
    const changes = compareStructures(
      tree({ part: 'a', notion: 'n1' }, '<p>x</p>', 'Boucles'),
      tree({ part: 'b', notion: 'n2' }, '<p>x</p>', 'Tableaux')
    );
    expect(changes.map((c) => c.status).sort()).toEqual(['added', 'removed']);
  });
});
