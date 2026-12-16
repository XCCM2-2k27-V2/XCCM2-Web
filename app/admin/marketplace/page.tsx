"use client";

import React, { useState, useEffect } from 'react';
import {
    Store,
    Layers,
    Star,
    Settings,
    Plus,
    Search,
    BarChart,
    TrendingUp,
    ChevronRight,
    MoreVertical,
    FileText,
    Eye,
    Tag,
    Globe,
    Zap,
    Layout,
    RefreshCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

import { adminService } from '@/services/adminService';
import { useTranslations } from 'next-intl';

export default function MarketplaceManagement() {
    const t = useTranslations('admin.marketplace');
    const [activeTab, setActiveTab] = useState('categories');
    const [items, setItems] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchMarketplaceData();
    }, []);

    const fetchMarketplaceData = async () => {
        try {
            setLoading(true);
            const data = await adminService.getMarketplaceItems();
            setItems(data);
        } catch (error) {
            console.error('Error fetching marketplace:', error);
            toast.error(t('loadError'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-8 max-w-7xl mx-auto pb-20 font-sans">
            {/* Header Section */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                <div className="space-y-1.5">
                    <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-3">
                        <Store className="text-[#99334C]" size={26} aria-hidden="true" />
                        <span className="bg-clip-text text-transparent bg-gradient-to-r from-gray-900 to-gray-600">{t('title')}</span>
                    </h1>
                    <p className="text-[11px] text-gray-400 font-bold uppercase tracking-widest flex items-center gap-2">
                        <span aria-hidden="true" className="w-1.5 h-1.5 bg-[#99334C] rounded-full animate-pulse" />
                        {t('subtitle', { count: items.length })}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={fetchMarketplaceData}
                    aria-label={t('refresh')}
                    title={t('refresh')}
                    className="p-3 bg-white border border-gray-100 rounded-2xl hover:bg-gray-50 text-gray-400 transition-all shadow-sm"
                >
                    <RefreshCcw size={18} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                </button>
            </header>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                    { label: t('stats.revenue'), val: '€12,450', icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                    { label: t('stats.conversion'), val: '5.2%', icon: BarChart, color: 'text-blue-600', bg: 'bg-blue-50' },
                    { label: t('stats.categories'), val: '18', icon: Layers, color: 'text-purple-600', bg: 'bg-purple-50' },
                    { label: t('stats.featured'), val: '5', icon: Star, color: 'text-amber-600', bg: 'bg-amber-50' },
                ].map((s, i) => (
                    <motion.div
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.1 }}
                        key={i}
                        className="bg-white p-6 rounded-[24px] border border-gray-100 shadow-sm flex flex-col gap-4 group hover:shadow-md transition-all duration-300"
                    >
                        <div aria-hidden="true" className={`w-10 h-10 ${s.bg} ${s.color} rounded-xl flex items-center justify-center transition-transform group-hover:scale-110`}>
                            <s.icon size={18} />
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1.5">{s.label}</p>
                            <p className="text-xl font-black text-gray-900 leading-none">{s.val}</p>
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* Main Interface */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Navigation Sidebar */}
                <div role="group" aria-label={t('sections.label')} className="lg:col-span-3 space-y-2">
                    {[
                        { id: 'categories', label: t('sections.categories.label'), icon: Layers, desc: t('sections.categories.desc') },
                        { id: 'featured', label: t('sections.featured.label'), icon: Star, desc: t('sections.featured.desc') },
                        { id: 'analytics', label: t('sections.analytics.label'), icon: BarChart, desc: t('sections.analytics.desc') },
                        { id: 'settings', label: t('sections.settings.label'), icon: Settings, desc: t('sections.settings.desc') },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            aria-pressed={activeTab === tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`w-full text-left p-4 rounded-2xl transition-all duration-300 flex items-center gap-4 group border ${activeTab === tab.id
                                ? 'bg-white border-gray-100 shadow-md translate-x-1'
                                : 'hover:bg-gray-100/50 border-transparent'
                                }`}
                        >
                            <div className={`p-2.5 rounded-xl transition-colors ${activeTab === tab.id ? 'bg-[#99334C] text-white' : 'bg-gray-100 text-gray-400 group-hover:text-gray-600'
                                }`} aria-hidden="true">
                                <tab.icon size={18} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className={`text-xs font-black transition-colors leading-none mb-1 ${activeTab === tab.id ? 'text-gray-900' : 'text-gray-400'
                                    }`}>{tab.label}</p>
                                <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tight truncate">{tab.desc}</p>
                            </div>
                        </button>
                    ))}
                </div>

                {/* Dynamic Content Area */}
                <div className="lg:col-span-9 space-y-6">
                    <div className="bg-white rounded-[32px] border border-gray-100 shadow-xl shadow-gray-200/20 p-8 min-h-[500px]">
                        {activeTab === 'categories' && (
                            <div className="space-y-6">
                                <div className="flex items-center justify-between pb-6 border-b border-gray-50">
                                    <div className="flex items-center gap-3">
                                        <div aria-hidden="true" className="p-3 bg-purple-50 text-purple-600 rounded-2xl">
                                            <Tag size={20} />
                                        </div>
                                        <h2 className="text-xl font-black text-gray-900 tracking-tight">{t('categories.title')}</h2>
                                    </div>
                                    <button type="button" className="px-5 py-2.5 bg-gray-900 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-gray-800 transition-all active:scale-95 shadow-lg shadow-gray-200">
                                        {t('categories.new')}
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {[
                                        { name: t('categories.professional'), count: 450, growth: '+12%', color: 'from-blue-500/10 to-transparent' },
                                        { name: t('categories.academic'), count: 1200, growth: '+5%', color: 'from-purple-500/10 to-transparent' },
                                        { name: t('categories.legal'), count: 120, growth: '-2%', color: 'from-amber-500/10 to-transparent' },
                                        { name: t('categories.technical'), count: 890, growth: '+25%', color: 'from-rose-500/10 to-transparent' },
                                    ].map((cat, i) => (
                                        <div key={i} className={`p-5 rounded-2xl border border-gray-100 bg-gradient-to-r ${cat.color} group hover:border-[#99334C]/20 transition-all cursor-pointer`}>
                                            <div className="flex items-center justify-between font-black uppercase text-[10px] tracking-widest text-gray-400 mb-2">
                                                <span>{t('categories.active')}</span>
                                                <span className={cat.growth.startsWith('+') ? 'text-emerald-500' : 'text-rose-500'}>{cat.growth}</span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <h3 className="text-lg font-black text-gray-900 tracking-tight">{cat.name}</h3>
                                                <span className="text-xs font-black text-gray-400">{t('categories.itemCount', { count: cat.count })}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeTab === 'featured' && (
                            <div className="space-y-8 flex flex-col items-center justify-center h-full text-center">
                                <div className="w-20 h-20 bg-amber-50 text-amber-500 rounded-[28px] flex items-center justify-center animate-bounce shadow-xl shadow-amber-100/50">
                                    <Star size={32} fill="currentColor" aria-hidden="true" />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-black text-gray-900 tracking-tight">{t('featured.title')}</h2>
                                    <p className="text-sm text-gray-400 font-medium max-w-md mx-auto mt-2">{t('featured.text')}</p>
                                </div>
                                <div className="flex gap-4">
                                    <button type="button" className="px-6 py-3 bg-gray-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest transition-all hover:bg-black active:scale-95">
                                        {t('featured.configure')}
                                    </button>
                                </div>
                            </div>
                        )}

                        {activeTab === 'settings' && (
                            <div className="space-y-8">
                                <h2 className="text-xl font-black text-gray-900 flex items-center gap-3">
                                    <Zap size={20} className="text-[#99334C]" aria-hidden="true" /> {t('settings.title')}
                                </h2>
                                <div className="space-y-6">
                                    {[
                                        { label: t('settings.commission'), val: '15%', toggle: false },
                                        { label: t('settings.openMarketplace'), val: t('settings.enabled'), toggle: true },
                                        { label: t('settings.autoValidation'), val: t('settings.disabled'), toggle: true },
                                        { label: t('settings.multiDomain'), val: t('settings.public'), toggle: false },
                                    ].map((s, i) => (
                                        <div key={i} className="flex items-center justify-between p-4 rounded-2xl hover:bg-gray-50 transition-colors border-b border-gray-50 last:border-0">
                                            <div>
                                                <p className="font-black text-gray-900 text-sm tracking-tight">{s.label}</p>
                                                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-0.5 italic">{t('settings.lastEdit', { name: 'Admin Root' })}</p>
                                            </div>
                                            <div className="flex items-center gap-4">
                                                <span className="text-xs font-black text-[#99334C] bg-[#99334C]/5 px-3 py-1 rounded-lg border border-[#99334C]/10">{s.val}</span>
                                                {s.toggle && (
                                                    <div aria-hidden="true" className="w-10 h-6 bg-[#99334C] rounded-full relative shadow-inner">
                                                        <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full shadow-sm" />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
