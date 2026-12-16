// extensions/CommentAnchorHighlight.ts — Module 8
// Surligne dans l'éditeur le passage d'un commentaire ancré (décoration, le document
// n'est pas modifié : rien n'est enregistré ni envoyé aux autres collaborateurs).

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { findAnchorRange, TextSegment } from '@/lib/anchorSearch';

export const commentAnchorKey = new PluginKey<DecorationSet>('comment-anchor-highlight');

type Meta = { range: { from: number; to: number } | null };

export const CommentAnchorHighlight = Extension.create({
  name: 'commentAnchorHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: commentAnchorKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old) {
            const meta = tr.getMeta(commentAnchorKey) as Meta | undefined;
            if (meta) {
              if (!meta.range) return DecorationSet.empty;
              return DecorationSet.create(tr.doc, [
                Decoration.inline(meta.range.from, meta.range.to, { class: 'comment-anchor-active' }),
              ]);
            }
            return old.map(tr.mapping, tr.doc);
          },
        },
        props: {
          decorations(state) {
            return commentAnchorKey.getState(state);
          },
          // Un clic dans le texte retire le surlignage
          handleClick(view) {
            if (commentAnchorKey.getState(view.state)?.find().length) {
              view.dispatch(view.state.tr.setMeta(commentAnchorKey, { range: null }));
            }
            return false;
          },
        },
      }),
    ];
  },
});

/** Segments de texte du document (blocs séparés par un espace, comme textBetween(…, ' ')). */
function docSegments(doc: any): TextSegment[] {
  const segments: TextSegment[] = [];
  doc.descendants((node: any, pos: number) => {
    if (node.isText) {
      segments.push({ text: node.text, pos });
    } else if (node.isBlock && segments.length) {
      segments.push({ text: ' ', pos: -1 });
    }
    return true;
  });
  return segments;
}

/**
 * Cherche le passage dans l'éditeur, le surligne et le fait défiler à l'écran.
 * Renvoie false si le passage est introuvable (texte modifié depuis le commentaire).
 */
export function focusCommentAnchor(editor: any, anchorText: string, hint?: number | null): boolean {
  if (!editor || editor.isDestroyed || !anchorText) return false;
  const { state, view } = editor;
  const range = findAnchorRange(docSegments(state.doc), anchorText, hint);
  if (!range) return false;

  view.dispatch(state.tr.setMeta(commentAnchorKey, { range }));

  try {
    const { node } = view.domAtPos(range.from);
    const el = (node.nodeType === 3 ? node.parentElement : node) as HTMLElement | null;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch {
    /* position hors écran : ignore */
  }
  return true;
}

export function clearCommentAnchor(editor: any) {
  if (!editor || editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(commentAnchorKey, { range: null }));
}
