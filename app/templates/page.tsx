"use client";

import { PAGES, withQuery } from '@/lib/routes';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { projectService } from '@/services/projectService';
import { structureService } from '@/services/structureService';
import { useAuth } from '@/context/AuthContext';
import { getTemplateStructure } from './TemplateData';
import {
  BookTemplate,
  Search,
  Filter,
  Download,
  Eye,
  Star,
  BookOpen,
  GraduationCap,
  Code,
  Palette,
  Microscope,
  Calculator,
  Globe,
  Music,
  Heart,
  Briefcase,
  CheckCircle,
  TrendingUp,
  Users,
  Loader2
} from 'lucide-react';

// Les textes d'un template (nom, description) et les libellés de catégorie / niveau ne sont plus écrits ici :
// ils viennent du catalogue « templateCatalog » (messages/fr.json et en.json) grâce au « slug ».
// « category » et « difficulty » sont des identifiants stables (pas des mots français), ce qui permet
// de filtrer correctement quelle que soit la langue affichée.
type Difficulty = 'beginner' | 'intermediate' | 'advanced';

interface Template {
  id: number;
  slug: string;
  category: string;
  icon: any;
  parts: number;
  chapters: number;
  difficulty: Difficulty;
  rating: number;
  downloads: number;
  author: string;
  preview?: string;
}

import toast from 'react-hot-toast';

