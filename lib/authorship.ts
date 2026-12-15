/**
 * Module 8 — « Qui a fait quoi » : attribution de chaque mot d'une notion à son auteur.
 *
 * Principe : on part du texte le plus ancien connu (attribué à l'auteur d'origine),
 * puis on rejoue les modifications enregistrées dans l'ordre chronologique.
 * À chaque étape, les mots conservés gardent leur auteur et les mots ajoutés
 * sont attribués à l'auteur de la modification.
 */

export const BLOCK_BREAK = '\n';

export interface AuthorInfo {
  user_id: string;
  firstname: string;
  lastname: string;
  profile_picture?: string | null;
}

export interface AuthorshipRevision {
  id: string;
  content_before: string;
  content_after: string;
  created_at: string;
  author: AuthorInfo;
}

export interface AttributedToken {
  text: string;
  /** user_id de l'auteur, ou ORIGIN_ID si inconnu. */
  authorId: string;
  /** Date d'ajout (ISO), absente pour le texte d'origine. */
  at?: string;
}

export interface AuthorStat {
  author: AuthorInfo;
  words: number;
  percent: number;
  lastAt?: string;
}

export interface AuthorshipResult {
  tokens: AttributedToken[];
  authors: Map<string, AuthorInfo>;
  stats: AuthorStat[];
}

export const ORIGIN_ID = '__origin__';

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
};

