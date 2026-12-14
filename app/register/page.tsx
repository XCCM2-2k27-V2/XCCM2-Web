"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Check, User, Mail, Briefcase, Building2, Loader2, Camera } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';

// Règles inchangées par rapport à l'ancienne version (seuls les textes sont traduits).
const MIN_PASSWORD_LENGTH = 8;
const MAX_PROFILE_PICTURE_MB = 5;
const TOTAL_STEPS = 2;

type FieldName = 'lastname' | 'firstname' | 'email' | 'password' | 'password_confirmation';

// L'état garde la CLÉ du message (chemin dans messages/*.json) et non le texte traduit :
// le texte est traduit à l'affichage, il suit donc la langue courante sans revalider le formulaire.
type ErrorKey =
  | 'register.lastNameRequired'
  | 'register.firstNameRequired'
  | 'auth.emailRequired'
  | 'auth.emailInvalid'
  | 'auth.passwordRequired'
  | 'register.passwordTooShort'
  | 'register.passwordComplexity'
  | 'register.passwordMismatch';

type FieldErrors = Partial<Record<FieldName, ErrorKey>>;

const RegisterContent = () => {
  const t = useTranslations('register');
  const ta = useTranslations('auth');
  const tc = useTranslations('common');
  // Traducteur « racine » : sert uniquement aux messages d'erreur, stockés sous forme de chemin complet.
  const tRoot = useTranslations();

  const [currentStep, setCurrentStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const { register } = useAuth();
  const redirectTo = searchParams.get('redirect');

  useEffect(() => {
    setMounted(true);
    const error = searchParams.get('error');
    if (error) {
      if (error === 'google' || error === 'microsoft' || error === 'OAuthCallback') {
        // Même présentation du fournisseur que sur la page de connexion.
        const provider = error === 'OAuthCallback' ? 'SSO' : error.charAt(0).toUpperCase() + error.slice(1);
        toast.error(t('oauthFailed', { provider }));
      } else if (error === 'SessionMissing') {
        toast.error(t('oauthSessionMissing'));
      } else if (error === 'BridgeError') {
        toast.error(t('bridgeError'));
      } else {
        toast.error(t('genericError'));
      }
    }
  }, [searchParams]);
  const handleSubmit = async () => {
    if (!validateStep2()) return;

    setIsLoading(true);

    try {
      // Préparer les données pour l'API
      const registerData = {
        lastname: formData.lastname,
        firstname: formData.firstname,
        email: formData.email,
        occupation: formData.occupation || undefined,
        org: formData.org || undefined,
        password: formData.password,
        password_confirmation: formData.password_confirmation,
        profile_picture: formData.profile_picture || undefined,
      };

      await register(registerData);

      toast.success(t('registerSuccess'));
      // Redirection après succès
      router.push('/edit-home');
    } catch (err: any) {
      // Le message vient de l'API (module 11) ; s'il manque, on affiche le texte traduit par défaut.
      toast.error(err.message || t('registerFailed'));
      // Retourner à l'étape 1 si erreur d'email déjà utilisé
      if (err.message && err.message.includes('email')) {
        setCurrentStep(1);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  const [formData, setFormData] = useState({
    lastname: '',
    firstname: '',
    email: '',
    occupation: '',
    org: '',
    password: '',
    password_confirmation: '',
    profile_picture: null as File | null,
  });

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > MAX_PROFILE_PICTURE_MB * 1024 * 1024) {
        toast.error(t('photoTooLarge', { max: MAX_PROFILE_PICTURE_MB }));
        return;
      }
      setFormData(prev => ({ ...prev, profile_picture: file }));
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const [errors, setErrors] = useState<FieldErrors>({});

  // Texte d'une erreur dans la langue courante ({min} n'est utilisé que par « passwordTooShort »).
  const errorText = (key: ErrorKey) => tRoot(key, { min: MIN_PASSWORD_LENGTH });

  const updateField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field as FieldName]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const validateStep1 = () => {
    const newErrors: FieldErrors = {};
    if (!formData.lastname.trim()) newErrors.lastname = 'register.lastNameRequired';
    if (!formData.firstname.trim()) newErrors.firstname = 'register.firstNameRequired';
    if (!formData.email.trim()) {
      newErrors.email = 'auth.emailRequired';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'auth.emailInvalid';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = () => {
    const newErrors: FieldErrors = {};
    if (!formData.password) {
      newErrors.password = 'auth.passwordRequired';
    } else if (formData.password.length < MIN_PASSWORD_LENGTH) {
      newErrors.password = 'register.passwordTooShort';
    } else if (!/[a-z]/.test(formData.password) || !/[A-Z]/.test(formData.password) || !/[0-9]/.test(formData.password)) {
      newErrors.password = 'register.passwordComplexity';
    }
    if (formData.password !== formData.password_confirmation) {
      newErrors.password_confirmation = 'register.passwordMismatch';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNextStep = () => {
    if (validateStep1()) {
      setCurrentStep(2);
    }
  };

  const handlePreviousStep = () => {
    setCurrentStep(1);
  };



  const [oauthLoading, setOauthLoading] = useState<'google' | 'microsoft' | null>(null);

  const handleGoogleSignup = () => {
    setOauthLoading('google');
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();
    const callbackUrl = `${apiBase}/api/auth/bridge?mode=register&provider=google`;
    window.location.href = `${apiBase}/api/auth/signin/google?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  };

  const handleMicrosoftSignup = () => {
    setOauthLoading('microsoft');
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();
    const callbackUrl = `${apiBase}/api/auth/bridge?mode=register&provider=microsoft`;
    window.location.href = `${apiBase}/api/auth/signin/azure-ad?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isLoading) {
      if (currentStep === 1) {
        handleNextStep();
      } else {
        handleSubmit();
      }
    }
  };

  // Conditions du mot de passe affichées à l'étape 2 (mêmes règles que validateStep2).
  const passwordRequirements = [
    { label: 'reqLength', met: formData.password.length >= MIN_PASSWORD_LENGTH },
    { label: 'reqUpper', met: /[A-Z]/.test(formData.password) },
    { label: 'reqLower', met: /[a-z]/.test(formData.password) },
    { label: 'reqDigit', met: /[0-9]/.test(formData.password) },
  ] as const;

  // Mention légale : les liens s'ouvrent dans un nouvel onglet pour ne pas perdre le formulaire en cours.
  const renderLegalNotice = (linkClassName: string) => (
    <>
      {t('legalIntro')}{' '}
      <a href="/confidentialite" target="_blank" rel="noopener noreferrer" className={linkClassName}>
        {ta('privacyPolicy')}
        <span className="sr-only"> {tc('opensInNewTab')}</span>
      </a>
      {' '}{t('legalAnd')}{' '}
      <a href="/conditions" target="_blank" rel="noopener noreferrer" className={linkClassName}>
        {ta('termsOfUse')}
        <span className="sr-only"> {tc('opensInNewTab')}</span>
      </a>.
    </>
  );

  return (
    <div className="min-h-screen flex">
      {/* Partie gauche avec image et overlay */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gray-900">
        <div className="absolute inset-0">
          {/* Image purement décorative : texte alternatif vide pour les lecteurs d'écran */}
          <img
            src="/login-background.jpg"
            alt=""
            aria-hidden="true"
            className={`w-full h-full object-cover transition-all duration-700 ease-out ${mounted ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
              }`}
          />
        </div>

        <div className={`absolute inset-0 bg-gradient-to-r from-[#99334C]/95 via-[#99334C]/85 to-transparent transition-opacity duration-700 ease-out delay-150 ${mounted ? 'opacity-100' : 'opacity-0'
          }`} />

        <div className={`relative z-10 flex flex-col justify-between p-12 text-white w-full transition-all duration-700 ease-out delay-300 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
          }`}>
          <button
            onClick={() => router.push('/')}
            className="flex items-center gap-2 text-white/90 hover:text-white transition-colors w-fit"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            <span className="font-medium">{tc('back')}</span>
          </button>

          <div className="max-w-md">
            <h1 className="text-5xl font-bold mb-6 leading-tight">
              {t('welcomeTo')}<br />
              <span className="text-white/90">XCCM2</span>
            </h1>
            <p className="text-lg text-white/90 leading-relaxed mb-8">
              {ta('platformDescription')}
            </p>

            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-all ${currentStep >= 1 ? 'bg-white text-[#99334C]' : 'bg-white/20 text-white'
                  }`}>
                  {currentStep > 1 ? <Check className="w-6 h-6" aria-hidden="true" /> : '1'}
                </div>
                <div>
                  <p className="font-semibold">{t('step1Title')}</p>
                  <p className="text-sm text-white/70">{t('step1Desc')}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-all ${currentStep >= 2 ? 'bg-white text-[#99334C]' : 'bg-white/20 text-white'
                  }`}>
                  2
                </div>
                <div>
                  <p className="font-semibold">{t('step2Title')}</p>
                  <p className="text-sm text-white/70">{t('step2Desc')}</p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-sm text-white/70">
            {renderLegalNotice('underline hover:text-white')}
          </p>
        </div>
      </div>

      {/* Partie droite avec formulaire */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 bg-white">
        <div className={`w-full max-w-md transition-all duration-700 ease-out delay-200 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
          }`}>
          <div className="lg:hidden mb-8">
            <button
              onClick={() => router.push('/')}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors mb-6"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span className="font-medium">{tc('back')}</span>
            </button>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">{t('title')}</h2>
            <p className="text-gray-600">{t('subtitleMobile')}</p>
          </div>

          <div className="hidden lg:block mb-8">
            <h2 className="text-3xl font-bold text-gray-900 mb-2">{t('title')}</h2>
            <p className="text-gray-600">{t('stepProgress', { step: currentStep, total: TOTAL_STEPS })}</p>
          </div>

          {/* Barre de progression (le texte « Étape x sur 2 » n'est visible que sur grand écran :
              ce rôle donne la même information aux lecteurs d'écran sur tous les écrans) */}
          <div
            className="mb-8"
            role="progressbar"
            aria-label={t('progressLabel')}
            aria-valuemin={1}
            aria-valuemax={TOTAL_STEPS}
            aria-valuenow={currentStep}
            aria-valuetext={t('stepProgress', { step: currentStep, total: TOTAL_STEPS })}
          >
            <div className="flex gap-2">
              <div className={`flex-1 h-2 rounded-full transition-all ${currentStep >= 1 ? 'bg-[#99334C]' : 'bg-gray-200'
                }`} />
              <div className={`flex-1 h-2 rounded-full transition-all ${currentStep >= 2 ? 'bg-[#99334C]' : 'bg-gray-200'
                }`} />
            </div>
          </div>

          {/* Message d'erreur global */}


          {/* ÉTAPE 1 : Informations personnelles */}
          {currentStep === 1 && (
            <div className="space-y-6">
              {/* Photo de profil */}
              <div className="flex flex-col items-center justify-center mb-6">
                <div className="relative group cursor-pointer">
                  <div className={`w-24 h-24 rounded-full flex items-center justify-center overflow-hidden border-2 ${previewUrl ? 'border-[#99334C]' : 'border-gray-300 bg-gray-100'}`}>
                    {previewUrl ? (
                      <img src={previewUrl} alt={t('photoPreviewAlt')} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10 text-gray-400" aria-hidden="true" />
                    )}
                    {/* group-focus-within : le survol est aussi montré quand le champ fichier a le focus clavier */}
                    <label htmlFor="profile-upload" className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity rounded-full cursor-pointer">
                      <Camera className="w-8 h-8 text-white" aria-hidden="true" />
                      <span className="sr-only">{t('photoChoose')}</span>
                    </label>
                  </div>
                  {/* « sr-only » et non « hidden » : un champ en display:none ne peut pas recevoir le focus au clavier */}
                  <input
                    type="file"
                    id="profile-upload"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  <p className="text-xs text-gray-500 text-center mt-2">{t('photoOptional')}</p>
                </div>
              </div>
              <div>
                <label htmlFor="nom" className="block text-sm font-semibold text-gray-700 mb-2">
                  {t('lastName')}
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                  <input
                    type="text"
                    id="nom"
                    value={formData.lastname}
                    onChange={(e) => updateField('lastname', e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={isLoading}
                    autoComplete="family-name"
                    aria-required="true"
                    aria-invalid={!!errors.lastname}
                    aria-describedby={errors.lastname ? 'lastname-error' : undefined}
                    className={`w-full pl-10 pr-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 transition-all text-gray-900 placeholder:text-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed ${errors.lastname ? 'border-red-500' : 'border-gray-300 focus:border-[#99334C]'
                      }`}
                    placeholder={t('lastNamePlaceholder')}
                  />
                </div>
                {errors.lastname && <p id="lastname-error" role="alert" className="text-red-500 text-sm mt-1">{errorText(errors.lastname)}</p>}
              </div>

              <div>
                <label htmlFor="prenom" className="block text-sm font-semibold text-gray-700 mb-2">
                  {t('firstName')}
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                  <input
                    type="text"
                    id="prenom"
                    value={formData.firstname}
                    onChange={(e) => updateField('firstname', e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={isLoading}
                    autoComplete="given-name"
                    aria-required="true"
                    aria-invalid={!!errors.firstname}
                    aria-describedby={errors.firstname ? 'firstname-error' : undefined}
                    className={`w-full pl-10 pr-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 transition-all text-gray-900 placeholder:text-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed ${errors.firstname ? 'border-red-500' : 'border-gray-300 focus:border-[#99334C]'
                      }`}
                    placeholder={t('firstNamePlaceholder')}
                  />
                </div>
                {errors.firstname && <p id="firstname-error" role="alert" className="text-red-500 text-sm mt-1">{errorText(errors.firstname)}</p>}
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-gray-700 mb-2">
                  {ta('email')}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                  <input
                    type="email"
                    id="email"
                    value={formData.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={isLoading}
                    autoComplete="email"
                    aria-required="true"
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'register-email-error' : undefined}
                    className={`w-full pl-10 pr-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 transition-all text-gray-900 placeholder:text-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed ${errors.email ? 'border-red-500' : 'border-gray-300 focus:border-[#99334C]'
                      }`}
                    placeholder={t('emailPlaceholder')}
                  />
                </div>
                {errors.email && <p id="register-email-error" role="alert" className="text-red-500 text-sm mt-1">{errorText(errors.email)}</p>}
              </div>

              <div>
                <label htmlFor="profession" className="block text-sm font-semibold text-gray-700 mb-2">
                  {t('occupation')} <span className="text-gray-400 font-normal">{t('optional')}</span>
                </label>
                <div className="relative">
                  <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                  <input
                    type="text"
                    id="profession"
                    value={formData.occupation}
                    onChange={(e) => updateField('occupation', e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={isLoading}
                    autoComplete="organization-title"
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all text-gray-900 placeholder:text-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed"
                    placeholder={t('occupationPlaceholder')}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="organisation" className="block text-sm font-semibold text-gray-700 mb-2">
                  {t('organization')} <span className="text-gray-400 font-normal">{t('optional')}</span>
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" aria-hidden="true" />
                  <input
                    type="text"
                    id="organisation"
                    value={formData.org}
                    onChange={(e) => updateField('org', e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={isLoading}
                    autoComplete="organization"
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all text-gray-900 placeholder:text-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed"
                    placeholder={t('organizationPlaceholder')}
                  />
                </div>
              </div>

              <button
                onClick={handleNextStep}
                disabled={isLoading}
                className="w-full bg-[#99334C] text-white py-3 rounded-xl font-semibold hover:bg-[#7a283d] transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('continue')} <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-4 bg-white text-gray-500">{t('orSignUpWith')}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* aria-label : sur petit écran seule l'icône est visible, le bouton n'aurait sinon aucun nom */}
                <button
                  onClick={handleGoogleSignup}
                  disabled={isLoading || oauthLoading !== null}
                  aria-label={oauthLoading === 'google' ? t('redirecting') : t('signUpWith', { provider: 'Google' })}
                  className="flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 rounded-xl hover:bg-gray-50 transition-all font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {oauthLoading === 'google' ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : (
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  )}
                  <span className="hidden sm:inline">{oauthLoading === 'google' ? t('redirecting') : 'Google'}</span>
                </button>

                <button
                  onClick={handleMicrosoftSignup}
                  disabled={isLoading || oauthLoading !== null}
                  aria-label={oauthLoading === 'microsoft' ? t('redirecting') : t('signUpWith', { provider: 'Microsoft' })}
                  className="flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 rounded-xl hover:bg-gray-50 transition-all font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {oauthLoading === 'microsoft' ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : (
                  <svg className="w-5 h-5" viewBox="0 0 23 23" aria-hidden="true">
                    <path fill="#f3f3f3" d="M0 0h23v23H0z" />
                    <path fill="#f35325" d="M1 1h10v10H1z" />
                    <path fill="#81bc06" d="M12 1h10v10H12z" />
                    <path fill="#05a6f0" d="M1 12h10v10H1z" />
                    <path fill="#ffba08" d="M12 12h10v10H12z" />
                  </svg>
                  )}
                  <span className="hidden sm:inline">{oauthLoading === 'microsoft' ? t('redirecting') : 'Microsoft'}</span>
                </button>
              </div>
            </div>
          )}

          {/* ÉTAPE 2 : Mot de passe */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div>
                <label htmlFor="password" className="block text-sm font-semibold text-gray-700 mb-2">
                  {ta('password')}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    id="password"
                    value={formData.password}
                    onChange={(e) => updateField('password', e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={isLoading}
                    autoComplete="new-password"
                    aria-required="true"
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'reg-password-error' : 'password-hint'}
                    className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 transition-all text-gray-900 placeholder:text-gray-400 pr-12 disabled:bg-gray-100 disabled:cursor-not-allowed ${errors.password ? 'border-red-500' : 'border-gray-300 focus:border-[#99334C]'
                      }`}
                    placeholder={t('passwordPlaceholder', { min: MIN_PASSWORD_LENGTH })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                    aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors disabled:cursor-not-allowed"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && <p id="reg-password-error" role="alert" className="text-red-500 text-sm mt-1">{errorText(errors.password)}</p>}
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-semibold text-gray-700 mb-2">
                  {t('confirmPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    id="confirmPassword"
                    value={formData.password_confirmation}
                    onChange={(e) => updateField('password_confirmation', e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={isLoading}
                    autoComplete="new-password"
                    aria-required="true"
                    aria-invalid={!!errors.password_confirmation}
                    aria-describedby={errors.password_confirmation ? 'confirm-password-error' : undefined}
                    className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 transition-all text-gray-900 placeholder:text-gray-400 pr-12 disabled:bg-gray-100 disabled:cursor-not-allowed ${errors.password_confirmation ? 'border-red-500' : 'border-gray-300 focus:border-[#99334C]'
                      }`}
                    placeholder={t('confirmPasswordPlaceholder')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    disabled={isLoading}
                    aria-label={showConfirmPassword ? t('hideConfirmation') : t('showConfirmation')}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors disabled:cursor-not-allowed"
                  >
                    {showConfirmPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                  </button>
                </div>
                {errors.password_confirmation && <p id="confirm-password-error" role="alert" className="text-red-500 text-sm mt-1">{errorText(errors.password_confirmation)}</p>}
              </div>

              <div id="password-hint" className="space-y-2">
                <p className="text-sm font-medium text-gray-700">{t('requirementsTitle')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                  {/* La couleur seule ne suffit pas à signaler « condition remplie » : on ajoute un texte pour les lecteurs d'écran */}
                  {passwordRequirements.map(({ label, met }) => (
                    <div key={label} className={`flex items-center gap-2 text-sm ${met ? 'text-green-600' : 'text-gray-400'}`}>
                      <Check className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                      <span>{t(label, { min: MIN_PASSWORD_LENGTH })}</span>
                      <span className="sr-only">({met ? t('requirementMet') : t('requirementPending')})</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-4">
                <button
                  onClick={handlePreviousStep}
                  disabled={isLoading}
                  className="flex-1 border-2 border-gray-300 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                  {tc('back')}
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={isLoading}
                  aria-busy={isLoading}
                  className="flex-1 bg-[#99334C] text-white py-3 rounded-xl font-semibold hover:bg-[#7a283d] transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span>{t('creating')}</span>
                    </>
                  ) : (
                    t('createAccount')
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="text-center pt-6 mt-6 border-t border-gray-200">
            <p className="text-sm text-gray-600">
              {t('haveAccount')}{' '}
              <a href="/login" className="text-[#99334C] hover:underline font-semibold">
                {ta('login')}
              </a>
            </p>
          </div>

          {/* Sur mobile le panneau de gauche est masqué : la mention légale est répétée ici (comme sur la page de connexion) */}
          <p className="lg:hidden mt-8 text-xs text-center text-gray-500">
            {renderLegalNotice('underline')}
          </p>
        </div>
      </div>
    </div>
  );
};

// Wrapper avec Suspense pour useSearchParams
const RegisterPage = () => {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 className="w-10 h-10 text-[#99334C] animate-spin" aria-hidden="true" />
      </div>
    }>
      <RegisterContent />
    </Suspense>
  );
};

export default RegisterPage;
