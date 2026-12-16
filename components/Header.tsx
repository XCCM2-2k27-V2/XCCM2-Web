"use client";

import { PAGES, PAGE_PREFIXES } from '@/lib/routes';
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { FaHome, FaInfoCircle, FaEdit, FaBook, FaQuestionCircle, FaGlobe, FaUsers, FaStore } from "react-icons/fa";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { useState, useEffect, useRef } from "react";
import { LogOut, Settings, User as UserIcon, Menu, X, BarChart2, ShieldCheck, GraduationCap } from "lucide-react";
import LanguageToggle from '@/components/LanguageToggle';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useTranslations } from 'next-intl';
import NotificationBell from '@/components/Classroom/NotificationBell';
import { useFocusTrap } from '@/hooks/useFocusTrap';

const COLORS = {
  primary: "#99334C",
  text: "#4B5563",
};

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout, isLoading, isAdmin } = useAuth();
  const tHeader = useTranslations('header');
  const tAuth = useTranslations('auth');
  // Libellés d'accessibilité (aria-label) de l'en-tête, traduits dans l'espace de noms « shared.header »
  const tShared = useTranslations('shared.header');

  const LINKS = [
    { label: tHeader('links.home'), href: PAGES.home, icon: <FaHome /> },
    { label: tHeader('links.about'), href: PAGES.about, icon: <FaInfoCircle /> },
    { label: tHeader('links.edit'), href: PAGES.editHome, authOnly: true, icon: <FaEdit /> },
    { label: tHeader('links.library'), href: PAGES.library, icon: <FaBook /> },
    { label: tHeader('links.marketplace'), href: PAGES.marketplace, authOnly: true, icon: <FaStore /> },
    { label: tShared('myClasses'), href: PAGES.classrooms, authOnly: true, icon: <GraduationCap className="w-4 h-4" /> },
    { label: tHeader('links.help'), href: PAGES.help, icon: <FaQuestionCircle /> },
  ];

  // État pour le menu dropdown desktop
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  // État pour le menu mobile (burger)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Menu mobile : le focus reste dans le panneau tant qu'il est ouvert, puis revient au bouton.
  const mobileMenuRef = useFocusTrap<HTMLDivElement>(isMobileMenuOpen);
  const userMenuButtonRef = useRef<HTMLButtonElement>(null);

  // Touche Échap : ferme le menu mobile ou le menu utilisateur ouvert.
  useEffect(() => {
    if (!isMobileMenuOpen && !showUserMenu) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
      } else {
        setShowUserMenu(false);
        userMenuButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isMobileMenuOpen, showUserMenu]);

  // Fermer le menu mobile automatiquement quand on change de page
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setShowUserMenu(false);
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    setShowUserMenu(false);
    setIsMobileMenuOpen(false);
    router.push(PAGES.home);
  };

  // Fermer le menu en cliquant en dehors (évite la course onBlur/click)
  useEffect(() => {
    if (!showUserMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showUserMenu]);

  // Hide header on specific routes that manage their own layout/header
  if (
    pathname?.startsWith(PAGE_PREFIXES.embed) ||
    pathname?.includes(PAGES.bookReader) ||
    pathname?.includes(PAGES.admin) ||
    (pathname?.startsWith(PAGES.edit) && !pathname?.startsWith(PAGES.editHome))
  ) {
    return null;
  }

  return (
    <header className="w-full bg-white dark:bg-gray-900 shadow-md border-b border-gray-100 dark:border-gray-800 fixed top-0 left-0 right-0" style={{ zIndex: 2 }}>
      <nav aria-label={tShared('mainNav')} className="mx-auto flex max-w-[1400px] items-center justify-between px-4 py-2 min-h-[60px] lg:min-h-[70px]">

        {/* --- LOGO --- */}
        <div className="flex-shrink-0">
          <Link href={PAGES.home} className="flex items-center gap-2">
            <Image
              src="/logo-pro.png"
              alt="XCCM2 Logo"
              width={160}
              height={50}
              className="h-10 lg:h-16 w-auto object-contain"
              priority
            />
          </Link>
        </div>

        {/* --- NAVIGATION DESKTOP --- */}
        <div className="hidden lg:flex flex-1 justify-start px-8 ml-8">
          <ul className="flex items-center gap-1 xl:gap-2">
            {!isLoading && LINKS.filter(link => !link.authOnly || isAuthenticated).map(link => {
              const isActive = pathname === link.href;
              return (
                <li key={link.href} className="relative">
                  <Link
                    href={link.href}
                    className={clsx(
                      "relative flex items-center gap-1.5 px-3 py-2 text-xs xl:text-sm font-medium transition-all duration-300 rounded-lg group whitespace-nowrap"
                    )}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="nav-active-bg"
                        className="absolute inset-0 rounded-lg bg-[#99334C]/10 dark:bg-[#ff9daf]/10"
                        transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                      />
                    )}
                    <span className={clsx("relative z-10 flex items-center gap-2 transition-colors",
                      isActive ? "text-[#99334C] dark:text-[#ff9daf]" : "text-gray-600 dark:text-gray-300 group-hover:text-[#99334C] dark:group-hover:text-[#ff9daf]"
                    )}>
                      <span aria-hidden="true">{link.icon}</span>
                      <span className="hidden xl:inline">{link.label}</span>
                      <span className="xl:hidden">{link.label.length > 10 ? link.label.substring(0, 8) + '...' : link.label}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* --- ACTIONS UTILISATEUR DESKTOP --- */}
        <div className="hidden lg:flex items-center gap-2 xl:gap-3 flex-shrink-0">
          {isLoading ? (
            <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700 animate-pulse" />
          ) : isAuthenticated && user ? (
            <div className="relative" ref={userMenuRef}>
              <button
                ref={userMenuButtonRef}
                onClick={() => setShowUserMenu(!showUserMenu)}
                aria-label={tShared('userMenu')}
                aria-expanded={showUserMenu}
                aria-haspopup="menu"
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-all"
              >
                <div className="w-8 h-8 rounded-full bg-[#99334C] text-white flex items-center justify-center font-semibold overflow-hidden shadow-sm">
                  {user.profile_picture ? (
                    <img
                      src={`${process.env.NEXT_PUBLIC_API_URL}${user.profile_picture}`}
                      alt={tShared('profilePicture')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{user.firstname?.[0]}{user.lastname?.[0]}</span>
                  )}
                </div>
                <span className="text-sm font-medium text-gray-700 dark:text-gray-200 block">
                  {user.firstname} {user.lastname}
                </span>
              </button>

              {showUserMenu && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="absolute right-0 mt-2 w-72 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 py-2"
                  style={{ zIndex: 1000000 }}
                >
                  <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700">
                    <p className="font-semibold text-gray-900 dark:text-white">{user.firstname} {user.lastname}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
                    {user.occupation && (
                      <p className="text-xs text-gray-400 mt-1">{user.occupation}</p>
                    )}
                  </div>
                  <div className="py-2">
                    {isAdmin && (
                      <Link
                        href={PAGES.admin}
                        className="flex items-center gap-3 px-4 py-2 text-[#99334C] hover:bg-[#99334C]/5 transition-all font-bold"
                        onClick={() => setShowUserMenu(false)}
                      >
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span className="text-sm">{tAuth('admin')}</span>
                      </Link>
                    )}
                    <Link
                      href={PAGES.account}
                      className="flex items-center gap-3 px-4 py-2 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all font-medium"
                      onClick={() => setShowUserMenu(false)}
                    >
                      <UserIcon className="w-4 h-4" aria-hidden="true" />
                      <span className="text-sm">{tAuth('account')}</span>
                    </Link>
                    <Link
                      href={PAGES.settings}
                      className="flex items-center gap-3 px-4 py-2 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all"
                      onClick={() => setShowUserMenu(false)}
                    >
                      <Settings className="w-4 h-4" aria-hidden="true" />
                      <span className="text-sm">{tAuth('settings')}</span>
                    </Link>
                    <Link
                      href={PAGES.analytics}
                      className="flex items-center gap-3 px-4 py-2 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all"
                      onClick={() => setShowUserMenu(false)}
                    >
                      <BarChart2 className="w-4 h-4" aria-hidden="true" />
                      <span className="text-sm">{tAuth('analytics')}</span>
                    </Link>
                  </div>
                  <div className="border-t border-gray-100 dark:border-gray-700 pt-2">
                    <button
                      onClick={handleLogout}
                      className="flex items-center gap-3 px-4 py-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/10 transition-all w-full"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      <span className="text-sm">{tAuth('logout')}</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </div>
          ) : (
            <>
              <Link
                href={PAGES.register}
                className="rounded-[8px] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 shadow-sm"
                style={{ backgroundColor: COLORS.primary }}
              >
                {tAuth('register')}
              </Link>
              <Link
                href={PAGES.login}
                className="rounded-[8px] border px-4 py-2 text-sm font-medium transition-all hover:bg-[#99334C1A] dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-800"
                style={{
                  color: COLORS.primary,
                  borderColor: COLORS.primary,
                }}
              >
                {tAuth('login')}
              </Link>
            </>
          )}
          <div className="h-6 w-px bg-gray-200 dark:bg-gray-700 mx-1"></div>
          {isAuthenticated && user && <NotificationBell />}
          <ThemeToggle />
          <LanguageToggle />
        </div>

        {/* --- BOUTON MENU MOBILE (Visible uniquement sur mobile) --- */}
        <button
          className="lg:hidden p-2 text-gray-600 hover:text-gray-900 focus:outline-none"
          onClick={() => setIsMobileMenuOpen(true)}
          aria-label={tShared('openMenu')}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-menu"
        >
          <Menu size={24} aria-hidden="true" />
        </button>
      </nav>

      {/* --- DRAWER / MENU MOBILE --- */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            {/* Backdrop (Fond sombre) */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/20 backdrop-blur-sm lg:hidden"
              style={{ zIndex: 1000000 }}
              aria-hidden="true"
            />

            {/* Panneau Latéral */}
            <motion.div
              id="mobile-menu"
              ref={mobileMenuRef}
              role="dialog"
              aria-modal="true"
              aria-label={tShared('navMenu')}
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 right-0 w-[280px] bg-white dark:bg-gray-900 shadow-2xl flex flex-col lg:hidden overflow-y-auto"
              style={{ zIndex: 1000001 }}
            >
              <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <span className="font-bold text-lg" style={{ color: COLORS.primary }}>{tHeader('menu')}</span>
                <button onClick={() => setIsMobileMenuOpen(false)} aria-label={tShared('closeMenu')} className="p-2 text-gray-500 hover:text-red-500 dark:text-gray-400 dark:hover:text-red-400">
                  <X size={24} aria-hidden="true" />
                </button>
              </div>

              <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center gap-4 justify-between">
                <LanguageToggle />
                <ThemeToggle />
              </div>

              {/* Contenu Mobile : Navigation */}
              <div className="p-4 flex flex-col gap-2">
                {LINKS.filter(link => !link.authOnly || isAuthenticated).map(link => {
                  const isActive = pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={clsx(
                        "flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-lg transition-all",
                        isActive ? "bg-[#99334C1A] dark:bg-[#99334C33]" : "hover:bg-gray-50 dark:hover:bg-gray-800"
                      )}
                      style={{ color: isActive ? COLORS.primary : undefined }}
                    >
                      <span className={clsx("text-lg", !isActive && "text-gray-600 dark:text-gray-300")} aria-hidden="true">{link.icon}</span>
                      <span className={clsx(!isActive && "text-gray-600 dark:text-gray-300")}>{link.label}</span>
                    </Link>
                  );
                })}
              </div>

              {/* Contenu Mobile : Auth / User Actions */}
              <div className="mt-auto p-4 border-t border-gray-100 dark:border-gray-800">
                {isAuthenticated && user ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-3 px-2">
                      <div className="w-10 h-10 rounded-full bg-[#99334C] text-white flex items-center justify-center font-bold overflow-hidden shadow-sm">
                        {user.profile_picture ? (
                          <img
                            src={`${process.env.NEXT_PUBLIC_API_URL}${user.profile_picture}`}
                            alt={tShared('profilePicture')}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{user.firstname?.[0]}{user.lastname?.[0]}</span>
                        )}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-semibold text-gray-800 dark:text-white">{user.firstname} {user.lastname}</span>
                        <span className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-[150px]">{user.email}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {isAdmin && (
                        <Link href={PAGES.admin} className="flex items-center gap-3 px-4 py-2 text-[#99334C] dark:text-[#ff9daf] bg-[#99334C]/5 dark:bg-[#ff9daf]/10 hover:bg-[#99334C]/10 dark:hover:bg-[#ff9daf]/20 rounded-lg text-sm font-bold">
                          <ShieldCheck size={16} aria-hidden="true" /> {tAuth('admin')}
                        </Link>
                      )}
                      <Link href={PAGES.account} className="flex items-center gap-3 px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg text-sm transition-colors">
                        <UserIcon size={16} aria-hidden="true" /> {tAuth('account')}
                      </Link>
                      <Link href={PAGES.settings} className="flex items-center gap-3 px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg text-sm transition-colors">
                        <Settings size={16} aria-hidden="true" /> {tAuth('settings')}
                      </Link>
                      <Link href={PAGES.analytics} className="flex items-center gap-3 px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg text-sm transition-colors">
                        <BarChart2 size={16} aria-hidden="true" /> {tAuth('analytics')}
                      </Link>
                      <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg text-sm transition-colors">
                        <LogOut size={16} aria-hidden="true" /> {tAuth('logout')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <Link
                      href={PAGES.login}
                      className="w-full flex justify-center py-2.5 rounded-lg border text-sm font-medium transition-all hover:bg-gray-50 dark:hover:bg-gray-800"
                      style={{ color: COLORS.primary, borderColor: COLORS.primary }}
                    >
                      {tAuth('login')}
                    </Link>
                    <Link
                      href={PAGES.register}
                      className="w-full flex justify-center py-2.5 rounded-lg text-white text-sm font-medium transition-opacity hover:opacity-90 shadow-md"
                      style={{ backgroundColor: COLORS.primary }}
                    >
                      {tAuth('register')}
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>

          </>
        )}
      </AnimatePresence>
    </header>
  );
}