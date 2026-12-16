"use client";

import React from 'react';
import { AtSign, CheckCircle2, MapPin, MessageSquareReply, Quote, RotateCcw, Trash2 } from 'lucide-react';
import { AddCommentPayload, Comment } from '@/services/commentService';

/** Granule actuellement ouvert dans l'éditeur, auquel un commentaire peut être ancré. */
export interface CommentAnchor {
  type: 'part' | 'chapter' | 'paragraph' | 'notion';
  id: string;
  label: string;
}

/** Texte sélectionné dans l'éditeur (positions ProseMirror). */
export interface CommentSelection {
  text: string;
  from: number;
  to: number;
}

interface CommentsPanelProps {
  comments: Comment[];
  onAddComment: (payload: AddCommentPayload) => Promise<void>;
  onDeleteComment?: (commentId: string) => Promise<void>;
  onUpdateCommentStatus?: (commentId: string, status: 'OPEN' | 'RESOLVED') => Promise<void>;
  isFetching?: boolean;
  canComment?: boolean;
  /** Granule courant (ancrage par défaut des nouveaux commentaires). */
  anchor?: CommentAnchor | null;
  /** Lit la sélection courante de l'éditeur au moment de l'envoi. */
  getSelection?: () => CommentSelection | null;
  /** Ouvre le granule d'un commentaire ancré. */
  onOpenAnchor?: (comment: Comment) => void;
}

const GRANULE_LABELS: Record<CommentAnchor['type'], string> = {
  part: 'Partie',
  chapter: 'Chapitre',
  paragraph: 'Paragraphe',
  notion: 'Notion',
};

const MENTION_REGEX = /@([^\s@]+@[^\s@]+\.[^\s@,;:!?)]+)/g;

/** Extrait les adresses mentionnées sous la forme « @prenom.nom@ecole.fr ». */
export function extractMentions(content: string): string[] {
  const found = new Set<string>();
  for (const match of content.matchAll(MENTION_REGEX)) {
    found.add(match[1].toLowerCase().replace(/[.]+$/, ''));
  }
  return [...found].slice(0, 20);
}

/** Affiche le texte avec les mentions mises en évidence. */
function renderWithMentions(content: string) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of content.matchAll(MENTION_REGEX)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(content.slice(last, index));
    parts.push(
      <span key={index} className="font-semibold text-[#99334C] bg-[#99334C]/10 rounded px-0.5">
        {match[0]}
      </span>
    );
    last = index + match[0].length;
  }
  if (last < content.length) parts.push(content.slice(last));
  return parts;
}