/** HTML → mots, avec un jeton BLOCK_BREAK entre les blocs (paragraphes, titres, éléments de liste…). */
export function htmlToTokens(html: string | null | undefined): string[] {
  if (!html) return [];
  const text = html
    .replace(/<\/(p|h[1-6]|li|div|blockquote|pre|tr)>|<br\s*\/?>/gi, ` ${BLOCK_BREAK} `)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[#a-z0-9]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? ' ');
  const tokens: string[] = [];
  for (const raw of text.split(/[ \t\r\f\v]+/)) {
    if (!raw) continue;
    for (const part of raw.split(/(\n)/)) {
      if (!part) continue;
      if (part === BLOCK_BREAK) {
        if (tokens.length > 0 && tokens[tokens.length - 1] !== BLOCK_BREAK) tokens.push(BLOCK_BREAK);
      } else {
        tokens.push(part);
      }
    }
  }
  while (tokens.length && tokens[tokens.length - 1] === BLOCK_BREAK) tokens.pop();
  return tokens;
}

const MAX_CELLS = 4_000_000;

/**
 * Pour chaque jeton de `b`, l'index du jeton identique conservé dans `a` (ou -1 s'il est nouveau).
 * Préfixe/suffixe communs retirés, puis plus longue sous-séquence commune sur le reste.
 */
export function matchTokens(a: string[], b: string[]): number[] {
  const result = new Array<number>(b.length).fill(-1);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    result[start] = start;
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
    result[endB] = endA;
  }
  const m = endA - start;
  const n = endB - start;
  if (m === 0 || n === 0 || m * n > MAX_CELLS) return result;

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[start + i] === b[start + j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[start + i] === b[start + j]) {
      result[start + j] = start + i;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return result;
}

/**
 * Rejoue l'historique d'une notion et attribue chaque mot du texte final.
 * @param revisions modifications, dans n'importe quel ordre (triées ici du plus ancien au plus récent)
 * @param creator auteur d'origine de la notion (texte antérieur à l'historique conservé)
 * @param currentHtml contenu actuel ; s'il diffère de la dernière modification enregistrée,
 *        les mots en plus restent attribués à l'auteur d'origine faute de mieux
 */
export function computeAuthorship(
  revisions: AuthorshipRevision[],
  creator?: AuthorInfo | null,
  currentHtml?: string | null
): AuthorshipResult {
  const ordered = [...revisions].sort((x, y) => new Date(x.created_at).getTime() - new Date(y.created_at).getTime());
  const authors = new Map<string, AuthorInfo>();
  const originId = creator?.user_id ?? ORIGIN_ID;
  authors.set(originId, creator ?? { user_id: ORIGIN_ID, firstname: 'Contenu', lastname: "d'origine" });

  const baseline = ordered.length > 0 ? ordered[0].content_before : currentHtml ?? '';
  let current: AttributedToken[] = htmlToTokens(baseline).map((text) => ({ text, authorId: originId }));

  const step = (html: string, authorId: string, at?: string) => {
    const next = htmlToTokens(html);
    const match = matchTokens(current.map((t) => t.text), next);
    current = next.map((text, idx) => (match[idx] >= 0 ? current[match[idx]] : { text, authorId, at }));
  };

  for (const rev of ordered) {
    authors.set(rev.author.user_id, rev.author);
    step(rev.content_after, rev.author.user_id, rev.created_at);
  }
  if (ordered.length > 0 && currentHtml != null && currentHtml !== ordered[ordered.length - 1].content_after) {
    step(currentHtml, originId);
  }

  const counts = new Map<string, { words: number; lastAt?: string }>();
  for (const t of current) {
    if (t.text === BLOCK_BREAK) continue;
    const c = counts.get(t.authorId) ?? { words: 0 };
    c.words++;
    if (t.at && (!c.lastAt || t.at > c.lastAt)) c.lastAt = t.at;
    counts.set(t.authorId, c);
  }
  const total = [...counts.values()].reduce((s, c) => s + c.words, 0) || 1;
  const stats: AuthorStat[] = [...counts.entries()]
    .map(([id, c]) => ({ author: authors.get(id)!, words: c.words, percent: Math.round((c.words / total) * 100), lastAt: c.lastAt }))
    .sort((x, y) => y.words - x.words);

  return { tokens: current, authors, stats };
}

/** Couleurs de surlignage par auteur (classes Tailwind écrites en entier pour la compilation). */
export const AUTHOR_COLORS = [
  { highlight: 'bg-sky-200/80 dark:bg-sky-500/30', dot: 'bg-sky-500', ring: 'ring-sky-400', strike: 'decoration-sky-600 text-sky-800 dark:text-sky-300' },
  { highlight: 'bg-amber-200/80 dark:bg-amber-500/30', dot: 'bg-amber-500', ring: 'ring-amber-400', strike: 'decoration-amber-600 text-amber-800 dark:text-amber-300' },
  { highlight: 'bg-emerald-200/80 dark:bg-emerald-500/30', dot: 'bg-emerald-500', ring: 'ring-emerald-400', strike: 'decoration-emerald-600 text-emerald-800 dark:text-emerald-300' },
  { highlight: 'bg-rose-200/80 dark:bg-rose-500/30', dot: 'bg-rose-500', ring: 'ring-rose-400', strike: 'decoration-rose-600 text-rose-800 dark:text-rose-300' },
  { highlight: 'bg-violet-200/80 dark:bg-violet-500/30', dot: 'bg-violet-500', ring: 'ring-violet-400', strike: 'decoration-violet-600 text-violet-800 dark:text-violet-300' },
  { highlight: 'bg-lime-200/80 dark:bg-lime-500/30', dot: 'bg-lime-500', ring: 'ring-lime-400', strike: 'decoration-lime-600 text-lime-800 dark:text-lime-300' },
  { highlight: 'bg-orange-200/80 dark:bg-orange-500/30', dot: 'bg-orange-500', ring: 'ring-orange-400', strike: 'decoration-orange-600 text-orange-800 dark:text-orange-300' },
  { highlight: 'bg-teal-200/80 dark:bg-teal-500/30', dot: 'bg-teal-500', ring: 'ring-teal-400', strike: 'decoration-teal-600 text-teal-800 dark:text-teal-300' },
] as const;

/** Couleur stable d'un auteur, dans l'ordre d'apparition des statistiques. */
export function colorIndexFor(stats: AuthorStat[], authorId: string): number {
  const idx = stats.findIndex((s) => s.author.user_id === authorId);
  return (idx < 0 ? 0 : idx) % AUTHOR_COLORS.length;
}

// ── Comparaison de deux versions, attribuée par auteur ─────────────────────

export const UNKNOWN_ID = '__unknown__';

export interface DiffToken {
  text: string;
  status: 'kept' | 'added' | 'removed';
  addedBy?: string;
  addedAt?: string;
  removedBy?: string;
  removedAt?: string;
}

export interface AuthorChangeStat {
  author: AuthorInfo;
  added: number;
  removed: number;
}

export interface AttributedDiff {
  tokens: DiffToken[];
  authors: Map<string, AuthorInfo>;
  stats: AuthorChangeStat[];
}

/**
 * Différence entre deux états d'une notion, où chaque mot ajouté ou retiré est attribué
 * à la personne qui l'a fait, en rejouant les modifications enregistrées entre les deux.
 * Un mot ajouté puis retiré entre les deux versions n'apparaît pas (il n'existe dans aucune).
 * Ce que l'historique n'explique pas (restauration, import…) est attribué à UNKNOWN_ID.
 */
export function computeAttributedDiff(
  beforeHtml: string,
  afterHtml: string,
  revisions: AuthorshipRevision[]
): AttributedDiff {
  const ordered = [...revisions].sort((x, y) => new Date(x.created_at).getTime() - new Date(y.created_at).getTime());
  const authors = new Map<string, AuthorInfo>();
  authors.set(UNKNOWN_ID, { user_id: UNKNOWN_ID, firstname: 'Auteur', lastname: 'inconnu' });

  let seq: DiffToken[] = htmlToTokens(beforeHtml).map((text) => ({ text, status: 'kept' as const }));

  const step = (html: string, authorId: string, at?: string) => {
    const liveIdx: number[] = [];
    seq.forEach((t, i) => { if (t.status !== 'removed') liveIdx.push(i); });
    const next = htmlToTokens(html);
    const match = matchTokens(liveIdx.map((i) => seq[i].text), next);

    const out: DiffToken[] = [];
    let p = 0;
    const flushUntil = (end: number) => {
      while (p < end) {
        const t = seq[p++];
        if (t.status === 'removed') out.push(t);
        else if (t.status === 'kept') out.push({ ...t, status: 'removed', removedBy: authorId, removedAt: at });
        // t.status === 'added' et non conservé : ajouté puis retiré entre les deux versions → disparaît
      }
    };
    let pending: DiffToken[] = [];
    next.forEach((text, j) => {
      if (match[j] < 0) {
        pending.push({ text, status: 'added', addedBy: authorId, addedAt: at });
      } else {
        const s = liveIdx[match[j]];
        flushUntil(s);
        out.push(...pending, seq[s]);
        pending = [];
        p = s + 1;
      }
    });
    flushUntil(seq.length);
    out.push(...pending);
    seq = out;
  };

  for (const rev of ordered) {
    authors.set(rev.author.user_id, rev.author);
    step(rev.content_after, rev.author.user_id, rev.created_at);
  }
  // Recaler sur l'état réel de la version la plus récente
  const live = seq.filter((t) => t.status !== 'removed').map((t) => t.text);
  const target = htmlToTokens(afterHtml);
  if (live.length !== target.length || live.some((t, i) => t !== target[i])) step(afterHtml, UNKNOWN_ID);

  const counts = new Map<string, { added: number; removed: number }>();
  for (const t of seq) {
    if (t.text === BLOCK_BREAK) continue;
    const id = t.status === 'added' ? t.addedBy : t.status === 'removed' ? t.removedBy : undefined;
    if (!id) continue;
    const c = counts.get(id) ?? { added: 0, removed: 0 };
    if (t.status === 'added') c.added++; else c.removed++;
    counts.set(id, c);
  }
  const stats = [...counts.entries()]
    .map(([id, c]) => ({ author: authors.get(id)!, ...c }))
    .sort((x, y) => y.added + y.removed - (x.added + x.removed));

  return { tokens: seq, authors, stats };
}
