import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, Loader2, Unlink } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { countMentionSources, mentionSourceLabel, type MentionSource } from '@/lib/notionMentions';

interface DeleteModalProps {
    config: {
        isOpen: boolean;
        isDeleting: boolean;
        type: string;
        id: string;
        title: string;
        /** Textes qui mentionnent l'élément supprimé : leurs mentions seront rompues. */
        brokenMentions: MentionSource[];
    };
    onClose: () => void;
    onConfirm: () => void;
}

const MENTIONED_ELEMENT: Record<string, string> = {
    notion: 'cette notion',
    paragraph: 'une notion de ce paragraphe',
    chapter: 'une notion de ce chapitre',
    part: 'une notion de cette partie',
};

const DeleteModal: React.FC<DeleteModalProps> = ({ config, onClose, onConfirm }) => {
    const trapRef = useFocusTrap(config.isOpen);
    const sources = config.brokenMentions;

    return (
        <AnimatePresence>
            {config.isOpen && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        aria-hidden="true"
                    />
                    <motion.div
                        ref={trapRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-modal-title"
                        aria-describedby="delete-modal-description"
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="relative bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
                    >
                        <div className="p-6">
                            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4" aria-hidden="true">
                                <Trash2 className="text-red-600" size={24} />
                            </div>
                            <h3 id="delete-modal-title" className="text-xl font-bold text-gray-900 mb-2">Confirmer la suppression</h3>
                            <div id="delete-modal-description" className="mb-6">
                                <p className="text-gray-600">
                                    Êtes-vous sûr de vouloir supprimer <strong>{config.title}</strong> ?
                                    {config.type !== 'notion' && " Tous les éléments enfants seront également supprimés."}
                                </p>
                                <p className="mt-2 text-sm text-gray-500">
                                    Vous pourrez annuler avec Ctrl+Z (hors du texte) tant que cette page reste ouverte.
                                </p>

                                {sources.length > 0 && (
                                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                        <p className="flex items-center gap-2 font-semibold">
                                            <Unlink size={16} aria-hidden="true" className="shrink-0" />
                                            {countMentionSources(sources)} mentionne{sources.length > 1 ? 'nt' : ''} {MENTIONED_ELEMENT[config.type] ?? 'cet élément'}
                                        </p>
                                        <ul className="mt-2 max-h-28 list-disc overflow-y-auto pl-9">
                                            {sources.map(source => <li key={source.id}>{mentionSourceLabel(source)}</li>)}
                                        </ul>
                                        <p className="mt-2 text-amber-800">
                                            Ces mentions apparaîtront barrées aux lecteurs jusqu’à ce que vous les retiriez.
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="flex gap-3">
                                <button
                                    disabled={config.isDeleting}
                                    onClick={onClose}
                                    className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-xl transition-colors disabled:opacity-50"
                                >
                                    Annuler
                                </button>
                                <button
                                    disabled={config.isDeleting}
                                    onClick={onConfirm}
                                    className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition-colors shadow-lg shadow-red-200 flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {config.isDeleting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                            Suppression...
                                        </>
                                    ) : (
                                        "Supprimer"
                                    )}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default DeleteModal;
