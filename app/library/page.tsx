"use client";
import React, { useState, useEffect } from 'react';
import {
  Search, Filter, BookOpen, Download, Eye, Calendar, User, Tag, ChevronLeft, ChevronRight, Star, Clock, Bookmark, BookmarkCheck, TrendingUp, Grid3x3, List, Globe, Users, Loader2, AlertCircle, FileText, X, Heart
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { documentService } from '@/services/documentService';
import { ArrowRight } from 'lucide-react';
import { SkeletonCourseCard, SkeletonAvatar, Skeleton } from '@/components/UI/Skeleton';

import toast from 'react-hot-toast';
import { useInView } from 'react-intersection-observer';
import { useTranslations, useLocale } from 'next-intl';

/** Catégories connues : valeur stockée en base → clé de traduction (library.categories.<clé>). */
const CATEGORY_LABEL_KEYS: Record<string, string> = {
  'Général': 'general',
  'Informatique': 'computerScience',
  'Mathématiques': 'mathematics',
  'Physique': 'physics',
  'Linguistique': 'linguistics',
  'Sciences': 'sciences',
  'Histoire': 'history',
  'Économie': 'economics',
  'Droit': 'law',
};
/** Niveaux pour lesquels une traduction existe (library.levels.*). */
const KNOWN_LEVELS = ['Debutant', 'Intermediaire', 'Intermédiaire', 'Avance'];

const LibraryPage = () => {
  const t = useTranslations('library');
  const tc = useTranslations('common');
  // Langue de l'interface : sert à formater les dates de publication
  const locale = useLocale();
  const { ref, inView } = useInView();
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(1);

  // States restaurés
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [bookmarkedCourses, setBookmarkedCourses] = useState<string[]>([]);
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  // States pour les données dynamiques
  const [courses, setCourses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Message renvoyé par le serveur (peut être vide : on affiche alors le texte traduit de repli)
  const [error, setError] = useState<{ message: string } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    const fetchDocuments = async () => {
      if (page === 1) setIsLoading(true);
      setError(null);
      try {
        const { documents, hasMore: moreAvailable } = await documentService.getPublishedDocuments(page, 20);

        const safeDocs = Array.isArray(documents) ? documents : [];
        setCourses(prev => page === 1 ? safeDocs : [...prev, ...safeDocs]);
        setHasMore(moreAvailable);
      } catch (err: any) {
        setError({ message: err?.message ?? '' });
      } finally {
        setIsLoading(false);
      }
    };

    fetchDocuments();
  }, [page]);

  // Infinite scroll trigger
  useEffect(() => {
    if (inView && hasMore && !isLoading) {
      setPage(prev => prev + 1);
    }
  }, [inView, hasMore, isLoading]);

  // Liste prédéfinie de catégories pour le filtrage.
  // La valeur (clé de l'objet) est celle enregistrée en base : elle sert au filtrage et ne change jamais.
  // Seul le libellé affiché est traduit (clé `library.categories.*`) ; une catégorie inconnue s'affiche telle quelle.
  const PREDEFINED_CATEGORIES = Object.keys(CATEGORY_LABEL_KEYS);
  const categoryLabel = (cat: string) =>
    CATEGORY_LABEL_KEYS[cat] ? t(`categories.${CATEGORY_LABEL_KEYS[cat]}`) : cat;
  // Niveau lisible : un niveau inconnu (donnée libre) s'affiche tel quel au lieu de produire une clé manquante
  const levelLabel = (level?: string) => (level ? (KNOWN_LEVELS.includes(level) ? t(`levels.${level}`) : level) : t('levels.NA'));

  // Filtrage local (pour la recherche instantanée sur les éléments chargés)
  // Note: Idéalement, la recherche devrait aussi être faite côté serveur
  const filteredCourses = courses.filter(course => {
    const matchesSearch = course.doc_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      course.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      course.author?.toLowerCase().includes(searchQuery.toLowerCase());

    const courseCategory = course.category || 'Général';
    const matchesCategory = selectedCategory === 'all' || courseCategory === selectedCategory;
    const matchesLevel = levelFilter === 'all' || course.level === levelFilter;

    return matchesSearch && matchesCategory && matchesLevel;
  });

  const dynamicCategories = Array.from(new Set(courses.map(c => c.category).filter(Boolean))) as string[];
  const categories = ["all", ...Array.from(new Set([...PREDEFINED_CATEGORIES, ...dynamicCategories]))];

  const handleViewCourse = (docId: string) => {
    router.push(`/book-reader?docId=${encodeURIComponent(docId)}`);
  };

  const toggleBookmark = (courseId: string) => {
    setBookmarkedCourses(prev =>
      prev.includes(courseId)
        ? prev.filter(id => id !== courseId)
        : [...prev, courseId]
    );
  };

  const handleDownloadCourse = async (docId: string) => {
    try {
      setDownloadingId(docId);
      const { url, doc_name } = await documentService.downloadDocument(docId);
      const response = await fetch(url);
      if (!response.ok) throw new Error(t('downloadSourceFailed'));

      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = doc_name.endsWith('.pdf') || doc_name.endsWith('.docx') ? doc_name : `${doc_name}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      toast.success(t('downloadDone'));

    } catch (err) {
      console.error('Erreur telechargement:', err);
      toast.error(t('downloadError', { message: err instanceof Error && err.message ? err.message : t('unknownError') }));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleToggleLike = async (docId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      toast.error(t('likeLoginRequired'));
      router.push('/login');
      return;
    }

    try {
      // Optimistic UI update
      setCourses(prev => prev.map(c => {
        if (c.doc_id === docId) {
          const newIsLiked = !c.isLiked;
          return {
            ...c,
            isLiked: newIsLiked,
            likes: newIsLiked ? (c.likes || 0) + 1 : Math.max(0, (c.likes || 1) - 1)
          };
        }
        return c;
      }));

      await documentService.toggleLike(docId);
    } catch (err) {
      // Rollback on error
      console.error(err);
      toast.error(t('likeError'));
      // Re-fetch or manually rollback
    }
  };

  const getLevelColor = (level: string | undefined) => {
    switch (level) {
      case 'Debutant': return 'bg-green-100 text-green-700';
      case 'Intermediaire': return 'bg-blue-100 text-blue-700';
      case 'Avance': return 'bg-purple-100 text-purple-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900 transition-colors">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-[#99334C] to-[#7a283d] text-white overflow-hidden py-20">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0" style={{
            backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)',
            backgroundSize: '30px 30px'
          }} />
        </div>
        <div className="relative max-w-7xl mx-auto px-6 text-center">
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            {t('title')}
          </h1>
          <div className="flex justify-center mb-8">
            <div className="h-1 w-32 bg-white/50 rounded-full relative">
              <div className="absolute inset-0 bg-white rounded-full animate-pulse"></div>
            </div>
          </div>
          <p className="text-xl text-white/90 max-w-3xl mx-auto leading-relaxed">
            {t('subtitle')}
          </p>
          <div className="flex items-center justify-center gap-6 text-sm mt-8 text-white/80">
            <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-full backdrop-blur-sm">
              <FileText className="w-5 h-5" />
              <span>{t('docsLoaded', { count: courses.length })}</span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-full backdrop-blur-sm">
              <Globe className="w-5 h-5" />
              <span>{t('freeAccess')}</span>
            </div>
            <Link
              href="/community"
              className="flex items-center gap-2 bg-white text-[#99334C] px-4 py-2 rounded-full font-bold hover:bg-white/90 transition-all shadow-lg"
            >
              <Users className="w-5 h-5" />
              <span>{tc('links.community')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Barre de recherche et filtres */}
      <section className="py-6 px-6 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shadow-sm sticky top-0 z-40 transition-colors">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col lg:flex-row gap-4 items-center justify-between">
              <div className="relative flex-1 max-w-xl w-full">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                <input
                  type="text"
                  placeholder={t('searchPlaceholder')}
                  aria-label={t('searchLabel')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-100 placeholder-gray-400 focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('clearSearch')}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-4">
                <select
                  aria-label={t('filterLevel')}
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="px-4 py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <option value="all">{t('allLevels')}</option>
                  <option value="Debutant">{t('levels.Debutant')}</option>
                  <option value="Intermediaire">{t('levels.Intermediaire')}</option>
                  <option value="Avance">{t('levels.Avance')}</option>
                </select>

                <div role="group" aria-label={t('viewMode')} className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 h-[46px]">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label={t('viewGrid')}
                    aria-pressed={viewMode === 'grid'}
                    className={`p-2 rounded-lg transition-all h-full ${viewMode === 'grid' ? 'bg-white dark:bg-gray-700 shadow-sm text-[#99334C] dark:text-[#ff9daf]' : 'text-gray-500'}`}
                  >
                    <Grid3x3 className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label={t('viewList')}
                    aria-pressed={viewMode === 'list'}
                    className={`p-2 rounded-lg transition-all h-full ${viewMode === 'list' ? 'bg-white dark:bg-gray-700 shadow-sm text-[#99334C] dark:text-[#ff9daf]' : 'text-gray-500'}`}
                  >
                    <List className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <div className="flex items-center gap-2 mb-4">
                <Filter className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                <span className="font-bold text-gray-700 dark:text-gray-200 shadow-sm">{t('filterCategory')}</span>
              </div>
              <div role="group" aria-label={t('filterCategory')} className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    aria-pressed={selectedCategory === cat}
                    className={`px-5 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all border ${selectedCategory === cat
                      ? 'bg-[#99334C] text-white border-[#99334C] shadow-md'
                      : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-[#99334C]/30 hover:bg-[#99334C]/5'
                      }`}
                  >
                    {cat === 'all' ? t('allCategories') : categoryLabel(cat)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Grille de cours */}
      <section className="py-12 px-6">
        <div className="max-w-7xl mx-auto">
          {isLoading && courses.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {[...Array(6)].map((_, i) => (
                <SkeletonCourseCard key={i} />
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-64 bg-red-50 border border-red-200 rounded-xl">
              <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
              <h3 className="text-xl font-bold text-red-800">{t('loadError')}</h3>
              <p className="text-red-600">{error.message || t('fetchError')}</p>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="text-center h-64 flex flex-col justify-center items-center">
              <BookOpen className="w-12 h-12 text-gray-400 mb-4" />
              <h3 className="text-xl font-bold text-gray-700">{t('noCourseFound')}</h3>
              <p className="text-gray-500">
                {searchQuery ? t('noCourseFoundDesc') : t('noCourseFoundDesc')}
              </p>
            </div>
          ) : (
            <>
              {/* Résultats */}
              <div className="mb-6 text-sm text-gray-600 dark:text-gray-400">
                {t('results', { count: filteredCourses.length })} ({t('docsLoaded', { count: courses.length })})
              </div>

              {viewMode === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                  {filteredCourses.map((course) => (
                    <div key={course.doc_id} className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl transition-all border border-gray-100 dark:border-gray-700 group">
                      <div className="relative h-48 bg-gray-100 dark:bg-gray-900 overflow-hidden">
                        {course.cover_image ? (
                          <img
                            src={course.cover_image}
                            alt={course.doc_name}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#99334C]/20 to-[#99334C]/40 flex items-center justify-center">
                            <BookOpen className="w-16 h-16 text-[#99334C] opacity-50" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-[#99334C]/90 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center gap-4">
                          <button
                            type="button"
                            onClick={() => handleViewCourse(course.doc_id)}
                            className="p-3 bg-white/20 backdrop-blur-sm rounded-full hover:bg-white/30 transition-all"
                            title={t('readCourse')}
                            aria-label={t('readCourse')}
                          >
                            <Eye className="w-6 h-6 text-white" aria-hidden="true" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDownloadCourse(course.doc_id); }}
                            type="button"
                            disabled={downloadingId === course.doc_id}
                            className="p-3 bg-white/20 backdrop-blur-sm rounded-full hover:bg-white/30 transition-all disabled:opacity-50"
                            title={t('download')}
                            aria-label={t('download')}
                          >
                            {downloadingId === course.doc_id ? (
                              <Loader2 className="w-6 h-6 text-white animate-spin" aria-hidden="true" />
                            ) : (
                              <Download className="w-6 h-6 text-white" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            onClick={(e) => handleToggleLike(course.doc_id, e)}
                            className={`p-3 backdrop-blur-sm rounded-full transition-all ${course.isLiked ? 'bg-rose-500/80 text-white' : 'bg-white/20 text-white hover:bg-white/30'}`}
                            type="button"
                            title={course.isLiked ? t('unlike') : t('like')}
                            aria-label={course.isLiked ? t('unlike') : t('like')}
                            aria-pressed={!!course.isLiked}
                          >
                            <Heart className={`w-6 h-6 ${course.isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
                          </button>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${getLevelColor(course.level)}`}>
                          {levelLabel(course.level)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); toggleBookmark(course.doc_id); }}
                          aria-label={bookmarkedCourses.includes(course.doc_id) ? t('unbookmark') : t('bookmark')}
                          aria-pressed={bookmarkedCourses.includes(course.doc_id)}
                          className="absolute top-3 right-3 p-2 bg-white/90 dark:bg-gray-800/90 rounded-full hover:bg-white dark:hover:bg-gray-700 transition-all border border-gray-100 dark:border-gray-600"
                        >
                          {bookmarkedCourses.includes(course.doc_id) ? (
                            <BookmarkCheck className="w-4 h-4 text-[#99334C]" aria-hidden="true" />
                          ) : (
                            <Bookmark className="w-4 h-4 text-gray-600" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <div className="p-6">
                        <span className="inline-block px-3 py-1 bg-[#99334C]/10 dark:bg-[#99334C]/20 text-[#99334C] dark:text-[#ff9daf] text-xs font-bold rounded-full mb-3">
                          {course.category ? categoryLabel(course.category) : t('uncategorized')}
                        </span>
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2 line-clamp-2 group-hover:text-[#99334C] dark:group-hover:text-[#ff9daf] transition-colors">
                          {course.doc_name}
                        </h3>
                        <p className="text-gray-600 dark:text-gray-400 text-sm mb-4 line-clamp-2">
                          {course.description || t('noDescription')}
                        </p>

                        {/* Statistiques : le chiffre est lu avec son libellé (« 12 téléchargements ») par les lecteurs d'écran */}
                        <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400 mb-4">
                          <span className="flex items-center gap-1">
                            <FileText className="w-3 h-3" aria-hidden="true" />
                            {t('pages', { count: course.pages || '?' })}
                          </span>
                          <span className="flex items-center gap-1" title={t('downloadsCount', { count: course.downloaded || 0 })}>
                            <Download className="w-3 h-3" aria-hidden="true" />
                            <span aria-hidden="true">{course.downloaded || 0}</span>
                            <span className="sr-only">{t('downloadsCount', { count: course.downloaded || 0 })}</span>
                          </span>
                          <span className="flex items-center gap-1" title={t('viewsCount', { count: course.consult || 0 })}>
                            <Eye className="w-3 h-3" aria-hidden="true" />
                            <span aria-hidden="true">{course.consult || 0}</span>
                            <span className="sr-only">{t('viewsCount', { count: course.consult || 0 })}</span>
                          </span>
                          <span className={`flex items-center gap-1 ${course.isLiked ? 'text-rose-500 font-bold' : ''}`} title={t('likesCount', { count: course.likes || 0 })}>
                            <Heart className={`w-3 h-3 ${course.isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
                            <span aria-hidden="true">{course.likes || 0}</span>
                            <span className="sr-only">{t('likesCount', { count: course.likes || 0 })}</span>
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-gray-700">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-[#99334C]/10 dark:bg-[#99334C]/20 rounded-full flex items-center justify-center">
                              <User className="w-4 h-4 text-[#99334C] dark:text-[#ff9daf]" aria-hidden="true" />
                            </div>
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{course.author || t('unknownAuthor')}</span>
                          </div>
                          <div className="flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400">
                            <Calendar className="w-4 h-4" aria-hidden="true" />
                            <span>{new Date(course.published_at).toLocaleDateString(locale)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                /* List View */
                <div className="space-y-4">
                  {filteredCourses.map((course) => (
                    <div key={course.doc_id} className="bg-white dark:bg-gray-800 rounded-xl shadow-md hover:shadow-lg transition-all border border-gray-100 dark:border-gray-700 p-6 flex flex-col sm:flex-row gap-6">
                      <div className="w-32 h-32 rounded-xl flex-shrink-0 overflow-hidden border border-gray-100 dark:border-gray-600 shadow-sm">
                        {course.cover_image ? (
                          <img
                            src={course.cover_image}
                            alt={course.doc_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#99334C]/10 to-[#99334C]/30 flex items-center justify-center">
                            <BookOpen className="w-10 h-10 text-[#99334C] opacity-60" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2 mb-2">
                              <span className="px-2 py-0.5 bg-[#99334C]/10 dark:bg-[#99334C]/20 text-[#99334C] dark:text-[#ff9daf] text-xs font-bold rounded-full">
                                {course.category ? categoryLabel(course.category) : t('uncategorized')}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${getLevelColor(course.level)}`}>
                                {levelLabel(course.level)}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1 hover:text-[#99334C] dark:hover:text-[#ff9daf] transition-colors">
                              {course.doc_name}
                            </h3>
                            <p className="text-gray-600 dark:text-gray-400 text-sm line-clamp-2 mb-3">
                              {course.description || t('noDescription')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleViewCourse(course.doc_id)}
                              className="px-4 py-2 bg-[#99334C] text-white rounded-lg hover:bg-[#7a283d] transition-all flex items-center gap-2"
                            >
                              <Eye className="w-4 h-4" aria-hidden="true" />
                              {t('read')}
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleDownloadCourse(course.doc_id); }}
                              type="button"
                              disabled={downloadingId === course.doc_id}
                              className="p-2 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400 transition-all disabled:opacity-50"
                              title={t('download')}
                              aria-label={t('download')}
                            >
                              {downloadingId === course.doc_id ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : (
                                <Download className="w-5 h-5" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              onClick={(e) => handleToggleLike(course.doc_id, e)}
                              className={`p-2 border rounded-lg transition-all ${course.isLiked
                                ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800 text-rose-500'
                                : 'border-gray-200 dark:border-gray-700 text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                }`}
                              type="button"
                              title={course.isLiked ? t('unlike') : t('like')}
                              aria-label={course.isLiked ? t('unlike') : t('like')}
                              aria-pressed={!!course.isLiked}
                            >
                              <Heart className={`w-5 h-5 ${course.isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-6 text-sm text-gray-500 dark:text-gray-400">
                          <span className="flex items-center gap-1">
                            <User className="w-4 h-4" aria-hidden="true" />
                            {course.author || t('unknownAuthor')}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" aria-hidden="true" />
                            {new Date(course.published_at).toLocaleDateString(locale)}
                          </span>
                          <span className="flex items-center gap-1">
                            <FileText className="w-4 h-4" aria-hidden="true" />
                            {t('pages', { count: course.pages || '?' })}
                          </span>
                          <span className="flex items-center gap-1">
                            <Download className="w-4 h-4" aria-hidden="true" />
                            {t('downloadsCount', { count: course.downloaded || 0 })}
                          </span>
                          <span className={`flex items-center gap-1 ${course.isLiked ? 'text-rose-500 font-medium' : ''}`}>
                            <Heart className={`w-4 h-4 ${course.isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
                            {t('likesCount', { count: course.likes || 0 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Top Creators Section */}
      <section className="py-12 px-6 bg-gray-50 dark:bg-gray-950 border-t border-gray-200 dark:border-gray-800 transition-colors">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <Star className="w-8 h-8 text-[#99334C] dark:text-[#ff9daf]" />
              {t('topCreators')}
            </h2>
            <Link
              href="/creators"
              className="text-[#99334C] font-bold hover:underline flex items-center gap-2"
            >
              {t('seeAll')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            {t('topCreatorsDesc')}
          </div>

          <TopCreatorsList />
        </div>
      </section>

    </div >
  );
};

const TopCreatorsList = () => {
  const t = useTranslations('library');
  const [creators, setCreators] = React.useState<any[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    const fetchCreators = async () => {
      try {
        const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');
        const response = await fetch(`${API_BASE_URL}/api/creators/top`);
        const data = await response.json();
        if (data.success) {
          setCreators(Array.isArray(data.data) ? data.data : []);
        }
      } catch (error) {
        console.error("Error loading creators", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchCreators();
  }, []);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-white p-6 rounded-2xl border border-gray-100 flex items-center gap-4">
            <SkeletonAvatar size="lg" />
            <div className="flex-1 space-y-2">
              <Skeleton variant="text" height={16} width="70%" />
              <Skeleton variant="text" height={12} width="40%" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
      {creators.map((creator, index) => (
        // Vrai lien (et non une <div> cliquable) : atteignable au clavier et annoncé comme lien par les lecteurs d'écran
        <Link
          key={creator.id}
          href={`/profile/${creator.id}`}
          className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-all cursor-pointer flex items-center gap-4 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#99334C]"
        >
          <div className="relative">
            <div aria-hidden="true" className="w-16 h-16 bg-gray-100 dark:bg-gray-900 rounded-full flex items-center justify-center text-xl font-bold text-gray-600 dark:text-gray-400 group-hover:bg-[#99334C] group-hover:text-white transition-colors">
              {creator.name.split(' ').map((n: any) => n[0]).join('')}
            </div>
            <div className="absolute -top-2 -right-2 w-6 h-6 bg-yellow-400 rounded-full flex items-center justify-center text-xs font-bold shadow-sm">
              #{index + 1}
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-gray-900 dark:text-white truncate group-hover:text-[#99334C] dark:group-hover:text-[#ff9daf] transition-colors">{creator.name}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{creator.role}</p>
            <div className="flex items-center gap-3 mt-2 text-xs font-medium text-gray-400">
              <span className="flex items-center gap-1">
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span aria-hidden="true">{creator.stats.views}</span>
                <span className="sr-only">{t('viewsCount', { count: creator.stats.views })}</span>
              </span>
              <span className="flex items-center gap-1">
                <Star className="w-3 h-3" aria-hidden="true" />
                <span aria-hidden="true">{creator.stats.likes}</span>
                <span className="sr-only">{t('likesCount', { count: creator.stats.likes })}</span>
              </span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
};

export default LibraryPage;
