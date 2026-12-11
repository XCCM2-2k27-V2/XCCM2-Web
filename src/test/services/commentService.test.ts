import { describe, it, expect, vi, beforeEach } from 'vitest';
import { commentService } from '@/services/commentService';

const mockFetch = vi.fn();
global.fetch = mockFetch;

function setCookie(token: string) {
  Object.defineProperty(document, 'cookie', {
    writable: true,
    value: token ? `auth_token=${token}` : '',
  });
}

function makeRes(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  vi.clearAllMocks();
  setCookie('tok-xyz');
});

describe('commentService.getComments', () => {
  const comments = [
    { comment_id: 'c1', content: 'Super', created_at: '2026-01-01', author_id: 'u1', author: { user_id: 'u1', firstname: 'Jean', lastname: 'Dupont', email: 'j@d.com' } }
  ];

  it('retourne les commentaires', async () => {
    mockFetch.mockReturnValue(makeRes({ data: { comments, role: 'EDITOR' } }));
    const result = await commentService.getComments('mon-projet');
    expect(result).toEqual({ comments, role: 'EDITOR' });
  });

  it('ajoute les filtres statut et granule dans la query', async () => {
    mockFetch.mockReturnValue(makeRes({ data: { comments: [] } }));
    await commentService.getComments('p', { status: 'open', granule_type: 'notion', granule_id: 'n1' });
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('status=open');
    expect(url).toContain('granule_type=notion');
    expect(url).toContain('granule_id=n1');
  });

  it('encode le nom de projet dans l URL', async () => {
    mockFetch.mockReturnValue(makeRes({ data: { comments: [] } }));
    await commentService.getComments('projet test');
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('projet%20test');
    expect(url).toContain('/comments');
  });

  it('inclut Authorization header', async () => {
    mockFetch.mockReturnValue(makeRes({ data: { comments: [] } }));
    await commentService.getComments('p');
    const headers = mockFetch.mock.calls[0][1].headers;
    expect(headers['Authorization']).toBe('Bearer tok-xyz');
  });

  it('lève "Non authentifié" si pas de token', async () => {
    setCookie('');
    await expect(commentService.getComments('p')).rejects.toThrow('Non authentifié');
  });

  it('lève une erreur si response not ok', async () => {
    mockFetch.mockReturnValue(makeRes({}, 500));
    await expect(commentService.getComments('p')).rejects.toThrow('Erreur récupération commentaires');
  });
});

describe('commentService.addComment', () => {
  it('retourne le commentaire créé', async () => {
    const comment = { comment_id: 'c2', content: 'Nouveau', created_at: '2026-01-02', author_id: 'u2', author: { user_id: 'u2', firstname: 'A', lastname: 'B', email: 'a@b.com' } };
    mockFetch.mockReturnValue(makeRes({ data: { comment } }));
    const result = await commentService.addComment('mon-projet', { content: 'Nouveau' });
    expect(result).toEqual(comment);
  });

  it('envoie POST avec content dans le body', async () => {
    mockFetch.mockReturnValue(makeRes({ data: { comment: {} } }));
    await commentService.addComment('p', { content: 'Hello world', granule_type: 'notion', granule_id: 'n1' });
    const [, opts] = mockFetch.mock.calls[0];
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ content: 'Hello world', granule_type: 'notion', granule_id: 'n1' });
  });

  it('lève "Non authentifié" si pas de token', async () => {
    setCookie('');
    await expect(commentService.addComment('p', { content: 'x' })).rejects.toThrow('Non authentifié');
  });

  it('lève une erreur si response not ok', async () => {
    mockFetch.mockReturnValue(makeRes({}, 500));
    await expect(commentService.addComment('p', { content: 'x' })).rejects.toThrow('Erreur ajout commentaire');
  });
});

describe('commentService.updateComment', () => {
  it('envoie PATCH avec le statut', async () => {
    const comment = { comment_id: 'c1', status: 'RESOLVED' };
    mockFetch.mockReturnValue(makeRes({ data: { comment } }));
    const result = await commentService.updateComment('p', 'c1', { status: 'RESOLVED' });
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toContain('/comments/c1');
    expect(opts.method).toBe('PATCH');
    expect(JSON.parse(opts.body)).toEqual({ status: 'RESOLVED' });
    expect(result).toEqual(comment);
  });

  it('lève une erreur si response not ok', async () => {
    mockFetch.mockReturnValue(makeRes({}, 403));
    await expect(commentService.updateComment('p', 'c1', { status: 'OPEN' })).rejects.toThrow('Erreur mise à jour commentaire');
  });
});

describe('commentService.deleteComment', () => {
  it('se résout sans valeur si ok', async () => {
    mockFetch.mockReturnValue(makeRes(null));
    await expect(commentService.deleteComment('p', 'c1')).resolves.toBeUndefined();
  });

  it('envoie DELETE /api/projects/:name/comments/:id', async () => {
    mockFetch.mockReturnValue(makeRes(null));
    await commentService.deleteComment('mon-projet', 'cid-99');
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('/comments/cid-99');
    expect(mockFetch.mock.calls[0][1].method).toBe('DELETE');
  });

  it('lève "Non authentifié" si pas de token', async () => {
    setCookie('');
    await expect(commentService.deleteComment('p', 'c1')).rejects.toThrow('Non authentifié');
  });

  it('lève une erreur si response not ok', async () => {
    mockFetch.mockReturnValue(makeRes({}, 500));
    await expect(commentService.deleteComment('p', 'c1')).rejects.toThrow('Erreur suppression commentaire');
  });
});
