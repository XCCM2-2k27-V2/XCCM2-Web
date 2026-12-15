"use client";

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/context/AuthContext';
import {
  User, Mail, X,
  Briefcase,
  Building2,
  Calendar,
  Edit3,
  Save,
  Award, BookOpen, Eye, Download, TrendingUp, Box, Clock,
  ChevronRight, LogOut, Settings, Plus, Layout, Heart, Trash2
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { getCookie } from '@/lib/cookies';
import { vaultService, VaultItem } from '@/services/vaultService';
import { authService } from '@/services/authService';
import { getAuthHeaders } from '@/lib/apiHelper';
import toast from 'react-hot-toast';
import { documentService, Document } from '@/services/documentService';
import ConfirmationModal from '@/components/UI/ConfirmationModal';

// Limite inchangée par rapport à l'ancienne version (seuls les textes sont traduits).
const MAX_PROFILE_PICTURE_MB = 5;

const AccountPage = () => {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  // Langue de l'interface : sert à écrire les dates et les nombres comme le lecteur les attend.
  const locale = useLocale();
  const { user, isLoading, refreshUser } = useAuth();
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [formData, setFormData] = useState({
    firstname: user?.firstname || '',
    lastname: user?.lastname || '',
    email: user?.email || '',
    occupation: user?.occupation || '',
    org: user?.org || '',
  });

  const [newProfilePicture, setNewProfilePicture] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // New States for Publications
  const [activeTab, setActiveTab] = useState<'general' | 'publications'>('general');
  const [publishedDocs, setPublishedDocs] = useState<any[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [showUnpublishModal, setShowUnpublishModal] = useState(false);
  const [docToUnpublish, setDocToUnpublish] = useState<Document | null>(null);
  const [isUnpublishing, setIsUnpublishing] = useState(false);

  // Synchroniser le formulaire quand les données utilisateur arrivent
  React.useEffect(() => {
    if (user && !isEditing) {
      setFormData({
        firstname: user.firstname || '',
        lastname: user.lastname || '',
        email: user.email || '',
        occupation: user.occupation || '',
        org: user.org || '',
      });
    }
  }, [user, isEditing]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > MAX_PROFILE_PICTURE_MB * 1024 * 1024) {
        setError(t('imageTooLarge', { max: MAX_PROFILE_PICTURE_MB }));
        return;
      }
      setNewProfilePicture(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  // State pour les statistiques
  const [stats, setStats] = useState({
    coursCreated: 0,
    coursViews: 0,
    coursDownloads: 0,
    likes: 0,
    recentActivities: [] as any[],
  });
  // On garde la DATE (et non le texte « mars 2025 ») : elle est mise en forme à l'affichage,
  // dans la langue courante. Avant, le texte était figé en français dès le chargement.
  const [memberSinceDate, setMemberSinceDate] = useState<string | null>(user?.created_at ?? null);

  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [loadingVault, setLoadingVault] = useState(false);
  const [showAllActivity, setShowAllActivity] = useState(false);

  // Fetch stats on mount
  React.useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = authService.getAuthToken();
        if (!token) return;

        const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');

        const response = await fetch(`${API_BASE_URL}/api/user/stats`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-user-id': user?.user_id || ''
          }
        });

        if (!response.ok) {
          throw new Error(`Erreur HTTP: ${response.status}`);
        }

        const data = await response.json();
        if (data.success) {
          setStats(prev => ({
            ...prev,
            coursCreated: data.data.totalCoursesCreated,
            coursViews: data.data.totalViewsOnPublishedCourses,
            coursDownloads: data.data.totalDownloadsOnPublishedCourses,
            likes: data.data.totalLikesOnPublishedCourses,
            recentActivities: data.data.recentActivities || [],
          }));
          if (data.data.createdAt) setMemberSinceDate(data.data.createdAt);
        }
      } catch (error) {
        console.error("Error loading stats", error);
        // Ne pas afficher d'erreur visible pour l'utilisateur, garder les valeurs par défaut
      }
    };
    if (user) {
      fetchStats();
      fetchVault();
      fetchPublishedDocs();
    }
  }, [user]);

  const fetchPublishedDocs = async () => {
    if (!user?.user_id) return;
    try {
      setLoadingDocs(true);
      const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');
      const response = await fetch(`${API_BASE_URL}/api/users/${user.user_id}`);
      const data = await response.json();

      if (data.success && data.data.projects) {
        // Aligner sur la structure /profile (déjà filtré par le backend)
        setPublishedDocs(data.data.projects);
      }
    } catch (err) {
      console.error("Error fetching published projects:", err);
    } finally {
      setLoadingDocs(false);
    }
  };

  const fetchVault = async () => {
    try {
      setLoadingVault(true);
      const items = await vaultService.getVaultItems();
      setVaultItems(items);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingVault(false);
    }
  };

  const handleRemoveFromVault = async (id: string) => {
    try {
      await vaultService.removeFromVault(id);
      setVaultItems(prev => prev.filter(i => i.id !== id));
      toast.success(t('vaultRemoved'));
    } catch (err: any) {
      toast.error(err.message || t('vaultRemoveFailed'));
    }
  };

  // Mock activity (could be replaced by API if needed, but keeping simple for now)


  /* ... handlers ... */
  // (Handlers kept as is)
  const handleEdit = () => {
    setIsEditing(true);
    setError('');
    setSuccess('');
  };

  const handleCancel = () => {
    setIsEditing(false);
    setFormData({
      lastname: user?.lastname || '',
      firstname: user?.firstname || '',
      email: user?.email || '',
      occupation: user?.occupation || '',
      org: user?.org || '',
    });
    setNewProfilePicture(null);
    setPreviewUrl(null);
    setError('');
  };

  const handleSave = async () => {
    setIsSaving(true);
    setError('');
    setSuccess('');

    try {
      const token = getCookie('auth_token');
      if (!token) throw new Error(t('notAuthenticated'));

      const updateData = new FormData();
      updateData.append('firstname', formData.firstname);
      updateData.append('lastname', formData.lastname);
      // updateData.append('email', formData.email); // Email update restricted for now
      updateData.append('occupation', formData.occupation);
      updateData.append('org', formData.org);

      if (newProfilePicture) {
        updateData.append('profile_picture', newProfilePicture);
      }

      const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');

      const response = await fetch(`${API_BASE_URL}/api/user/profile`, {
        method: 'PUT',
        headers: {
          'Authorization': (getAuthHeaders() as Record<string, string>).Authorization,
          // Pas de Content-Type pour FormData
        },
        body: updateData,
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        // Message de l'API (module 11) ; à défaut, texte traduit par défaut.
        throw new Error(data.message || t('updateFailed'));
      }

      await refreshUser();
      setIsEditing(false);
      setSuccess(t('profileUpdated'));

      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || t('profileUpdateFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnpublishClick = (doc: Document) => {
    setDocToUnpublish(doc);
    setShowUnpublishModal(true);
  };

  const confirmUnpublish = async () => {
    if (!docToUnpublish) return;
    try {
      setIsUnpublishing(true);
      await documentService.unpublishDocument(docToUnpublish.doc_id);
      toast.success(t('unpublished'));

      // Refetch the list to ensure we have the latest data
      await fetchPublishedDocs();

      setShowUnpublishModal(false);
    } catch (err: any) {
      toast.error(err.message || t('unpublishFailed'));
    } finally {
      setIsUnpublishing(false);
      setDocToUnpublish(null);
    }
  };

  const handlePublicProfile = () => {
    if (user?.user_id) {
      router.push(`/profile/${user.user_id}`);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center" role="status">
          <div className="w-16 h-16 border-4 border-[#99334C] border-t-transparent rounded-full animate-spin mx-auto mb-4" aria-hidden="true"></div>
          <p className="text-gray-600">{tc('loading')}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    router.push('/login');
    return null;
  }

  const displayedActivities = showAllActivity
    ? stats.recentActivities
    : stats.recentActivities.slice(0, 5);

  const memberSince = memberSinceDate
    ? new Date(memberSinceDate).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
    : t('recently');

  // Nom complet des types d'éléments du coffre-fort (l'abréviation PT/CH/PA/NO reste affichée).
  const vaultTypeLabel: Record<string, string> = {
    part: t('typePart'),
    chapter: t('typeChapter'),
    paragraph: t('typeParagraph'),
    notion: t('typeNotion'),
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white py-6 md:py-12 px-4 md:px-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-2">{t('title')}</h1>
            <p className="text-gray-600">{t('subtitle')}</p>
          </div>
          <button
            onClick={handlePublicProfile}
            className="w-full md:w-auto px-4 py-2.5 text-[#99334C] border border-[#99334C] rounded-xl hover:bg-[#99334C] hover:text-white transition-all flex items-center justify-center gap-2 font-semibold"
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
            {t('viewPublicProfile')}
          </button>
        </div>

        {/* Messages */}
        {error && (
          <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        )}

        {success && (
          <div role="status" className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl">
            <p className="text-green-700 text-sm">{success}</p>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex border-b border-gray-200 mb-8 gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            aria-current={activeTab === 'general' ? 'true' : undefined}
            className={`pb-4 text-sm font-bold transition-all relative ${activeTab === 'general' ? 'text-[#99334C]' : 'text-gray-400 hover:text-gray-600'}`}
          >
            {t('tabGeneral')}
            {activeTab === 'general' && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-1 bg-[#99334C] rounded-full" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('publications')}
            aria-current={activeTab === 'publications' ? 'true' : undefined}
            className={`pb-4 text-sm font-bold transition-all relative ${activeTab === 'publications' ? 'text-[#99334C]' : 'text-gray-400 hover:text-gray-600'}`}
          >
            {t('tabPublications')}
            <span className="ml-2 px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full text-[10px]">{publishedDocs.length}</span>
            {activeTab === 'publications' && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-1 bg-[#99334C] rounded-full" />}
          </button>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Colonne gauche - Contenu Variable */}
          <div className="lg:col-span-2 space-y-6">
            {activeTab === 'general' ? (
              <>
                {/* Carte Profil */}
                <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">

                  {/* Header de la carte */}
                  <div className="bg-gradient-to-r from-[#99334C] to-[#7a283d] p-4 md:p-6 text-white">
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                        <div className="relative group">
                          <div className="w-20 h-20 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center text-3xl font-bold overflow-hidden border-2 border-white/50">
                            {(previewUrl || user.profile_picture) ? (
                              <img
                                src={previewUrl || `${process.env.NEXT_PUBLIC_API_URL}${user.profile_picture}`}
                                alt={t('avatarAlt')}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span aria-hidden="true">{user.firstname?.[0]}{user.lastname?.[0]}</span>
                            )}
                          </div>

                          {isEditing && (
                            <label htmlFor="profile-update" className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full cursor-pointer opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                              <Edit3 className="w-6 h-6 text-white" aria-hidden="true" />
                              <span className="sr-only">{t('changePhoto')}</span>
                            </label>
                          )}
                          {/* « sr-only » et non « hidden » : un champ en display:none ne peut pas recevoir le focus au clavier */}
                          <input
                            type="file"
                            id="profile-update"
                            accept="image/*"
                            onChange={handleFileChange}
                            className="sr-only"
                            disabled={!isEditing}
                          />
                        </div>
                        <div>
                          <h2 className="text-2xl font-bold">{user.firstname} {user.lastname}</h2>
                          <p className="text-white/80">{user.email}</p>
                        </div>
                      </div>

                      {!isEditing && (
                        <button
                          onClick={handleEdit}
                          className="w-full sm:w-auto px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl hover:bg-white/30 transition-all flex items-center justify-center gap-2"
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                          <span>{t('edit')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Contenu de la carte */}
                  <div className="p-6 space-y-6">
                    {isEditing ? (
                      // Mode édition
                      <>
                        <div className="grid md:grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="account-lastname" className="block text-sm font-semibold text-gray-700 mb-2">
                              {t('lastName')}
                            </label>
                            <div className="relative">
                              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                              <input
                                type="text"
                                id="account-lastname"
                                value={formData.lastname}
                                onChange={(e) => setFormData({ ...formData, lastname: e.target.value })}
                                autoComplete="family-name"
                                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="account-firstname" className="block text-sm font-semibold text-gray-700 mb-2">
                              {t('firstName')}
                            </label>
                            <div className="relative">
                              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                              <input
                                type="text"
                                id="account-firstname"
                                value={formData.firstname}
                                onChange={(e) => setFormData({ ...formData, firstname: e.target.value })}
                                autoComplete="given-name"
                                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="account-email" className="block text-sm font-semibold text-gray-700 mb-2">
                            {t('email')}
                          </label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                            <input
                              type="email"
                              id="account-email"
                              value={formData.email}
                              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                              autoComplete="email"
                              className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="account-occupation" className="block text-sm font-semibold text-gray-700 mb-2">
                            {t('occupation')}
                          </label>
                          <div className="relative">
                            <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                            <input
                              type="text"
                              id="account-occupation"
                              value={formData.occupation}
                              onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                              autoComplete="organization-title"
                              className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                              placeholder={t('occupationPlaceholder')}
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="account-org" className="block text-sm font-semibold text-gray-700 mb-2">
                            {t('organization')}
                          </label>
                          <div className="relative">
                            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                            <input
                              type="text"
                              id="account-org"
                              value={formData.org}
                              onChange={(e) => setFormData({ ...formData, org: e.target.value })}
                              autoComplete="organization"
                              className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                              placeholder={t('organizationPlaceholder')}
                            />
                          </div>
                        </div>

                        <div className="flex gap-3 pt-4">
                          <button
                            onClick={handleSave}
                            disabled={isSaving}
                            aria-busy={isSaving}
                            className="flex-1 bg-[#99334C] text-white py-3 rounded-xl font-semibold hover:bg-[#7a283d] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isSaving ? (
                              <>
                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                                <span>{t('saving')}</span>
                              </>
                            ) : (
                              <>
                                <Save className="w-5 h-5" aria-hidden="true" />
                                <span>{t('save')}</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={handleCancel}
                            disabled={isSaving}
                            className="flex-1 border-2 border-gray-300 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <X className="w-5 h-5" aria-hidden="true" />
                            <span>{tc('cancel')}</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      // Mode lecture
                      <div className="space-y-4">
                        <div className="grid md:grid-cols-2 gap-4">
                          <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                            <User className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                            <div>
                              <p className="text-sm text-gray-500">{t('fullName')}</p>
                              <p className="font-semibold text-gray-900">{user.firstname} {user.lastname}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                            <Mail className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                            <div>
                              <p className="text-sm text-gray-500">{t('email')}</p>
                              <p className="font-semibold text-gray-900">{user.email}</p>
                            </div>
                          </div>

                          {user.occupation && (
                            <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                              <Briefcase className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                              <div>
                                <p className="text-sm text-gray-500">{t('occupation')}</p>
                                <p className="font-semibold text-gray-900">{user.occupation}</p>
                              </div>
                            </div>
                          )}

                          {user.org && (
                            <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                              <Building2 className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                              <div>
                                <p className="text-sm text-gray-500">{t('organization')}</p>
                                <p className="font-semibold text-gray-900">{user.org}</p>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                            <Calendar className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                            <div>
                              <p className="text-sm text-gray-500">{t('memberSince')}</p>
                              <p className="font-semibold text-gray-900">{memberSince}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Activité récente */}
                <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
                  <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                    <Clock className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
                    {t('recentActivity')}
                  </h3>

                  <div className="space-y-4">
                    {displayedActivities.length > 0 ? (
                      <>
                        {displayedActivities.map((activity, index) => (
                          <div key={index} className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-all">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${activity.type === 'project' ? 'bg-blue-100' :
                              activity.type === 'comment' ? 'bg-green-100' :
                                activity.type === 'like' ? 'bg-red-100' : 'bg-purple-100'
                              }`}>
                              {activity.type === 'project' && <Briefcase className="w-5 h-5 text-blue-600" aria-hidden="true" />}
                              {activity.type === 'comment' && <Mail className="w-5 h-5 text-green-600" aria-hidden="true" />}
                              {activity.type === 'like' && <Eye className="w-5 h-5 text-red-600" aria-hidden="true" />}
                              {activity.type === 'invitation' && <Mail className="w-5 h-5 text-purple-600" aria-hidden="true" />}
                            </div>
                            <div className="flex-1">
                              <p className="text-sm font-bold text-gray-900">{activity.title}</p>
                              <p className="text-xs text-gray-500">{activity.description}</p>
                            </div>
                            <div className="text-xs text-gray-400 whitespace-nowrap">
                              {new Date(activity.timestamp).toLocaleDateString(locale)}
                            </div>
                          </div>
                        ))}

                        {stats.recentActivities.length > 5 && (
                          <button
                            onClick={() => setShowAllActivity(!showAllActivity)}
                            aria-expanded={showAllActivity}
                            className="w-full py-2.5 text-sm font-semibold text-[#99334C] hover:bg-[#99334C]/5 rounded-xl transition-all border border-[#99334C]/20 flex items-center justify-center gap-2"
                          >
                            {showAllActivity ? t('showLess') : t('showMore')}
                            <ChevronRight className={`w-4 h-4 transition-transform ${showAllActivity ? '-rotate-90' : 'rotate-90'}`} aria-hidden="true" />
                          </button>
                        )}
                      </>
                    ) : (
                      <p className="text-gray-500 text-center py-4">{t('noActivity')}</p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              /* Onglet Mes Projets Publiés */
              <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden min-h-[400px]">
                <div className="p-6 border-b border-gray-50">
                  <h3 className="text-xl font-bold text-gray-900">{t('managePublications')}</h3>
                  <p className="text-sm text-gray-500">{t('publicationsHint')}</p>
                </div>

                <div className="p-6">
                  {loadingDocs ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-4" role="status">
                      <div className="w-10 h-10 border-4 border-[#99334C]/20 border-t-[#99334C] rounded-full animate-spin" aria-hidden="true" />
                      <p className="text-gray-400 text-sm">{t('loadingProjects')}</p>
                    </div>
                  ) : publishedDocs.length > 0 ? (
                    <div className="grid sm:grid-cols-2 gap-4">
                      {publishedDocs.map((project: any) => (
                        <div key={project.pr_id} className="group border border-gray-100 rounded-2xl p-4 hover:border-[#99334C]/30 hover:bg-[#99334C]/5 transition-all flex flex-col">
                          <div className="aspect-video bg-gray-100 rounded-xl mb-4 overflow-hidden relative">
                            {project.cover_image ? (
                              <img src={project.cover_image} alt={project.pr_name} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#99334C]/10 to-[#99334C]/5">
                                <BookOpen className="w-10 h-10 text-[#99334C]/30" aria-hidden="true" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1">
                            <h4 className="font-bold text-gray-900 mb-1 line-clamp-1">{project.pr_name}</h4>
                            <div className="flex items-center gap-3 text-[10px] text-gray-400 mb-4">
                              <span className="flex items-center gap-1">
                                <Eye size={12} aria-hidden="true" />
                                <span aria-hidden="true">{project.views || 0}</span>
                                <span className="sr-only">{t('views', { count: project.views || 0 })}</span>
                              </span>
                              <span className="flex items-center gap-1">
                                <Heart size={12} aria-hidden="true" />
                                <span aria-hidden="true">{project.likes || 0}</span>
                                <span className="sr-only">{t('likes', { count: project.likes || 0 })}</span>
                              </span>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => router.push(`/book-reader?docId=${project.documents?.[0]?.doc_id || ''}`)}
                              aria-label={t('viewProject', { name: project.pr_name })}
                              className="flex-1 py-2 text-xs font-bold bg-white text-gray-700 border border-gray-200 rounded-lg hover:border-[#99334C] hover:text-[#99334C] transition-all"
                            >
                              {t('view')}
                            </button>
                            <button
                              onClick={() => project.documents?.[0]?.doc_id && handleUnpublishClick(project.documents[0])}
                              aria-label={t('unpublishProject', { name: project.pr_name })}
                              className="px-3 py-2 text-xs font-bold text-red-500 hover:bg-red-50 rounded-lg transition-all border border-transparent hover:border-red-100"
                            >
                              {t('unpublish')}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                      <Layout className="w-16 h-16 text-gray-200 mb-4" aria-hidden="true" />
                      <h4 className="font-bold text-gray-900 mb-2">{t('noPublished')}</h4>
                      <p className="text-gray-500 text-sm max-w-xs mx-auto mb-6">{t('noPublishedHint')}</p>
                      <button
                        onClick={() => router.push('/edit-home')}
                        className="px-6 py-2.5 bg-[#99334C] text-white rounded-xl font-bold hover:bg-[#7a283d] transition-all shadow-md"
                      >
                        {t('goToProjects')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mon Coffre-fort */}
            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <Box className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
                {t('vaultTitle')}
              </h3>

              {loadingVault ? (
                <div className="text-center py-4 text-gray-400" role="status">{tc('loading')}</div>
              ) : (
                <div className="space-y-4">
                  {vaultItems.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {vaultItems.map((item) => (
                        <div key={item.id} className="border border-gray-200 rounded-xl p-4 hover:border-[#99334C]/30 hover:bg-[#99334C]/5 transition-all group relative">
                          {/* focus:opacity-100 : le bouton reste visible quand on y arrive au clavier */}
                          <button
                            onClick={() => handleRemoveFromVault(item.id)}
                            className="absolute top-2 right-2 p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all"
                            title={t('vaultRemove')}
                            aria-label={t('vaultRemoveItem', { title: item.title })}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>

                          <div className="flex items-start gap-3">
                            <div className="p-2 bg-white rounded-lg border border-gray-100 shadow-sm text-[#99334C] shrink-0">
                              {item.type === 'part' && <span className="text-xs font-bold" aria-hidden="true">PT</span>}
                              {item.type === 'chapter' && <span className="text-xs font-bold" aria-hidden="true">CH</span>}
                              {item.type === 'paragraph' && <span className="text-xs font-bold" aria-hidden="true">PA</span>}
                              {item.type === 'notion' && <span className="text-xs font-bold" aria-hidden="true">NO</span>}
                              <span className="sr-only">{vaultTypeLabel[item.type]}</span>
                            </div>
                            <div>
                              <h4 className="font-bold text-gray-800 line-clamp-1 pr-6">{item.title}</h4>
                              <p className="text-xs text-gray-500 mt-1">
                                {t('vaultFrom', { source: item.source_doc_name || t('vaultUnknownSource') })}
                              </p>
                              <p className="text-[10px] text-gray-400 mt-0.5">
                                {t('vaultAddedOn', { date: new Date(item.added_at).toLocaleDateString(locale) })}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 bg-gray-50 rounded-xl border-dashed border-2 border-gray-200">
                      <Box className="w-10 h-10 text-gray-300 mx-auto mb-2" aria-hidden="true" />
                      <p className="text-gray-500 font-medium">{t('vaultEmpty')}</p>
                      <p className="text-xs text-gray-400 mt-1">{t('vaultEmptyHint')}</p>
                      <button
                        onClick={() => router.push('/library')}
                        className="mt-4 px-4 py-2 text-sm text-[#99334C] font-medium hover:underline"
                      >
                        {t('goToLibrary')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Colonne droite - Statistiques */}
          <div className="space-y-6">
            {/* Statistiques */}
            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <TrendingUp className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
                {t('statsTitle')}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4">
                <div className="p-4 bg-gradient-to-br from-[#99334C]/10 to-[#99334C]/5 rounded-xl text-center sm:text-left">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">{t('statProjects')}</span>
                    <BookOpen className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                  </div>
                  <p className="text-3xl font-bold text-[#99334C]">{stats.coursCreated}</p>
                </div>

                <div className="p-4 bg-blue-50 rounded-xl text-center sm:text-left">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">{t('statViews')}</span>
                    <Eye className="w-5 h-5 text-blue-600" aria-hidden="true" />
                  </div>
                  <p className="text-3xl font-bold text-blue-600">{stats.coursViews.toLocaleString(locale)}</p>
                </div>

                <div className="p-4 bg-green-50 rounded-xl text-center sm:text-left">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">{t('statDownloads')}</span>
                    <Download className="w-5 h-5 text-green-600" aria-hidden="true" />
                  </div>
                  <p className="text-3xl font-bold text-green-600">{stats.coursDownloads.toLocaleString(locale)}</p>
                </div>
                <div className="p-4 bg-pink-50 rounded-xl text-center sm:text-left">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">{t('statLikes')}</span>
                    <Heart className="w-5 h-5 text-pink-600" aria-hidden="true" />
                  </div>
                  <p className="text-3xl font-bold text-pink-600">{stats.likes.toLocaleString(locale)}</p>
                </div>
              </div>
            </div>


            {/* Badge */}
            <div className="bg-gradient-to-br from-[#99334C] to-[#7a283d] rounded-2xl shadow-lg p-6 text-white">
              <div className="flex items-center gap-3 mb-4">
                <Award className="w-8 h-8" aria-hidden="true" />
                <div>
                  <h3 className="text-xl font-bold">{t('badgeTitle')}</h3>
                  <p className="text-white/80 text-sm">{t('badgeSubtitle')}</p>
                </div>
              </div>
              <p className="text-white/90 text-sm">
                {t('badgeText')}
              </p>
            </div>

            {/* Actions rapides */}
            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">{t('quickActions')}</h3>
              <div className="space-y-3">
                <button
                  onClick={() => router.push('/edit-home')}
                  className="w-full px-4 py-3 bg-[#99334C] text-white rounded-xl font-semibold hover:bg-[#7a283d] transition-all"
                >
                  {t('createCourse')}
                </button>
                <button
                  onClick={() => router.push('/settings')}
                  className="w-full px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-all"
                >
                  {t('settings')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <ConfirmationModal
        isOpen={showUnpublishModal}
        onClose={() => setShowUnpublishModal(false)}
        onConfirm={confirmUnpublish}
        isLoading={isUnpublishing}
        title={t('unpublishTitle')}
        message={t('unpublishMessage', { name: docToUnpublish?.doc_name ?? '' })}
        confirmText={t('unpublish')}
        variant="danger"
      />
    </div>
  );
};

export default AccountPage;
