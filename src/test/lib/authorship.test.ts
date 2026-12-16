import { describe, it, expect } from 'vitest';
import {
  BLOCK_BREAK,
  ORIGIN_ID,
  computeAuthorship,
  htmlToTokens,
  matchTokens,
  type AuthorInfo,
  type AuthorshipRevision,
  computeAttributedDiff,
  UNKNOWN_ID,
} from '@/lib/authorship';

const jean: AuthorInfo = { user_id: 'u-jean', firstname: 'Jean', lastname: 'Dupont' };
const marie: AuthorInfo = { user_id: 'u-marie', firstname: 'Marie', lastname: 'Kamga' };
const paul: AuthorInfo = { user_id: 'u-paul', firstname: 'Paul', lastname: 'Nana' };

const rev = (id: string, before: string, after: string, author: AuthorInfo, at: string): AuthorshipRevision => ({
  id,
  content_before: before,
  content_after: after,
  author,
  created_at: at,
});

describe('htmlToTokens', () => {
  it('découpe en mots, sépare les blocs et décode les entités', () => {
    expect(htmlToTokens('<p>Un <strong>algo</strong>&nbsp;fini</p><p>Deux</p>')).toEqual(['Un', 'algo', 'fini', BLOCK_BREAK, 'Deux']);
  });

  it('renvoie une liste vide pour un contenu vide', () => {
    expect(htmlToTokens('')).toEqual([]);
    expect(htmlToTokens(null)).toEqual([]);
  });
});

describe('matchTokens', () => {
  it('associe les mots conservés et marque les nouveaux à -1', () => {
    expect(matchTokens(['a', 'b', 'c'], ['a', 'x', 'c'])).toEqual([0, -1, 2]);
    expect(matchTokens(['a', 'b'], ['z', 'a', 'b', 'y'])).toEqual([-1, 0, 1, -1]);
  });
});

describe('computeAuthorship', () => {
  it("attribue le texte d'origine au créateur et les ajouts à leurs auteurs", () => {
    const revisions = [
      rev('r2', '<p>Un algorithme est fini.</p>', '<p>Un algorithme est fini et précis.</p>', paul, '2026-12-02T10:00:00Z'),
      rev('r1', '<p>Un algorithme.</p>', '<p>Un algorithme est fini.</p>', marie, '2026-12-01T10:00:00Z'),
    ];
    const { tokens, stats } = computeAuthorship(revisions, jean);
    const byWord = Object.fromEntries(tokens.map((t) => [t.text, t.authorId]));

    expect(byWord['Un']).toBe('u-jean');
    expect(byWord['est']).toBe('u-marie');
    expect(byWord['précis.']).toBe('u-paul');
    expect(stats.map((s) => s.author.firstname).sort()).toEqual(['Jean', 'Marie', 'Paul']);
    expect(stats.reduce((sum, s) => sum + s.words, 0)).toBe(tokens.length);
  });

  it("un mot supprimé puis réécrit est attribué à celui qui l'a réécrit", () => {
    const revisions = [
      rev('r1', '<p>Bonjour monde</p>', '<p>Bonjour</p>', marie, '2026-12-01T10:00:00Z'),
      rev('r2', '<p>Bonjour</p>', '<p>Bonjour monde</p>', paul, '2026-12-02T10:00:00Z'),
    ];
    const { tokens } = computeAuthorship(revisions, jean);
    expect(tokens.find((t) => t.text === 'monde')?.authorId).toBe('u-paul');
    expect(tokens.find((t) => t.text === 'monde')?.at).toBe('2026-12-02T10:00:00Z');
  });

  it("sans historique, tout le texte actuel revient à l'auteur d'origine", () => {
    const { tokens, stats } = computeAuthorship([], null, '<p>Texte actuel</p>');
    expect(tokens.every((t) => t.authorId === ORIGIN_ID)).toBe(true);
    expect(stats).toHaveLength(1);
    expect(stats[0].percent).toBe(100);
  });
});

describe('computeAttributedDiff', () => {
  const marie = { user_id: 'm', firstname: 'Marie', lastname: 'K' };
  const paul = { user_id: 'p', firstname: 'Paul', lastname: 'N' };
  const rev = (author: typeof marie, before: string, after: string, at: string) =>
    ({ id: at, author, content_before: before, content_after: after, created_at: at });

  it('attribue chaque ajout et chaque retrait à son auteur', () => {
    const d = computeAttributedDiff('<p>a b c</p>', '<p>a X c Y</p>', [
      rev(marie, '<p>a b c</p>', '<p>a c Y</p>', '2026-01-01T10:00:00Z'),
      rev(paul, '<p>a c Y</p>', '<p>a X c Y</p>', '2026-01-01T11:00:00Z'),
    ]);
    const view = d.tokens.map((t) => `${t.status[0]}:${t.text}:${t.addedBy ?? t.removedBy ?? ''}`);
    expect(view).toEqual(['k:a:', 'r:b:m', 'a:X:p', 'k:c:', 'a:Y:m']);
    expect(d.stats.find((s) => s.author.user_id === 'm')).toMatchObject({ added: 1, removed: 1 });
    expect(d.stats.find((s) => s.author.user_id === 'p')).toMatchObject({ added: 1, removed: 0 });
  });

  it("n'affiche pas un mot ajouté puis retiré entre les deux versions", () => {
    const d = computeAttributedDiff('<p>a</p>', '<p>a</p>', [
      rev(marie, '<p>a</p>', '<p>a temp</p>', '2026-01-01T10:00:00Z'),
      rev(paul, '<p>a temp</p>', '<p>a</p>', '2026-01-01T11:00:00Z'),
    ]);
    expect(d.tokens.map((t) => t.status)).toEqual(['kept']);
    expect(d.stats).toEqual([]);
  });

  it("attribue à « inconnu » ce que l'historique n'explique pas", () => {
    const d = computeAttributedDiff('<p>a</p>', '<p>a b</p>', []);
    expect(d.tokens[1]).toMatchObject({ text: 'b', status: 'added', addedBy: UNKNOWN_ID });
  });
});
