"use client";

import { PAGES } from '@/lib/routes';
import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    LayoutDashboard,
    Users,
    FileStack,
    Settings,
    BarChart3,
    ChevronLeft,
    Menu,
    LogOut,
    Bell,
    Search,
    ShieldCheck,
    CheckCircle2,
    LayoutTemplate,
    Store
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslations } from 'next-intl';

// Entrées du menu latéral : `labelKey` pointe vers `admin.nav.*` dans messages/fr.json et en.json
const sidebarItems = [
    { labelKey: 'overview', href: PAGES.admin, icon: LayoutDashboard },
    { labelKey: 'users', href: PAGES.adminUsers, icon: Users },
    { labelKey: 'projects', href: PAGES.adminProjects, icon: FileStack },
    { labelKey: 'published', href: PAGES.adminPublished, icon: CheckCircle2 },
    { labelKey: 'templates', href: PAGES.adminTemplates, icon: LayoutTemplate },
    { labelKey: 'marketplace', href: PAGES.adminMarketplace, icon: Store },
    { labelKey: 'analytics', href: PAGES.adminAnalytics, icon: BarChart3 },
    { labelKey: 'settings', href: PAGES.adminSettings, icon: Settings },
] as const;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const t = useTranslations('admin.layout');
    const tNav = useTranslations('admin.nav');
    const pathname = usePathname();
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    return (
        <div className="flex h-screen bg-gray-50 overflow-hidden font-sans font-medium text-gray-700">
            {/* Desktop Sidebar */}
            <motion.aside
                initial={false}
                animate={{ width: isCollapsed ? 80 : 280 }}
                className="hidden lg:flex flex-col bg-white border-r border-gray-100 z-30 transition-all duration-300"
            >
                <div className="h-20 flex items-center justify-between px-6 border-b border-gray-50 bg-gray-50/10">
                    {!isCollapsed && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="flex items-center gap-3"
                        >
                            <div className="w-9 h-9 bg-[#99334C] rounded-lg flex items-center justify-center shadow-sm">
                                <ShieldCheck className="text-white w-5 h-5" aria-hidden="true" />
                            </div>
                            <div className="flex flex-col">
                                <span className="font-bold text-base text-gray-900 leading-none tracking-tight">Console <span className="text-[#99334C]">XCCM2</span></span>
                                <span className="text-[9px] text-gray-400 font-bold uppercase tracking-widest mt-1">{t('administration')}</span>
                            </div>
                        </motion.div>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        aria-label={isCollapsed ? t('expandSidebar') : t('collapseSidebar')}
                        aria-expanded={!isCollapsed}
                        className="p-2 hover:bg-[#99334C]/5 rounded-lg text-gray-400 hover:text-[#99334C] transition-all"
                    >
                        <ChevronLeft className={`w-5 h-5 transition-transform duration-500 ${isCollapsed ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                </div>

                <nav aria-label={t('navigation')} className="flex-1 py-6 px-4 space-y-2 overflow-y-auto">
                    {sidebarItems.map((item) => {
                        const isActive = pathname === item.href;
                        const Icon = item.icon;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={isActive ? 'page' : undefined}
                                // Menu réduit : seul l'icône reste visible, le nom accessible doit donc rester disponible
                                aria-label={isCollapsed ? tNav(item.labelKey) : undefined}
                                title={isCollapsed ? tNav(item.labelKey) : undefined}
                                className={`flex items-center gap-3.5 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${isActive
                                    ? 'bg-[#99334C] text-white shadow-lg shadow-[#99334C]/20'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                                    }`}
                            >
                                <Icon className={`w-4.5 h-4.5 ${isActive ? 'text-white' : 'text-gray-400 group-hover:text-[#99334C]'}`} aria-hidden="true" />
                                {!isCollapsed && (
                                    <motion.span
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        className="font-bold text-xs tracking-tight"
                                    >
                                        {tNav(item.labelKey)}
                                    </motion.span>
                                )}
                                {isActive && !isCollapsed && (
                                    <motion.div
                                        layoutId="activeInd"
                                        className="absolute right-2 w-1.5 h-1.5 bg-white rounded-full"
                                    />
                                )}
                            </Link>
                        );
                    })}
                </nav>

                <div className="p-4 border-t border-gray-50">
                    <Link
                        href={PAGES.home}
                        aria-label={isCollapsed ? t('backToEditor') : undefined}
                        title={isCollapsed ? t('backToEditor') : undefined}
                        className="flex items-center gap-3.5 px-4 py-3 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all group"
                    >
                        <LogOut className="w-4.5 h-4.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                        {!isCollapsed && <span className="text-[11px] font-bold uppercase tracking-widest">{t('backToEditor')}</span>}
                    </Link>
                </div>
            </motion.aside>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {/* Mobile Top Bar (Only visible < 1024px) */}
                <div className="lg:hidden h-16 bg-white border-b border-gray-100 flex items-center justify-between px-6 shrink-0 relative z-20">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-[#99334C] rounded-lg flex items-center justify-center">
                            <ShieldCheck className="text-white w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="font-bold text-gray-900 tracking-tight text-sm">Console <span className="text-[#99334C]">XCCM2</span></span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsMobileMenuOpen(true)}
                        aria-label={t('openMenu')}
                        aria-expanded={isMobileMenuOpen}
                        className="p-2 hover:bg-gray-50 rounded-lg text-gray-500 transition-colors"
                    >
                        <Menu className="w-6 h-6" aria-hidden="true" />
                    </button>
                </div>

                {/* Content Section */}
                <main className="flex-1 overflow-y-auto p-4 md:p-8 relative">
                    <div className="max-w-7xl mx-auto">
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3 }}
                        >
                            {children}
                        </motion.div>
                    </div>
                </main>
            </div>

            {/* Mobile Sidebar Overlay */}
            <AnimatePresence>
                {isMobileMenuOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsMobileMenuOpen(false)}
                            aria-hidden="true"
                            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden"
                        />
                        <motion.aside
                            role="dialog"
                            aria-modal="true"
                            aria-label={t('menuTitle')}
                            initial={{ x: '-100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '-100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            className="fixed inset-y-0 left-0 w-72 bg-white z-50 lg:hidden flex flex-col shadow-2xl"
                        >
                            <div className="h-20 flex items-center justify-between px-6 border-b border-gray-50 bg-gray-50/10">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 bg-[#99334C] rounded-lg flex items-center justify-center">
                                        <ShieldCheck className="text-white w-4 h-4" aria-hidden="true" />
                                    </div>
                                    <span className="font-bold text-base text-gray-900 tracking-tight">Console <span className="text-[#99334C]">XCCM2</span></span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsMobileMenuOpen(false)}
                                    aria-label={t('closeMenu')}
                                    className="p-2 hover:bg-gray-100 rounded-lg text-gray-400 transition-colors"
                                >
                                    <ChevronLeft className="w-6 h-6" aria-hidden="true" />
                                </button>
                            </div>
                            <nav aria-label={t('navigation')} className="flex-1 py-6 px-4 space-y-2 overflow-y-auto">
                                {sidebarItems.map((item) => {
                                    const isActive = pathname === item.href;
                                    const Icon = item.icon;
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setIsMobileMenuOpen(false)}
                                            aria-current={isActive ? 'page' : undefined}
                                            className={`flex items-center gap-3.5 px-4 py-2.5 rounded-xl transition-all duration-200 relative ${isActive
                                                ? 'bg-[#99334C] text-white shadow-lg shadow-[#99334C]/20'
                                                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                                                }`}
                                        >
                                            <Icon className={`w-4.5 h-4.5 ${isActive ? 'text-white' : 'text-gray-400'}`} aria-hidden="true" />
                                            <span className="font-bold text-xs tracking-tight">{tNav(item.labelKey)}</span>
                                        </Link>
                                    );
                                })}
                            </nav>
                            <div className="p-4 border-t border-gray-50">
                                <Link
                                    href={PAGES.home}
                                    className="flex items-center gap-3.5 px-4 py-3 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                                >
                                    <LogOut className="w-4.5 h-4.5" aria-hidden="true" />
                                    <span className="text-[11px] font-bold uppercase tracking-widest">{t('backToEditor')}</span>
                                </Link>
                            </div>
                        </motion.aside>
                    </>
                )}
            </AnimatePresence>
        </div >
    );
}