const TemplatesPage = () => {
  const router = useRouter();
  const t = useTranslations('templatesPage');
  const locale = useLocale();
  const tCatalog = useTranslations('templateCatalog');
  const tc = useTranslations('common');
  const { user, isAuthenticated, isLoading: authLoading } = useAuth(); // Auth protection
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [creatingTemplateId, setCreatingTemplateId] = useState<number | null>(null);

  // Redirect if not authenticated
  React.useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push(PAGES.login);
    }
  }, [authLoading, isAuthenticated, router]);

  const categories = [
    { slug: 'all', icon: BookOpen, color: 'gray' },
    { slug: 'computing', icon: Code, color: 'blue' },
    { slug: 'science', icon: Microscope, color: 'green' },
    { slug: 'math', icon: Calculator, color: 'purple' },
    { slug: 'languages', icon: Globe, color: 'orange' },
    { slug: 'arts', icon: Palette, color: 'pink' },
    { slug: 'music', icon: Music, color: 'indigo' },
    { slug: 'medicine', icon: Heart, color: 'red' },
    { slug: 'business', icon: Briefcase, color: 'amber' }
  ];

  const difficultyLevels: Array<'all' | Difficulty> = ['all', 'beginner', 'intermediate', 'advanced'];

  // « id » reste inchangé : il sert à retrouver la structure du cours (getTemplateStructure).
  const templates: Template[] = [
    { id: 1, slug: 'university', category: 'computing', icon: GraduationCap, parts: 5, chapters: 12, difficulty: 'intermediate', rating: 4.8, downloads: 1240, author: "XCCM2 Team" },
    { id: 2, slug: 'tutorial', category: 'computing', icon: Code, parts: 3, chapters: 8, difficulty: 'beginner', rating: 4.9, downloads: 2100, author: "XCCM2 Team" },
    { id: 3, slug: 'professional', category: 'business', icon: Briefcase, parts: 4, chapters: 10, difficulty: 'intermediate', rating: 4.7, downloads: 890, author: "XCCM2 Team" },
    { id: 4, slug: 'math', category: 'math', icon: Calculator, parts: 6, chapters: 15, difficulty: 'advanced', rating: 4.6, downloads: 750, author: "XCCM2 Team" },
    { id: 5, slug: 'language', category: 'languages', icon: Globe, parts: 4, chapters: 12, difficulty: 'beginner', rating: 4.8, downloads: 1560, author: "XCCM2 Team" },
    { id: 6, slug: 'science', category: 'science', icon: Microscope, parts: 5, chapters: 10, difficulty: 'intermediate', rating: 4.5, downloads: 620, author: "XCCM2 Team" },
    { id: 7, slug: 'creative', category: 'arts', icon: Palette, parts: 3, chapters: 6, difficulty: 'beginner', rating: 4.9, downloads: 980, author: "XCCM2 Team" },
    { id: 8, slug: 'medicine', category: 'medicine', icon: Heart, parts: 7, chapters: 18, difficulty: 'advanced', rating: 4.7, downloads: 1120, author: "XCCM2 Team" },
    { id: 9, slug: 'express', category: 'computing', icon: TrendingUp, parts: 2, chapters: 4, difficulty: 'beginner', rating: 4.6, downloads: 1850, author: "XCCM2 Team" }
  ];

  // La recherche porte sur le texte affiché dans la langue courante.
  const templateName = (template: Template) => tCatalog(`items.${template.slug}.name`);
  const templateDescription = (template: Template) => tCatalog(`items.${template.slug}.description`);

  const filteredTemplates = templates.filter((template) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch = templateName(template).toLowerCase().includes(query) ||
      templateDescription(template).toLowerCase().includes(query);
    const matchesCategory = selectedCategory === 'all' || template.category === selectedCategory;
    const matchesDifficulty = selectedDifficulty === 'all' || template.difficulty === selectedDifficulty;

    return matchesSearch && matchesCategory && matchesDifficulty;
  });

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'beginner':
        return 'bg-green-100 text-green-700';
      case 'intermediate':
        return 'bg-amber-100 text-amber-700';
      case 'advanced':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };
  const handleUseTemplate = async (templateId: number, templateName: string) => {
    if (creatingTemplateId) return; // Prevent double click

    try {
      setCreatingTemplateId(templateId);

      // 1. Create the project
      // Note: In a real app, we might ask for a specific name via a modal.
      // Here we append a timestamp to make it unique and identifiable.
      const timestamp = Date.now();
      const newProjectName = `${templateName} ${timestamp}`;
      const newProject = await projectService.createProject({ pr_name: newProjectName });

      // 2. Get Structure Data
      const structure = getTemplateStructure(templateId, locale);

      // 3. Create Structure (Parts -> Chapters -> Paragraphs)
      // We do this sequentially to respect order and dependency, though Promise.all could be used for parallel sibling creation.

      for (let i = 0; i < structure.parts.length; i++) {
        const partData = structure.parts[i];

        // Create Part
        await structureService.createPart(newProject.pr_name, {
          part_title: partData.title,
          part_intro: partData.intro,
          part_number: i + 1
        });

        // Create Chapters for this Part
        if (partData.chapters) {
          for (let j = 0; j < partData.chapters.length; j++) {
            const chapData = partData.chapters[j];
            await structureService.createChapter(newProject.pr_name, partData.title, {
              chapter_title: chapData.title,
              chapter_number: j + 1
            });

            // Create Paragraphs for this Chapter
            if (chapData.paragraphs) {
              for (let k = 0; k < chapData.paragraphs.length; k++) {
                const paraData = chapData.paragraphs[k];
                await structureService.createParagraph(newProject.pr_name, partData.title, chapData.title, {
                  para_name: paraData.name,
                  para_number: k + 1
                });
              }
            }
          }
        }
      }

      toast.success(t('created'));

      // 4. Redirect to Editor
      router.push(withQuery(PAGES.edit, `projectName=${encodeURIComponent(newProject.pr_name)}`));

    } catch (error: any) {
      console.error("Error creating template project:", error);
      toast.error(t('failed', { message: error.message || t('unknownError') }));
    } finally {
      setCreatingTemplateId(null);
    }
  };


  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" role="status">
        <Loader2 className="animate-spin w-8 h-8 text-[#99334C]" aria-hidden="true" />
        <span className="sr-only">{tc('loading')}</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-[#99334C] to-[#7a283d] text-white overflow-hidden py-20">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0" style={{
            backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)',
            backgroundSize: '30px 30px'
          }} />
        </div>

        <div className="relative max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-center gap-4 mb-6">
            <BookTemplate className="w-16 h-16" aria-hidden="true" />
          </div>
          <h1 className="text-5xl md:text-6xl font-bold mb-6 text-center">
            {t('heroTitle')}
          </h1>
          <div className="flex justify-center mb-8">
            <div className="h-1 w-32 bg-white/50 rounded-full relative">
              <div className="absolute inset-0 bg-white rounded-full animate-pulse"></div>
            </div>
          </div>
          <p className="text-xl text-white/90 max-w-3xl mx-auto leading-relaxed text-center">
            {t('heroSubtitle')}
          </p>
        </div>
      </section>

      {/* Filters Section */}
      <section className="py-12 px-6 bg-gray-50 border-b border-gray-200">
        <div className="max-w-7xl mx-auto">
          {/* Search Bar */}
          <div className="mb-6">
            <div className="relative max-w-2xl mx-auto">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchLabel')}
                className="w-full pl-12 pr-4 py-4 border border-gray-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all text-gray-900"
              />
            </div>
          </div>

          {/* Category Pills */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-3">
              <Filter className="w-5 h-5 text-gray-600" aria-hidden="true" />
              <span className="font-semibold text-gray-700">{t('categoriesTitle')}</span>
            </div>
            <div className="flex flex-wrap gap-3" role="group" aria-label={t('categoriesLabel')}>
              {categories.map((category) => {
                const IconComponent = category.icon;
                const isActive = selectedCategory === category.slug;
                return (
                  <button
                    key={category.slug}
                    onClick={() => setSelectedCategory(category.slug)}
                    aria-pressed={isActive}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl font-semibold transition-all ${isActive
                      ? 'bg-[#99334C] text-white shadow-lg'
                      : 'bg-white text-gray-700 border border-gray-300 hover:border-[#99334C] hover:text-[#99334C]'
                      }`}
                  >
                    <IconComponent className="w-5 h-5" aria-hidden="true" />
                    <span>{tCatalog(`category.${category.slug}`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty Filter */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-5 h-5 text-gray-600" aria-hidden="true" />
              <span className="font-semibold text-gray-700">{t('difficultyTitle')}</span>
            </div>
            <div className="flex flex-wrap gap-3" role="group" aria-label={t('difficultyLabel')}>
              {difficultyLevels.map((level) => (
                <button
                  key={level}
                  onClick={() => setSelectedDifficulty(level)}
                  aria-pressed={selectedDifficulty === level}
                  className={`px-4 py-2 rounded-xl font-semibold transition-all ${selectedDifficulty === level
                    ? 'bg-[#99334C] text-white shadow-lg'
                    : 'bg-white text-gray-700 border border-gray-300 hover:border-[#99334C] hover:text-[#99334C]'
                    }`}
                >
                  {level === 'all' ? tCatalog('category.all') : tCatalog(`difficulty.${level}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Templates Grid */}
      <section className="py-12 px-6">
        <div className="max-w-7xl mx-auto">
          {/* Results Count : annoncé aux lecteurs d'écran à chaque changement de filtre */}
          <div className="mb-8 flex items-center justify-between">
            <p className="text-gray-600" role="status">
              <span className="font-bold text-gray-900">{filteredTemplates.length}</span>{' '}
              {t('resultCount', { count: filteredTemplates.length })}
            </p>
          </div>

          {/* Templates Grid */}
          {filteredTemplates.length === 0 ? (
            <div className="text-center py-20">
              <BookTemplate className="w-20 h-20 text-gray-300 mx-auto mb-4" aria-hidden="true" />
              <h3 className="text-2xl font-bold text-gray-900 mb-2">{t('noResultsTitle')}</h3>
              <p className="text-gray-600">{t('noResultsHint')}</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredTemplates.map((template) => {
                const IconComponent = template.icon;
                const name = templateName(template);
                return (
                  <div
                    key={template.id}
                    className="bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-2xl transition-all group"
                  >
                    {/* Header */}
                    <div className="bg-gradient-to-r from-[#99334C]/10 to-[#99334C]/5 p-6 border-b border-gray-100">
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-14 h-14 bg-[#99334C] rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                          <IconComponent className="w-7 h-7 text-white" aria-hidden="true" />
                        </div>
                        <div className="flex items-center gap-1">
                          <Star className="w-4 h-4 text-amber-500 fill-amber-500" aria-hidden="true" />
                          <span className="text-sm font-semibold text-gray-700" aria-hidden="true">{template.rating}</span>
                          <span className="sr-only">{t('ratingLabel', { rating: template.rating })}</span>
                        </div>
                      </div>

                      <h3 className="text-xl font-bold text-gray-900 mb-2">{name}</h3>
                      <div className="flex items-center gap-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getDifficultyColor(template.difficulty)}`}>
                          {tCatalog(`difficulty.${template.difficulty}`)}
                        </span>
                        <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-semibold">
                          {tCatalog(`category.${template.category}`)}
                        </span>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="p-6">
                      <p className="text-gray-700 mb-6 line-clamp-3">{templateDescription(template)}</p>

                      {/* Stats */}
                      <div className="grid grid-cols-3 gap-4 mb-6">
                        <div className="text-center p-3 bg-gray-50 rounded-xl">
                          <p className="text-2xl font-bold text-[#99334C] mb-1">{template.parts}</p>
                          <p className="text-xs text-gray-600">{t('statParts')}</p>
                        </div>
                        <div className="text-center p-3 bg-gray-50 rounded-xl">
                          <p className="text-2xl font-bold text-[#99334C] mb-1">{template.chapters}</p>
                          <p className="text-xs text-gray-600">{t('statChapters')}</p>
                        </div>
                        <div className="text-center p-3 bg-gray-50 rounded-xl">
                          <p className="text-2xl font-bold text-[#99334C] mb-1">{template.downloads}</p>
                          <p className="text-xs text-gray-600">{t('statUsed')}</p>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex gap-3">
                        <button
                          onClick={() => handleUseTemplate(template.id, name)}
                          disabled={creatingTemplateId !== null}
                          aria-busy={creatingTemplateId === template.id}
                          aria-label={creatingTemplateId === template.id ? t('creating') : t('useTemplate', { name })}
                          className="flex-1 bg-[#99334C] text-white py-3 rounded-xl font-semibold hover:bg-[#7a283d] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {creatingTemplateId === template.id ? (
                            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                          ) : (
                            <CheckCircle className="w-5 h-5" aria-hidden="true" />
                          )}
                          {creatingTemplateId === template.id ? t('creating') : t('use')}
                        </button>
                        {/* NB : ce bouton « Aperçu » n'a pas de gestionnaire dans le code d'origine (inchangé ici) :
                            on lui donne seulement un nom accessible. À brancher ou à retirer par le groupe. */}
                        <button
                          aria-label={t('preview', { name })}
                          title={t('preview', { name })}
                          className="px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-all"
                        >
                          <Eye className="w-5 h-5" aria-hidden="true" />
                        </button>
                      </div>

                      {/* Author */}
                      <div className="mt-4 pt-4 border-t border-gray-100 flex items-center gap-2 text-sm text-gray-500">
                        <Users className="w-4 h-4" aria-hidden="true" />
                        <span>{t('by', { author: template.author })}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 px-6 bg-gray-50">
        <div className="max-w-5xl mx-auto">
          <div className="bg-gradient-to-br from-[#99334C] to-[#7a283d] rounded-[40px] p-12 text-center text-white relative overflow-hidden">
            <div className="absolute inset-0 opacity-10">
              <div className="absolute inset-0" style={{
                backgroundImage: 'radial-gradient(circle, white 2px, transparent 2px)',
                backgroundSize: '40px 40px'
              }} />
            </div>

            <div className="relative z-10">
              <h3 className="text-3xl md:text-4xl font-bold mb-4">
                {t('ctaTitle')}
              </h3>
              <p className="text-xl text-white/90 mb-8">
                {t('ctaText')}
              </p>
              <button
                onClick={() => router.push(PAGES.editHome)}
                className="bg-white text-[#99334C] px-8 py-4 rounded-xl font-bold shadow-lg hover:shadow-xl transition-all hover:scale-105"
              >
                {t('ctaButton')}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default TemplatesPage;