const CommentsPanel: React.FC<CommentsPanelProps> = ({
  comments,
  onAddComment,
  onDeleteComment,
  onUpdateCommentStatus,
  isFetching,
  canComment = true,
  anchor = null,
  getSelection,
  onOpenAnchor,
}) => {
  const [newComment, setNewComment] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [replyTarget, setReplyTarget] = React.useState<string | null>(null);
  const [replyText, setReplyText] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'open' | 'resolved'>('all');
  const [onlyCurrentGranule, setOnlyCurrentGranule] = React.useState(false);
  const [anchorToGranule, setAnchorToGranule] = React.useState(true);
  const [quoteSelection, setQuoteSelection] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async () => {
    if (!newComment.trim() || isSubmitting) return;
    const content = newComment.trim();
    const payload: AddCommentPayload = { content };

    const mentions = extractMentions(content);
    if (mentions.length) payload.mentions = mentions;

    if (anchor && anchorToGranule) {
      payload.granule_type = anchor.type;
      payload.granule_id = anchor.id;
      const selection = quoteSelection ? getSelection?.() : null;
      if (selection && selection.text.trim()) {
        payload.anchor_text = selection.text.trim().slice(0, 500);
        payload.anchor_start = selection.from;
        payload.anchor_end = selection.to;
      }
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onAddComment(payload);
      setNewComment('');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'ajouter le commentaire");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!onDeleteComment || deletingId) return;
    try {
      setDeletingId(commentId);
      await onDeleteComment(commentId);
    } catch (err) {
      console.error("Erreur suppression commentaire:", err);
      setError("Suppression impossible (seul l'auteur ou le propriétaire peut supprimer).");
    } finally {
      setDeletingId(null);
    }
  };

  const handleReply = async (parent: Comment) => {
    if (!replyText.trim() || isSubmitting) return;
    const content = replyText.trim();
    const mentions = extractMentions(content);
    try {
      setIsSubmitting(true);
      setError(null);
      await onAddComment({
        content,
        parent_comment_id: parent.comment_id,
        // Une réponse reste ancrée au même granule que son fil
        ...(parent.granule_type && parent.granule_id
          ? { granule_type: parent.granule_type, granule_id: parent.granule_id }
          : {}),
        ...(mentions.length ? { mentions } : {}),
      });
      setReplyText('');
      setReplyTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer la réponse");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (commentId: string, status: 'OPEN' | 'RESOLVED') => {
    if (!onUpdateCommentStatus) return;
    try {
      setUpdatingId(commentId);
      await onUpdateCommentStatus(commentId, status === 'OPEN' ? 'RESOLVED' : 'OPEN');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mise à jour impossible');
    } finally {
      setUpdatingId(null);
    }
  };

  const displayedComments = comments.filter((comment) => {
    if (statusFilter === 'open' && comment.status !== 'OPEN') return false;
    if (statusFilter === 'resolved' && comment.status !== 'RESOLVED') return false;
    if (onlyCurrentGranule) {
      if (!anchor) return false;
      return comment.granule_type === anchor.type && comment.granule_id === anchor.id;
    }
    return true;
  });

  const openCount = comments.filter((c) => c.status === 'OPEN').length;

  const renderComment = (comment: Comment, isReply = false) => (
    <div
      key={comment.comment_id}
      className={`p-4 rounded-xl border shadow-sm transition-colors group ${
        comment.status === 'RESOLVED' && !isReply ? 'bg-gray-50/60 border-gray-100 opacity-80' : 'bg-gray-50 border-gray-100 hover:border-gray-200'
      } ${isReply ? 'ml-6 mt-3' : ''}`}
    >
      <div className="flex justify-between items-start mb-2 gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-[#99334C]">
            {comment.author?.firstname} {comment.author?.lastname}
          </span>
          {!isReply && (
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${comment.status === 'RESOLVED' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
              {comment.status === 'RESOLVED' ? 'Résolu' : 'Ouvert'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] text-gray-400">
            {new Date(comment.created_at).toLocaleDateString()}
          </span>
          {!isReply && onUpdateCommentStatus && canComment && (
            <button
              onClick={() => handleToggleStatus(comment.comment_id, comment.status)}
              disabled={updatingId === comment.comment_id}
              className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-green-600 transition-all disabled:opacity-30"
              title={comment.status === 'OPEN' ? 'Marquer résolu' : 'Réouvrir'}
            >
              {updatingId === comment.comment_id ? (
                <div className="w-3 h-3 border border-gray-400 border-t-transparent rounded-full animate-spin" />
              ) : comment.status === 'OPEN' ? (
                <CheckCircle2 size={14} />
              ) : (
                <RotateCcw size={14} />
              )}
            </button>
          )}
          {onDeleteComment && canComment && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(comment.comment_id);
              }}
              disabled={deletingId === comment.comment_id}
              className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-600 transition-all disabled:opacity-30"
              title="Supprimer"
            >
              {deletingId === comment.comment_id ? (
                <div className="w-3 h-3 border border-gray-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Trash2 size={14} />
              )}
            </button>
          )}
        </div>
      </div>

      {!isReply && comment.granule_type && (
        <button
          type="button"
          onClick={() => onOpenAnchor?.(comment)}
          disabled={!onOpenAnchor}
          className="mb-2 inline-flex items-center gap-1 text-[10px] font-semibold text-gray-500 hover:text-[#99334C] disabled:hover:text-gray-500"
          title={onOpenAnchor ? 'Aller au granule commenté' : undefined}
        >
          <MapPin size={10} />
          {GRANULE_LABELS[comment.granule_type]}
          {anchor && comment.granule_id === anchor.id ? ' (ouvert)' : ''}
        </button>
      )}
      {!isReply && comment.anchor_text && (
        <button
          type="button"
          onClick={() => onOpenAnchor?.(comment)}
          disabled={!onOpenAnchor}
          title={onOpenAnchor ? 'Afficher le passage commenté dans le texte' : undefined}
          className="mb-2 block w-full text-left border-l-2 border-[#99334C]/40 pl-2 text-xs italic text-gray-500 line-clamp-3 rounded-r hover:bg-amber-50 hover:border-amber-400 hover:text-gray-700 disabled:hover:bg-transparent transition-colors"
        >
          « {comment.anchor_text} »
        </button>
      )}

      <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
        {renderWithMentions(comment.content)}
      </p>

      {!isReply && canComment && (
        <div className="mt-2">
          <button
            onClick={() => setReplyTarget((prev) => (prev === comment.comment_id ? null : comment.comment_id))}
            className="text-xs inline-flex items-center gap-1 text-gray-500 hover:text-[#99334C]"
          >
            <MessageSquareReply size={12} />
            Répondre{comment.replies?.length ? ` (${comment.replies.length})` : ''}
          </button>
        </div>
      )}
      {!isReply && replyTarget === comment.comment_id && (
        <div className="mt-3 space-y-2">
          <textarea
            className="w-full p-3 border border-gray-200 rounded-xl resize-none text-gray-900 text-sm focus:ring-2 focus:ring-[#99334C] focus:border-transparent outline-none transition-all placeholder-gray-400"
            rows={2}
            placeholder="Répondre à ce commentaire..."
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleReply(comment);
            }}
          />
          <button
            onClick={() => handleReply(comment)}
            disabled={!replyText.trim() || isSubmitting}
            className="px-3 py-1.5 text-xs text-white rounded-lg bg-[#99334C] disabled:opacity-50"
          >
            Répondre
          </button>
        </div>
      )}
      {(comment.replies ?? []).map((reply) => renderComment(reply, true))}
    </div>
  );

  const filterButton = (value: 'all' | 'open' | 'resolved', label: string) => (
    <button
      onClick={() => setStatusFilter(value)}
      className={`text-xs px-2 py-1 rounded-full ${statusFilter === value ? 'bg-[#99334C] text-white' : 'bg-gray-100 text-gray-600'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col h-full gap-5">
      <div className="flex items-center gap-2 flex-wrap">
        {filterButton('all', 'Tous')}
        {filterButton('open', `Ouverts${openCount ? ` (${openCount})` : ''}`)}
        {filterButton('resolved', 'Résolus')}
        {anchor && (
          <label className="ml-auto inline-flex items-center gap-1 text-xs text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyCurrentGranule}
              onChange={(e) => setOnlyCurrentGranule(e.target.checked)}
              className="accent-[#99334C]"
            />
            Ce granule
          </label>
        )}
      </div>

      <div className="flex flex-col gap-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
        {isFetching && displayedComments.length === 0 ? (
          <p className="text-sm text-gray-500 italic">Chargement des commentaires...</p>
        ) : displayedComments.length === 0 ? (
          <p className="text-sm text-gray-600">Aucun commentaire pour le moment</p>
        ) : (
          displayedComments.map((comment) => renderComment(comment))
        )}
      </div>

      {error && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
      )}

      {canComment ? (
        <div className="border-t border-gray-100 pt-5 space-y-3">
          {anchor && (
            <div className="space-y-1.5 text-xs text-gray-600">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={anchorToGranule}
                  onChange={(e) => setAnchorToGranule(e.target.checked)}
                  className="accent-[#99334C]"
                />
                <MapPin size={12} />
                Ancrer à : <span className="font-semibold truncate">{GRANULE_LABELS[anchor.type]} « {anchor.label} »</span>
              </label>
              {anchorToGranule && getSelection && (
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quoteSelection}
                    onChange={(e) => setQuoteSelection(e.target.checked)}
                    className="accent-[#99334C]"
                  />
                  <Quote size={12} />
                  Citer le texte sélectionné dans l&apos;éditeur
                </label>
              )}
            </div>
          )}
          <textarea
            className="w-full p-4 border border-gray-200 rounded-xl resize-none text-gray-900 text-sm focus:ring-2 focus:ring-[#99334C] focus:border-transparent outline-none transition-all placeholder-gray-400"
            rows={4}
            placeholder="Ajouter un commentaire... (@email pour mentionner)"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmit();
            }}
          />
          <p className="flex items-center gap-1 text-[10px] text-gray-400">
            <AtSign size={10} /> Mentionnez un collaborateur avec @son.email@domaine.fr — il sera notifié.
          </p>
          <button
            onClick={handleSubmit}
            disabled={!newComment.trim() || isSubmitting}
            className="px-6 py-3 text-white rounded-xl w-full font-bold hover:opacity-90 disabled:opacity-50 transition-all shadow-md active:scale-95 flex justify-center items-center gap-2"
            style={{ backgroundColor: '#99334C' }}
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Envoi...
              </>
            ) : (
              'Ajouter un commentaire'
            )}
          </button>
        </div>
      ) : (
        <p className="border-t border-gray-100 pt-4 text-xs text-gray-500 italic">
          Vous êtes lecteur de ce projet : vous pouvez consulter les commentaires mais pas en ajouter.
        </p>
      )}
    </div>
  );
};

export default CommentsPanel;
