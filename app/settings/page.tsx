"use client";

import { PAGES, API_ROUTES, apiUrl } from '@/lib/routes';
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { normalizeTheme, type ThemeChoice } from '@/lib/theme';
import { useLanguage } from '@/context/LanguageContext';
import { Language, SUPPORTED_LANGUAGES, isSupportedLanguage } from '@/services/locales';
import {
  Settings as SettingsIcon,
  Bell,
  Shield,
  Eye,
  EyeOff,
  Globe,
  Moon,
  Sun,
  Monitor,
  Trash2,
  Save,
  AlertTriangle,
  Check,
  Lock,
  Mail,
  Smartphone
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders } from '@/lib/apiHelper';
import { useTranslations } from 'next-intl';

/**
 * Nom affiché de chaque langue du sélecteur.
 * Typé Record<Language, string> : TypeScript refuse de compiler si une langue
 * est ajoutée à SUPPORTED_LANGUAGES sans nom ici, et le sélecteur ne peut plus
 * proposer une langue que l'API refuse (l'ancienne option « Español » bloquait
 * l'enregistrement de toute la page : PUT /api/user/settings répondait 400).
 */
const LANGUAGE_NAMES: Record<Language, string> = {
  fr: 'Français',
  en: 'English',
};

const SettingsPage = () => {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const router = useRouter();
  const t = useTranslations('settingsPage');

  // Langue actuelle de l'interface, lisible dans le chargement asynchrone ci-dessous
  // sans le relancer (la valeur capturée au premier rendu serait déjà périmée
  // quand la réponse de l'API arrive).
  const languageRef = useRef<Language>(language);
  languageRef.current = language;
  // Thème actuel de l'interface, pour un profil sans thème valide enregistré.
  const themeRef = useRef<ThemeChoice>(theme);
  themeRef.current = theme;

  // Chargement des paramètres initiaux
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await fetch(apiUrl(API_ROUTES.user.settings), {
          headers: getAuthHeaders(),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.data?.settings) {
            const loaded = data.data.settings;
            setSettings(prev => ({
              ...prev,
              ...loaded,
              // Langue absente ou non prise en charge (ex. « es », ancienne option du
              // sélecteur, déjà enregistrée dans certains profils) : on prend la langue
              // actuelle de l'interface. Sinon la page renverrait « es » à chaque
              // sauvegarde et l'API la refuserait. Cela évite aussi que l'enregistrement
              // d'un autre réglage repasse l'interface en français par défaut.
              language: isSupportedLanguage(loaded.language) ? loaded.language : languageRef.current,
              // « auto » (ancienne valeur de l'option Automatique) devient « system » ;
              // un thème absent ou inconnu garde le thème actuel au lieu de forcer « light ».
              theme: normalizeTheme(loaded.theme) ?? themeRef.current,
            }));
          }
        }
      } catch (err) {
        console.error("Erreur chargement settings:", err);
      }
    };

    fetchSettings();
  }, []);

  // États pour les paramètres
  const [settings, setSettings] = useState({
    // Notifications
    emailNotifications: true,
    courseUpdates: true,
    weeklyDigest: false,
    marketingEmails: false,

    // Confidentialité
    profilePublic: true,
    showEmail: false,
    showActivity: true,

    // Préférences
    language: 'fr',
    theme: theme as string,

    // Sécurité
    twoFactorAuth: false,
  });

  // État pour changement de mot de passe
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // États UI
  const [activeSection, setActiveSection] = useState('notifications');
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const sections = [
    { id: 'notifications', label: t('sections.notifications'), icon: Bell },
    { id: 'privacy', label: t('sections.privacy'), icon: Eye },
    { id: 'security', label: t('sections.security'), icon: Shield },
    { id: 'preferences', label: t('sections.preferences'), icon: SettingsIcon },
    { id: 'danger', label: t('sections.danger'), icon: AlertTriangle },
  ];

  const handleSettingChange = (key: string, value: any) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    setError('');
    setSuccess('');

    try {
      // ✅ Mise à jour immédiate des contextes UI
      if (settings.theme !== theme) {
        setTheme(normalizeTheme(settings.theme) ?? 'system');
      }
      if (settings.language !== language) {
        setLanguage(settings.language as Language);
      }

      // ✅ Appel API pour sauvegarder les paramètres
      const response = await fetch(apiUrl(API_ROUTES.user.settings), {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(settings),
      });

      if (!response.ok) {
        throw new Error(t('messages.saveFailed'));
      }

      setSuccess(t('messages.saved'));
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || t('messages.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError(t('messages.passwordMismatch'));
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      setError(t('messages.passwordTooShort'));
      return;
    }

    setIsSaving(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(apiUrl(API_ROUTES.user.password), {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });

      if (!response.ok) {
        throw new Error(t('messages.currentPasswordWrong'));
      }

      setSuccess(t('messages.passwordChanged'));
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || t('messages.passwordChangeFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      const response = await fetch(apiUrl(API_ROUTES.user.account), {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error(t('messages.deleteFailed'));
      }

      await logout();
      router.push(PAGES.home);
    } catch (err: any) {
      setError(err.message || t('messages.deleteFailed'));
    }
  };

  if (!user) {
    router.push(PAGES.login);
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white py-12 px-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">{t('title')}</h1>
          <p className="text-gray-600">{t('subtitle')}</p>
        </div>

        {/* Messages */}
        {error && (
          <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        )}

        {success && (
          <div role="status" className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2">
            <Check className="w-5 h-5 text-green-600" aria-hidden="true" />
            <p className="text-green-700 text-sm">{success}</p>
          </div>
        )}

        <div className="grid lg:grid-cols-4 gap-8">
          {/* Navigation latérale */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-4 sticky top-24">
              <nav className="space-y-2" aria-label={t('navLabel')}>
                {sections.map((section) => {
                  const IconComponent = section.icon;
                  return (
                    <button
                      key={section.id}
                      onClick={() => setActiveSection(section.id)}
                      aria-current={activeSection === section.id ? 'true' : undefined}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeSection === section.id
                        ? 'bg-[#99334C] text-white'
                        : 'text-gray-700 hover:bg-gray-100'
                        }`}
                    >
                      <IconComponent className="w-5 h-5" aria-hidden="true" />
                      <span className="font-medium">{section.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          {/* Contenu principal */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-8">
              {/* Section Notifications */}
              {activeSection === 'notifications' && (
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <Bell className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
                    <h2 className="text-2xl font-bold text-gray-900">{t('sections.notifications')}</h2>
                  </div>

                  <div className="space-y-6">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-semibold text-gray-900">{t('toggles.emailNotifications.title')}</p>
                        <p className="text-sm text-gray-600">{t('toggles.emailNotifications.description')}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.emailNotifications}
                          onChange={(e) => handleSettingChange('emailNotifications', e.target.checked)}
                          aria-label={t('toggles.emailNotifications.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-semibold text-gray-900">{t('toggles.courseUpdates.title')}</p>
                        <p className="text-sm text-gray-600">{t('toggles.courseUpdates.description')}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.courseUpdates}
                          onChange={(e) => handleSettingChange('courseUpdates', e.target.checked)}
                          aria-label={t('toggles.courseUpdates.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-semibold text-gray-900">{t('toggles.weeklyDigest.title')}</p>
                        <p className="text-sm text-gray-600">{t('toggles.weeklyDigest.description')}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.weeklyDigest}
                          onChange={(e) => handleSettingChange('weeklyDigest', e.target.checked)}
                          aria-label={t('toggles.weeklyDigest.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-semibold text-gray-900">{t('toggles.marketingEmails.title')}</p>
                        <p className="text-sm text-gray-600">{t('toggles.marketingEmails.description')}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.marketingEmails}
                          onChange={(e) => handleSettingChange('marketingEmails', e.target.checked)}
                          aria-label={t('toggles.marketingEmails.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Section Confidentialité */}
              {activeSection === 'privacy' && (
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <Eye className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
                    <h2 className="text-2xl font-bold text-gray-900">{t('sections.privacy')}</h2>
                  </div>

                  <div className="space-y-6">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-semibold text-gray-900">{t('toggles.profilePublic.title')}</p>
                        <p className="text-sm text-gray-600">{t('toggles.profilePublic.description')}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.profilePublic}
                          onChange={(e) => handleSettingChange('profilePublic', e.target.checked)}
                          aria-label={t('toggles.profilePublic.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-semibold text-gray-900">{t('toggles.showEmail.title')}</p>
                        <p className="text-sm text-gray-600">{t('toggles.showEmail.description')}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.showEmail}
                          onChange={(e) => handleSettingChange('showEmail', e.target.checked)}
                          aria-label={t('toggles.showEmail.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-semibold text-gray-900">{t('toggles.showActivity.title')}</p>
                        <p className="text-sm text-gray-600">{t('toggles.showActivity.description')}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.showActivity}
                          onChange={(e) => handleSettingChange('showActivity', e.target.checked)}
                          aria-label={t('toggles.showActivity.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Section Sécurité */}
              {activeSection === 'security' && (
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <Shield className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
                    <h2 className="text-2xl font-bold text-gray-900">{t('sections.security')}</h2>
                  </div>

                  <div className="space-y-6">
                    {/* Changement de mot de passe */}
                    <div className="p-6 border-2 border-gray-200 rounded-xl">
                      <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <Lock className="w-5 h-5" aria-hidden="true" />
                        {t('password.title')}
                      </h3>

                      <div className="space-y-4">
                        <div>
                          <label htmlFor="settings-current-password" className="block text-sm font-semibold text-gray-700 mb-2">
                            {t('password.current')}
                          </label>
                          <div className="relative">
                            <input
                              id="settings-current-password"
                              type={showCurrentPassword ? "text" : "password"}
                              value={passwordForm.currentPassword}
                              onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all pr-12"
                              placeholder="••••••••"
                            />
                            <button
                              type="button"
                              onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                              aria-label={showCurrentPassword ? t('password.hide') : t('password.show')}
                              aria-pressed={showCurrentPassword}
                              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                              {showCurrentPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="settings-new-password" className="block text-sm font-semibold text-gray-700 mb-2">
                            {t('password.new')}
                          </label>
                          <div className="relative">
                            <input
                              id="settings-new-password"
                              type={showNewPassword ? "text" : "password"}
                              value={passwordForm.newPassword}
                              onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all pr-12"
                              placeholder="••••••••"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword(!showNewPassword)}
                              aria-label={showNewPassword ? t('password.hide') : t('password.show')}
                              aria-pressed={showNewPassword}
                              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                              {showNewPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="settings-confirm-password" className="block text-sm font-semibold text-gray-700 mb-2">
                            {t('password.confirm')}
                          </label>
                          <div className="relative">
                            <input
                              id="settings-confirm-password"
                              type={showConfirmPassword ? "text" : "password"}
                              value={passwordForm.confirmPassword}
                              onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all pr-12"
                              placeholder="••••••••"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                              aria-label={showConfirmPassword ? t('password.hide') : t('password.show')}
                              aria-pressed={showConfirmPassword}
                              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            >
                              {showConfirmPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                            </button>
                          </div>
                        </div>

                        <button
                          onClick={handleChangePassword}
                          disabled={isSaving || !passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword}
                          className="w-full bg-[#99334C] text-white py-3 rounded-xl font-semibold hover:bg-[#7a283d] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isSaving ? t('password.submitting') : t('password.title')}
                        </button>
                      </div>
                    </div>

                    {/* Authentification à deux facteurs */}
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div className="flex items-start gap-3">
                        <Smartphone className="w-5 h-5 text-[#99334C] mt-0.5" aria-hidden="true" />
                        <div>
                          <p className="font-semibold text-gray-900">{t('toggles.twoFactorAuth.title')}</p>
                          <p className="text-sm text-gray-600">{t('toggles.twoFactorAuth.description')}</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.twoFactorAuth}
                          onChange={(e) => handleSettingChange('twoFactorAuth', e.target.checked)}
                          aria-label={t('toggles.twoFactorAuth.title')}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#99334C]/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#99334C]"></div>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Section Préférences */}
              {activeSection === 'preferences' && (
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <SettingsIcon className="w-6 h-6 text-[#99334C]" aria-hidden="true" />
                    <h2 className="text-2xl font-bold text-gray-900">{t('sections.preferences')}</h2>
                  </div>

                  <div className="space-y-6">
                    <div className="p-4 bg-gray-50 rounded-xl">
                      <div className="flex items-center gap-3 mb-3">
                        <Globe className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                        <p className="font-semibold text-gray-900">{t('language')}</p>
                      </div>
                      <select
                        value={settings.language}
                        onChange={(e) => handleSettingChange('language', e.target.value)}
                        aria-label={t('language')} // le libellé visible est un simple <p> : sans ceci, les lecteurs d'écran annoncent une liste sans nom
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                      >
                        {SUPPORTED_LANGUAGES.map((code) => (
                          <option key={code} value={code}>{LANGUAGE_NAMES[code]}</option>
                        ))}
                      </select>
                    </div>

                    <div className="p-4 bg-gray-50 rounded-xl">
                      <div className="flex items-center gap-3 mb-3">
                        {settings.theme === 'light' ? (
                          <Sun className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                        ) : settings.theme === 'dark' ? (
                          <Moon className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                        ) : (
                          <Monitor className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                        )}
                        <p className="font-semibold text-gray-900">{t('theme.label')}</p>
                      </div>
                      <select
                        value={settings.theme}
                        onChange={(e) => handleSettingChange('theme', e.target.value)}
                        aria-label={t('theme.label')}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all"
                      >
                        <option value="light">{t('theme.light')}</option>
                        <option value="dark">{t('theme.dark')}</option>
                        <option value="system">{t('theme.auto')}</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Section Zone de danger */}
              {activeSection === 'danger' && (
                <div>
                  <div className="flex items-center gap-3 mb-6">
                    <AlertTriangle className="w-6 h-6 text-red-600" aria-hidden="true" />
                    <h2 className="text-2xl font-bold text-gray-900">{t('sections.danger')}</h2>
                  </div>

                  <div className="p-6 border-2 border-red-200 bg-red-50 rounded-xl">
                    <h3 className="text-lg font-bold text-red-900 mb-2">{t('delete.title')}</h3>
                    <p className="text-red-700 mb-4">
                      {t('delete.warning')}
                    </p>
                    <button
                      onClick={() => setShowDeleteModal(true)}
                      className="px-6 py-3 bg-red-600 text-white rounded-xl font-semibold hover:bg-red-700 transition-all flex items-center gap-2"
                    >
                      <Trash2 className="w-5 h-5" aria-hidden="true" />
                      {t('delete.title')}
                    </button>
                  </div>
                </div>
              )}

              {/* Bouton sauvegarder (sauf pour danger zone) */}
              {activeSection !== 'danger' && activeSection !== 'security' && (
                <div className="mt-8 pt-6 border-t border-gray-200">
                  <button
                    onClick={handleSaveSettings}
                    disabled={isSaving}
                    className="px-8 py-3 bg-[#99334C] text-white rounded-xl font-semibold hover:bg-[#7a283d] transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSaving ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                        <span>{t('save.saving')}</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-5 h-5" aria-hidden="true" />
                        <span>{t('save.submit')}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal de confirmation de suppression */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div role="dialog" aria-modal="true" aria-labelledby="settings-delete-title" className="bg-white rounded-2xl max-w-md w-full p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-red-600" aria-hidden="true" />
              </div>
              <h3 id="settings-delete-title" className="text-2xl font-bold text-gray-900">{t('delete.confirmTitle')}</h3>
            </div>

            <p className="text-gray-700 mb-6">
              {t.rich('delete.confirmText', { strong: (chunks) => <strong>{chunks}</strong> })}
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-all"
              >
                {t('delete.cancel')}
              </button>
              <button
                onClick={handleDeleteAccount}
                className="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl font-semibold hover:bg-red-700 transition-all"
              >
                {t('delete.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
