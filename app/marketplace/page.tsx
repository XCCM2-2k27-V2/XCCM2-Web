"use client";

import React, { useState, useMemo, useEffect } from 'react';
import { Search, Star, Download, Users, TrendingUp, X, Eye, BookOpen, Layers, Layout, MessageSquare, Loader2, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { marketplaceService, MarketplaceItem } from '@/services/marketplaceService';
import { vaultService } from '@/services/vaultService';
import toast from 'react-hot-toast';
import { MarketplaceViewer } from '@/components/Marketplace/MarketplaceViewer';
import Dialog from '@/components/UI/Dialog';
import { useOnboarding } from '@/context/OnboardingContext';
import { marketplaceTour } from '@/data/tours/marketplace.tour';

// Types de granules connus → clé de traduction du libellé (un type inconnu s'affiche tel quel).
const TYPE_LABEL_KEYS: Record<string, string> = {
    part: 'typePart',
    chapter: 'typeChapter',
    paragraph: 'typeParagraph',
    notion: 'typeNotion',
};

const MarketplacePage = () => {
    const t = useTranslations('marketplace');
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState('all');
    const [selectedGranule, setSelectedGranule] = useState<MarketplaceItem | null>(null);
    const [items, setItems] = useState<MarketplaceItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    // On garde le message du serveur s'il existe ; sinon (message vide) on affiche le texte de la langue courante.
    const [error, setError] = useState<{ message: string } | null>(null);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const { autoStartTour } = useOnboarding();

    const categories = [
        { id: 'all', label: t('filterAll'), icon: <Layers size={16} aria-hidden="true" /> },
        { id: 'part', label: t('filterPart'), icon: <BookOpen size={16} aria-hidden="true" /> },
        { id: 'chapter', label: t('filterChapter'), icon: <Layers size={16} aria-hidden="true" /> },
        { id: 'paragraph', label: t('filterParagraph'), icon: <Layout size={16} aria-hidden="true" /> },
        { id: 'notion', label: t('filterNotion'), icon: <MessageSquare size={16} aria-hidden="true" /> },
    ];

    const typeLabel = (type: string) => (TYPE_LABEL_KEYS[type] ? t(TYPE_LABEL_KEYS[type]) : type);

    useEffect(() => {
        fetchItems();
    }, []);

    useEffect(() => {
        autoStartTour(marketplaceTour);
    }, [autoStartTour]);

    const fetchItems = async () => {
        try {
            setIsLoading(true);
            setError(null);
            const data = await marketplaceService.getItems();
            setItems(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setError({ message: err.message || '' });
            toast.error(t('loadFailed'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleDownload = async (item: MarketplaceItem) => {
        if (downloadingId) return;
        setDownloadingId(item.id);
        try {
            // 1. Record download
            await marketplaceService.recordDownload(item.id);

            // 2. Add to Vault
            await vaultService.addToVault({
                type: item.type,
                title: item.title,
                original_id: item.id, // Using marketplace ID as original ID reference
                content: item.content,
                source_doc_name: `Marketplace - ${item.seller.firstname} ${item.seller.lastname}`
            });

            toast.success(t('added'));
        } catch (err: any) {
            toast.error(t('downloadFailed'));
            console.error(err);
        } finally {
            setDownloadingId(null);
        }
    };

    const filteredItems = useMemo(() => {
        return (Array.isArray(items) ? items : []).filter(p => {
            const matchesSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (p.description || '').toLowerCase().includes(searchTerm.toLowerCase());
            const matchesType = filterType === 'all' || p.type === filterType;
            return matchesSearch && matchesType;
        });
    }, [items, searchTerm, filterType]);

    return (
        <div className="min-h-screen bg-[#FDFCFB] dark:bg-gray-950 flex flex-col transition-colors">
            {/* NO Header here - already in RootLayout */}

            <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-12">
                {/* Hero Section */}
                <section className="mb-16 text-center lg:text-left flex flex-col lg:flex-row items-center justify-between gap-12">
                    <div className="max-w-2xl">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-[#99334C]/10 text-[#99334C] rounded-full text-sm font-bold mb-6"
                        >
                            <TrendingUp size={16} aria-hidden="true" />
                            <span>{t('badge')}</span>
                        </motion.div>
                        <motion.h1
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.1 }}
                            className="text-5xl lg:text-7xl font-black text-gray-900 dark:text-white leading-[1.1] mb-6"
                        >
                            {t('heroTitleBefore')} <span className="text-[#99334C] dark:text-[#ff9daf]">{t('heroTitleAccent')}</span>
                        </motion.h1>
                        <motion.p
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.2 }}
                            className="text-xl text-gray-600 dark:text-gray-400 mb-8"
                        >
                            {t('heroSubtitle')}
                        </motion.p>

                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.3 }}
                            className="relative max-w-xl group"
                        >
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 w-6 h-6 transition-colors group-focus-within:text-[#99334C]" aria-hidden="true" />
                            <input
                                id="marketplace-search"
                                type="text"
                                aria-label={t('searchLabel')}
                                placeholder={t('searchPlaceholder')}
                                className="w-full pl-14 pr-6 py-4 bg-white dark:bg-gray-800 border-2 border-gray-100 dark:border-gray-700 rounded-2xl shadow-lg shadow-gray-200/50 dark:shadow-none outline-none focus:border-[#99334C] focus:ring-4 focus:ring-[#99334C]/5 transition-all text-lg dark:text-gray-100"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </motion.div>
                    </div>

                    <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ type: "spring", damping: 20, delay: 0.2 }}
                        className="hidden lg:flex flex-col gap-4"
                    >
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-[2.5rem] shadow-2xl border border-gray-100 dark:border-gray-700 flex flex-col items-center justify-center text-center">
                            <div className="w-20 h-20 rounded-full bg-[#99334C]/10 dark:bg-[#99334C]/20 flex items-center justify-center text-[#99334C] dark:text-[#ff9daf] mb-4">
                                <Layers size={40} aria-hidden="true" />
                            </div>
                            <h2 className="text-2xl font-black text-gray-900 dark:text-white">{items.length > 0 ? `+${items.length * 15}` : '...'}</h2>
                            <p className="text-gray-500 dark:text-gray-400 font-medium">{t('sharedGranules')}</p>
                        </div>
                    </motion.div>
                </section>

                {/* Categories & Filter Bar */}
                <section id="marketplace-filters" className="mb-12 flex flex-col md:flex-row items-center justify-between gap-6 border-b border-gray-100 dark:border-gray-800 pb-8">
                    <div role="group" aria-label={t('filtersLabel')} className="flex gap-4 overflow-x-auto w-full md:w-auto pb-4 md:pb-0 no-scrollbar">
                        {categories.map((cat) => (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => setFilterType(cat.id)}
                                aria-pressed={filterType === cat.id}
                                className={`px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all flex items-center gap-2 ${filterType === cat.id
                                    ? 'bg-[#99334C] text-white shadow-lg shadow-[#99334C]/30'
                                    : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 border border-gray-100 dark:border-gray-700'
                                    }`}
                            >
                                {cat.icon}
                                {cat.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-3">
                        <label htmlFor="marketplace-sort" className="text-sm text-gray-500 dark:text-gray-400 font-medium">{t('sortLabel')}</label>
                        <select id="marketplace-sort" className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-4 py-2 text-sm font-bold outline-none focus:border-[#99334C] dark:text-gray-200">
                            <option>{t('sortPopular')}</option>
                            <option>{t('sortTop')}</option>
                            <option>{t('sortNew')}</option>
                        </select>
                    </div>
                </section>

                {/* Products Grid */}
                {isLoading ? (
                    <div className="flex justify-center py-20" role="status">
                        <Loader2 className="w-12 h-12 text-[#99334C] animate-spin" aria-hidden="true" />
                        <span className="sr-only">{t('loading')}</span>
                    </div>
                ) : error ? (
                    <div className="text-center py-20" role="alert">
                        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" aria-hidden="true" />
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{t('errorTitle')}</h3>
                        <p className="text-gray-500 dark:text-gray-400">{error.message || t('errorFallback')}</p>
                        <button type="button" onClick={fetchItems} className="mt-4 text-[#99334C] dark:text-[#ff9daf] font-bold hover:underline">{t('retry')}</button>
                    </div>
                ) : (
                    <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {filteredItems.map((product) => (
                            <motion.div
                                key={product.id}
                                whileHover={{ y: -8 }}
                                className="bg-white dark:bg-gray-800 rounded-[2rem] overflow-hidden border border-gray-100 dark:border-gray-700 shadow-xl hover:shadow-2xl transition-all group flex flex-col"
                            >
                                <div className="p-8 flex-1">
                                    <div className="flex items-center justify-between mb-6">
                                        <span className="bg-[#99334C]/10 dark:bg-[#99334C]/20 text-[#99334C] dark:text-[#ff9daf] px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                                            {typeLabel(product.type)}
                                        </span>
                                        <div className="flex items-center gap-1 text-yellow-400 font-bold text-sm">
                                            {product.rating ? (
                                                <><Star size={14} fill="currentColor" aria-hidden="true" /> <span className="sr-only">{t('ratingLabel')}</span> {product.rating}</>
                                            ) : (
                                                <span className="text-gray-400 text-xs font-normal">{t('ratingNew')}</span>
                                            )}
                                        </div>
                                    </div>

                                    <h3 className="text-xl font-bold text-gray-900 mb-3 group-hover:text-[#99334C] transition-colors line-clamp-1">
                                        {product.title}
                                    </h3>
                                    <p className="text-gray-500 text-sm mb-6 line-clamp-3 leading-relaxed">
                                        {product.description || t('noDescription')}
                                    </p>

                                    <div className="flex items-center gap-3 mb-6">
                                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-900 flex items-center justify-center text-gray-400">
                                            <Users size={16} aria-hidden="true" />
                                        </div>
                                        <span className="text-xs text-gray-500 dark:text-gray-400 font-bold">{product.seller.firstname} {product.seller.lastname}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 mb-4">
                                        {product.tags.slice(0, 3).map((tag, i) => (
                                            <span key={i} className="text-[10px] bg-gray-50 dark:bg-gray-900 text-gray-500 dark:text-gray-400 px-2 py-1 rounded-md">{tag}</span>
                                        ))}
                                    </div>
                                </div>

                                <div className="p-8 pt-0 mt-auto">
                                    <div className="flex items-center gap-3 pt-6 border-t border-gray-50 dark:border-gray-700">
                                        <button
                                            type="button"
                                            onClick={() => setSelectedGranule(product)}
                                            aria-label={t('viewLabel', { title: product.title })}
                                            className="flex-1 flex items-center justify-center gap-2 bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 px-5 py-3 rounded-xl font-bold text-sm hover:bg-[#99334C]/10 hover:text-[#99334C] dark:hover:text-[#ff9daf] transition-all"
                                        >
                                            <Eye size={18} aria-hidden="true" /> {t('view')}
                                        </button>
                                        <button
                                            id="marketplace-import-btn"
                                            type="button"
                                            onClick={() => handleDownload(product)}
                                            disabled={downloadingId === product.id}
                                            aria-label={t('addToVault', { title: product.title })}
                                            title={t('addToVault', { title: product.title })}
                                            className="flex items-center justify-center gap-2 bg-[#99334C] text-white px-5 py-3 rounded-xl font-bold text-sm hover:opacity-90 transition-all shadow-lg shadow-[#99334C]/20 disabled:opacity-50"
                                        >
                                            {downloadingId === product.id ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        ))}

                        {filteredItems.length === 0 && (
                            <div className="col-span-full py-20 text-center">
                                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gray-50 dark:bg-gray-800 text-gray-300 dark:text-gray-600 mb-4">
                                    <Search size={40} aria-hidden="true" />
                                </div>
                                <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{t('emptyTitle')}</h3>
                                <p className="text-gray-500 dark:text-gray-400">{t('emptyText')}</p>
                            </div>
                        )}
                    </section>
                )}
            </main>

            {/* Content Preview Modal */}
            {selectedGranule && (
                <Dialog
                    titleId="marketplace-preview-title"
                    onClose={() => setSelectedGranule(null)}
                    closeOnBackdropClick
                    backdropClassName="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
                    className="relative bg-white dark:bg-gray-800 rounded-[2.5rem] shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col border border-gray-100 dark:border-gray-700"
                >
                    <div className="p-8 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between bg-white dark:bg-gray-800 sticky top-0 z-10">
                        <div>
                            <span className="bg-[#99334C]/10 dark:bg-[#99334C]/20 text-[#99334C] dark:text-[#ff9daf] px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mb-2 inline-block">
                                {typeLabel(selectedGranule.type)}
                            </span>
                            <h2 id="marketplace-preview-title" className="text-2xl font-black text-gray-900 dark:text-white">{selectedGranule.title}</h2>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSelectedGranule(null)}
                            aria-label={t('close')}
                            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
                        >
                            <X size={24} className="text-gray-400" aria-hidden="true" />
                        </button>
                    </div>

                    <div className="p-10 overflow-y-auto flex-1 bg-[#FDFCFB] dark:bg-gray-900">
                        <MarketplaceViewer
                            content={selectedGranule.content || selectedGranule.description}
                            type={selectedGranule.type as any}
                        />
                    </div>

                    <div className="p-8 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 flex items-center justify-between">
                        <div className="text-sm">
                            <span className="text-gray-400">{t('author')}</span>
                            <span className="ml-1 font-bold text-gray-900 dark:text-white">{selectedGranule.seller.firstname} {selectedGranule.seller.lastname}</span>
                        </div>
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() => setSelectedGranule(null)}
                                className="px-6 py-3 rounded-xl font-bold text-sm text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                            >
                                {t('close')}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleDownload(selectedGranule)}
                                disabled={downloadingId === selectedGranule.id}
                                className="bg-[#99334C] text-white px-8 py-3 rounded-xl font-bold text-sm hover:opacity-90 transition-all shadow-lg shadow-[#99334C]/20 flex items-center gap-2 disabled:opacity-50"
                            >
                                {downloadingId === selectedGranule.id ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
                                {t('download')}
                            </button>
                        </div>
                    </div>
                </Dialog>
            )}

            {/* NO Footer here - already in RootLayout */}
        </div>
    );
};

export default MarketplacePage;
