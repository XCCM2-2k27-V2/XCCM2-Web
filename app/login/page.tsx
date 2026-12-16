"use client";

import { PAGES, API_ROUTES, apiUrl, withQuery, safeRedirectPath } from '@/lib/routes';
import React, { useState, useEffect, Suspense } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Facebook, Instagram, Twitter } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';

import { useTranslations } from 'next-intl';

const LoginPage = () => {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  // Chemin interne uniquement : jamais vers un autre site (redirection ouverte)
  const redirectTo = safeRedirectPath(searchParams.get('redirect'));

  useEffect(() => {
    setMounted(true);
    const error = searchParams.get('error');
    if (error) {
      if (error === 'SessionMissing') toast.error(t('sessionExpired'));
      else if (error === 'UserNotFound') toast.error(t('userNotFound'));
      else if (error === 'google' || error === 'microsoft' || error === 'OAuthCallback') {
        const provider = error === 'OAuthCallback' ? 'SSO' : error.charAt(0).toUpperCase() + error.slice(1);
        toast.error(t('oauthFailed', { provider }));
      }
      else toast.error(t('unknownError'));
    }
  }, [searchParams]);

  const validate = () => {
    const newErrors: { email?: string; password?: string } = {};
    if (!email) newErrors.email = t('emailRequired');
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = t('emailInvalid');

    if (!password) newErrors.password = t('passwordRequired');

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setIsLoading(true);

    try {
      await login(email, password);
      toast.success(t('loginSuccess'));

      if (redirectTo) {
        router.push(redirectTo);
      } else {
        router.push(PAGES.editHome);
      }
    } catch (err: any) {
      toast.error(err.message || t('loginFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  const [oauthLoading, setOauthLoading] = React.useState<'google' | 'microsoft' | null>(null);

  const handleGoogleLogin = () => {
    setOauthLoading('google');
    const callbackUrl = withQuery(apiUrl(API_ROUTES.auth.bridge), 'mode=login&provider=google');
    window.location.href = apiUrl(API_ROUTES.auth.signIn('google', callbackUrl));
  };

  const handleMicrosoftLogin = () => {
    setOauthLoading('microsoft');
    const callbackUrl = withQuery(apiUrl(API_ROUTES.auth.bridge), 'mode=login&provider=microsoft');
    window.location.href = apiUrl(API_ROUTES.auth.signIn('azure-ad', callbackUrl));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isLoading) {
      handleSubmit();
    }
  };

  return (
    <div className="min-h-screen flex selection:bg-[#99334C]/30 selection:text-[#99334C]">
      {/* Partie gauche avec image et overlay */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gray-900">
        <div className="absolute inset-0">
          <img
            src="/login-background.jpg"
            alt="Background"
            className={`w-full h-full object-cover transition-all duration-700 ease-out ${mounted ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
              }`}
          />
        </div>

        <div className={`absolute inset-0 bg-gradient-to-r from-[#99334C]/95 via-[#99334C]/85 to-transparent transition-opacity duration-700 ease-out delay-150 ${mounted ? 'opacity-100' : 'opacity-0'
          }`} />

        <div className={`relative z-10 flex flex-col justify-between p-12 text-white w-full transition-all duration-700 ease-out delay-300 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
          }`}>
          <button
            onClick={() => router.push(PAGES.home)}
            className="flex items-center gap-2 text-white/90 hover:text-white transition-colors w-fit group"
          >
            <ArrowLeft className="w-5 h-5 transition-transform group-hover:-translate-x-1" />
            <span className="font-medium">{tc('back')}</span>
          </button>

          <div className="max-w-md">
            <h1 className="text-5xl font-bold mb-6 leading-tight">
              {t('welcomeBack').split('!')[0]}<br />{t('welcomeBack').includes('!') ? '!' : ''}
            </h1>
            <p className="text-lg text-white/90 leading-relaxed mb-8">
              {t('platformDescription')}
            </p>

            <div className="flex gap-4">
              <a
                href="#"
                className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center hover:bg-white/30 transition-all"
                aria-label="Facebook"
              >
                <Facebook className="w-5 h-5" />
              </a>
              <a
                href="#"
                className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center hover:bg-white/30 transition-all"
                aria-label="Instagram"
              >
                <Instagram className="w-5 h-5" />
              </a>
              <a
                href="#"
                className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center hover:bg-white/30 transition-all"
                aria-label="Twitter"
              >
                <Twitter className="w-5 h-5" />
              </a>
            </div>
          </div>

          <p className="text-sm text-white/70">
            {/* Les liens pointent vers les vraies pages (ils étaient « # ») et s'ouvrent dans un nouvel onglet pour ne pas perdre la saisie */}
            {t('clickingAccept')}{' '}
            <a href={PAGES.privacy} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">{t('privacyPolicy')}<span className="sr-only"> {tc('opensInNewTab')}</span></a>
            {' '}{tc('and')}{' '}
            <a href={PAGES.terms} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">{t('termsOfUse')}<span className="sr-only"> {tc('opensInNewTab')}</span></a>.
          </p>
        </div>
      </div>

      {/* Partie droite avec formulaire */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 bg-white dark:bg-gray-950">
        <div className={`w-full max-w-md transition-all duration-700 ease-out delay-200 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
          }`}>
          <div className="lg:hidden mb-8">
            <button
              onClick={() => router.push(PAGES.home)}
              className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors mb-6 group"
            >
              <ArrowLeft className="w-5 h-5 transition-transform group-hover:-translate-x-1" />
              <span className="font-medium">{tc('back')}</span>
            </button>
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">{t('login')}</h2>
            <p className="text-gray-600 dark:text-gray-400">{t('loginSubtitle')}</p>
          </div>

          <div className="hidden lg:block mb-8">
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">{t('login')}</h2>
            <p className="text-gray-600 dark:text-gray-400">{t('loginSubtitle')}</p>
          </div>

          <form noValidate onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                {t('email')}
              </label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors(prev => ({ ...prev, email: '' }));
                }}
                onKeyPress={handleKeyPress}
                disabled={isLoading}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'email-error' : undefined}
                className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder:text-gray-400 disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed ${errors.email ? 'border-red-500' : 'border-gray-300 dark:border-gray-700'}`}
                placeholder="exemple@email.com"
              />
              {errors.email && <p id="email-error" role="alert" className="text-red-500 text-sm mt-1">{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                {t('password')}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors(prev => ({ ...prev, password: '' }));
                  }}
                  onKeyPress={handleKeyPress}
                  disabled={isLoading}
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                  className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#99334C]/20 focus:border-[#99334C] transition-all bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder:text-gray-400 pr-12 disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed ${errors.password ? 'border-red-500' : 'border-gray-300 dark:border-gray-700'}`}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors disabled:cursor-not-allowed"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                </button>
              </div>
              {errors.password && <p id="password-error" role="alert" className="text-red-500 text-sm mt-1">{errors.password}</p>}
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="remember"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={isLoading}
                className="w-4 h-4 rounded border-gray-300 dark:border-gray-700 text-[#99334C] focus:ring-[#99334C]/20 disabled:cursor-not-allowed cursor-pointer"
              />
              <label htmlFor="remember" className="ml-2 text-sm text-gray-700 dark:text-gray-400 cursor-pointer hover:text-gray-900 dark:hover:text-white transition-colors">
                {t('rememberMe')}
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#99334C] text-white py-3 rounded-xl font-semibold hover:bg-[#7a283d] transition-all shadow-lg hover:shadow-xl hover:shadow-[#99334C]/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{tc('loading')}</span>
                </>
              ) : (
                t('login')
              )}
            </button>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200 dark:border-gray-800"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-4 bg-white dark:bg-gray-950 text-gray-500 dark:text-gray-400">{t('orContinueWith')}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading || oauthLoading !== null}
                className="flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-900 transition-all font-medium text-gray-700 dark:text-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {oauthLoading === 'google' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                )}
                <span className="hidden sm:inline">{oauthLoading === 'google' ? 'Redirection…' : 'Google'}</span>
              </button>

              <button
                type="button"
                onClick={handleMicrosoftLogin}
                disabled={isLoading || oauthLoading !== null}
                className="flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-900 transition-all font-medium text-gray-700 dark:text-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {oauthLoading === 'microsoft' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                <svg className="w-5 h-5" viewBox="0 0 23 23">
                  <path fill="#f3f3f3" d="M0 0h23v23H0z" />
                  <path fill="#f35325" d="M1 1h10v10H1z" />
                  <path fill="#81bc06" d="M12 1h10v10H12z" />
                  <path fill="#05a6f0" d="M1 12h10v10H1z" />
                  <path fill="#ffba08" d="M12 12h10v10H12z" />
                </svg>
                )}
                <span className="hidden sm:inline">{oauthLoading === 'microsoft' ? 'Redirection…' : 'Microsoft'}</span>
              </button>
            </div>

            <div className="text-center">
              <Link
                href={PAGES.forgotPassword}
                className="text-sm text-[#99334C] dark:text-[#ff9daf] hover:underline font-medium"
              >
                {t('forgotPassword')}
              </Link>
            </div>

            <div className="text-center pt-4 border-t border-gray-200 dark:border-gray-800">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('noAccount')}{' '}
                <a href={PAGES.register} className="text-[#99334C] dark:text-[#ff9daf] hover:underline font-semibold">
                  {t('createAccount')}
                </a>
              </p>
            </div>
          </form>

          <p className="lg:hidden mt-8 text-xs text-center text-gray-500 dark:text-gray-400">
            {t('clickingAccept')}{' '}
            <a href={PAGES.privacy} target="_blank" rel="noopener noreferrer" className="underline">{t('privacyPolicy')}<span className="sr-only"> {tc('opensInNewTab')}</span></a>
            {' '}{t('and')}{' '}
            <a href={PAGES.terms} target="_blank" rel="noopener noreferrer" className="underline">{t('termsOfUse')}<span className="sr-only"> {tc('opensInNewTab')}</span></a>.
          </p>
        </div>
      </div>
    </div>
  );
};

// Wrapper avec Suspense pour useSearchParams
function LoginPageWrapper() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-gray-950">
        <Loader2 className="w-10 h-10 text-[#99334C] animate-spin" />
      </div>
    }>
      <LoginPage />
    </Suspense>
  );
}

export default LoginPageWrapper;