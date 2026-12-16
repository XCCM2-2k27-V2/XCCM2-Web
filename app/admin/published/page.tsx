"use client";

import { PAGES, withQuery } from '@/lib/routes';
import React, { useEffect, useState } from 'react';
import {
    CheckCircle2,
    Search,
    RefreshCcw,
    Loader2,
    ExternalLink,
    Trash2,
    User,
    Calendar,
    Globe,
    FileText,
    Eye,
    Download
} from 'lucide-react';
import { documentService } from '@/services/documentService';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslations, useLocale } from 'next-intl';

import ConfirmationModal from '@/components/UI/ConfirmationModal';

export default function PublishedProjects() {
    const t = useTranslations('admin.published');
    const locale = useLocale();
    const { isAdmin, isLoading: authLoading } = useAuth();
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState('');
    const [documents, setDocuments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isActionInProgress, setIsActionInProgress] = useState<string | null>(null);
    const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; docId: string; docName: string } | null>(null);

    useEffect(() => {
        if (!authLoading) {
            if (!isAdmin) {
                toast.error(t('accessDenied'));
                router.push(PAGES.editHome);
                return;
            }
            fetchPublishedItems();
        }
    }, [authLoading, isAdmin, router]);

    const fetchPublishedItems = async () => {
        try {
            setLoading(true);
            const { documents: docs } = await documentService.getPublishedDocuments(1, 100);
            setDocuments(docs);
        } catch (error) {
            console.error('Erreur fetch published:', error);
            toast.error(t('loadError'));
        } finally {
            setLoading(false);
        }
    };

    const handleUnpublishClick = (docId: string, docName: string) => {
        setConfirmModal({
            isOpen: true,
            docId,
            docName
        });
    };

    const confirmUnpublish = async () => {
        if (!confirmModal?.docId) return;

        try {
            setIsActionInProgress(confirmModal.docId);
            await documentService.unpublishDocument(confirmModal.docId);
            toast.success(t('unpublished'));
            setDocuments(prev => prev.filter(d => d.doc_id !== confirmModal.docId));
        } catch (error) {
            toast.error(t('unpublishFailed'));
        } finally {
            setIsActionInProgress(null);
            setConfirmModal(null);
        }
    };

    const filteredDocs = documents.filter(doc =>
        doc.doc_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.author?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (authLoading || loading) {
        return (
            <div className="flex h-96 items-center justify-center">
                <Loader2 className="animate-spin text-[#99334C]" size={40} />
            </div>
        );
    }

    return (
        <div className="space-y-8 max-w-7xl mx-auto pb-20">
            {/* Header Section */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                <div className="space-y-1.5">
                    <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-3">
                        <Globe className="text-[#99334C]" size={26} aria-hidden="true" />
                        <span className="bg-clip-text text-transparent bg-gradient-to-r from-gray-900 to-gray-600">{t('title')}</span>
                    </h1>
                    <p className="text-[11px] text-gray-400 font-bold uppercase tracking-widest flex items-center gap-2">
                        <span aria-hidden="true" className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                        {t('subtitle')}
                    </p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#99334C] transition-colors" size={14} aria-hidden="true" />
                        <input
                            type="text"
                            placeholder={t('searchPlaceholder')}
                            aria-label={t('searchLabel')}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10 pr-4 py-3 bg-white border border-gray-100 rounded-2xl focus:ring-4 focus:ring-[#99334C]/5 outline-none w-80 text-sm shadow-sm transition-all text-gray-600 font-medium hover:border-gray-200"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={fetchPublishedItems}
                        aria-label={t('refresh')}
                        title={t('refresh')}
                        className="p-3 bg-white border border-gray-100 rounded-2xl hover:bg-gray-50 text-gray-400 hover:text-[#99334C] transition-all shadow-sm hover:shadow-md active:scale-95"
                    >
                        <RefreshCcw size={18} aria-hidden="true" />
                    </button>
                </div>
            </header>

            {/* Content Table */}
            <div className="bg-white rounded-[24px] border border-gray-100 shadow-xl shadow-gray-200/20 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-gray-50/20 border-b border-gray-50">
                                <th scope="col" className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('columns.snapshot')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('columns.author')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('columns.status')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('columns.impact')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest text-right">{t('columns.control')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-gray-600">
                            <AnimatePresence mode="popLayout">
                                {filteredDocs.map((doc) => (
                                    <motion.tr
                                        layout
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0, scale: 0.95 }}
                                        key={doc.doc_id}
                                        className="hover:bg-gray-50/40 transition-all duration-300 group"
                                    >
                                        <td className="px-8 py-5">
                                            <div className="flex items-center gap-5 min-w-[300px]">
                                                <div className="w-14 h-14 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shadow-inner group-hover:border-[#99334C]/30 transition-all duration-500 shrink-0">
                                                    {doc.cover_image ? (
                                                        <img src={`${process.env.NEXT_PUBLIC_API_URL}${doc.cover_image}`} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                                                    ) : (
                                                        <FileText size={24} className="text-gray-200 group-hover:text-[#99334C]/30 transition-colors" aria-hidden="true" />
                                                    )}
                                                </div>
                                                <div className="flex flex-col min-w-0">
                                                    <p className="font-black text-gray-900 text-sm truncate tracking-tight group-hover:text-[#99334C] transition-colors">{doc.doc_name}</p>
                                                    <div className="flex items-center gap-2 mt-1.5">
                                                        <span className="text-[9px] font-black text-[#99334C] border border-[#99334C]/10 bg-[#99334C]/5 px-2 py-0.5 rounded-full uppercase tracking-tighter">
                                                            {doc.category || t('defaultCategory')}
                                                        </span>
                                                        <div aria-hidden="true" className="w-1 h-1 bg-gray-200 rounded-full" />
                                                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">
                                                            {t('pagesAndSize', { pages: doc.pages || 0, size: ((doc.doc_size || 0) / 1024).toFixed(1) })}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-8 py-5">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center font-black text-[10px] shadow-sm">
                                                    {doc.author?.[0] || 'U'}
                                                </div>
                                                <p className="font-black text-gray-700 text-xs tracking-tight">{doc.author}</p>
                                            </div>
                                        </td>
                                        <td className="px-8 py-5">
                                            <div className="flex flex-col gap-1">
                                                <span className="inline-flex items-center gap-1.5 text-[9px] font-black text-emerald-600 uppercase tracking-[0.1em]">
                                                    <div aria-hidden="true" className="w-1.5 h-1.5 bg-emerald-500 rounded-full" /> {t('statusPublished')}
                                                </span>
                                                <p className="text-[10px] text-gray-400 font-bold flex items-center gap-2">
                                                    <Calendar size={12} className="text-gray-300" aria-hidden="true" />
                                                    {new Date(doc.published_at).toLocaleDateString(locale, { day: '2-digit', month: 'long' })}
                                                </p>
                                            </div>
                                        </td>
                                        <td className="px-8 py-5">
                                            <div className="flex items-center gap-4">
                                                <div className="flex flex-col">
                                                    <span className="text-[13px] font-black text-gray-800">{doc.consult || 0}</span>
                                                    <span className="text-[8px] text-gray-400 uppercase font-black tracking-widest">{t('visits')}</span>
                                                </div>
                                                <div aria-hidden="true" className="w-px h-8 bg-gray-100" />
                                                <div className="flex flex-col">
                                                    <span className="text-[13px] font-black text-gray-800">{doc.downloaded || 0}</span>
                                                    <span className="text-[8px] text-gray-400 uppercase font-black tracking-widest">{t('exports')}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-8 py-5 text-right">
                                            {/* Visibles au survol de la ligne ET dès qu'un lien ou bouton reçoit le focus clavier */}
                                            <div className="flex items-center justify-end gap-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-all duration-300">
                                                <a
                                                    href={withQuery(PAGES.bookReader, `docId=${encodeURIComponent(doc.doc_id)}`)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-2.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-2xl transition-all shadow-sm bg-white border border-gray-100 hover:border-blue-100"
                                                    title={t('openReader')}
                                                    aria-label={`${t('openReader')} : ${doc.doc_name ?? ''} (${t('newTab')})`}
                                                >
                                                    <Eye size={18} aria-hidden="true" />
                                                </a>
                                                <button
                                                    type="button"
                                                    disabled={isActionInProgress === doc.doc_id}
                                                    onClick={() => handleUnpublishClick(doc.doc_id, doc.doc_name)}
                                                    className="p-2.5 text-gray-300 hover:text-rose-500 hover:bg-rose-50 rounded-2xl transition-all shadow-sm bg-white border border-gray-100 hover:border-rose-100 disabled:opacity-50"
                                                    title={t('unpublish')}
                                                    aria-label={`${t('unpublish')} : ${doc.doc_name ?? ''}`}
                                                >
                                                    {isActionInProgress === doc.doc_id ? (
                                                        <Loader2 size={18} className="animate-spin text-[#99334C]" aria-hidden="true" />
                                                    ) : (
                                                        <Trash2 size={18} aria-hidden="true" />
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                    </motion.tr>
                                ))}
                            </AnimatePresence>
                            {filteredDocs.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-8 py-32 flex flex-col items-center justify-center text-center gap-4">
                                        <Globe size={64} className="text-gray-100" aria-hidden="true" />
                                        <div>
                                            <p className="text-sm font-black text-gray-400">{t('emptyTitle')}</p>
                                            <p className="text-[11px] text-gray-300 font-bold uppercase tracking-widest mt-1">{t('emptyText')}</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <ConfirmationModal
                isOpen={!!confirmModal}
                onClose={() => setConfirmModal(null)}
                onConfirm={confirmUnpublish}
                title={t('confirm.title')}
                message={t('confirm.message', { name: confirmModal?.docName ?? '' })}
                cancelText={t('confirm.cancel')}
                confirmText={t('confirm.confirm')}
                variant="danger"
                isLoading={!!isActionInProgress}
            />
        </div>
    );
}
