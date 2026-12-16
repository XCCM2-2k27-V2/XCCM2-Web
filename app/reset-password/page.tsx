"use client";

import { PAGES, API_ROUTES, apiUrl } from '@/lib/routes';
import React, { useState, useEffect, Suspense } from 'react';
import { Lock, Eye, EyeOff, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';

// Longueur minimale acceptée par ce formulaire (règle inchangée par la traduction).
const MIN_PASSWORD_LENGTH = 6;

function ResetPasswordForm() {
    const t = useTranslations('resetPassword');
    const ta = useTranslations('auth');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);

    const router = useRouter();
    const searchParams = useSearchParams();
    const token = searchParams.get('token');

    if (!token) {
        return (
            <div className="text-center" role="alert">
                <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <AlertCircle size={32} aria-hidden="true" />
                </div>
                <h1 className="text-2xl font-black text-gray-900 mb-2">{t('invalidTitle')}</h1>
                <p className="text-gray-500 font-medium mb-8">{t('invalidBody')}</p>
                <Link href={PAGES.forgotPassword} className="text-[#99334C] font-black hover:underline text-sm">{t('requestNewLink')}</Link>
            </div>
        );
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (password !== confirmPassword) {
            toast.error(t('mismatch'));
            return;
        }

        if (password.length < MIN_PASSWORD_LENGTH) {
            toast.error(t('tooShort', { min: MIN_PASSWORD_LENGTH }));
            return;
        }

        setIsLoading(true);

        try {
            const response = await fetch(apiUrl(API_ROUTES.auth.resetPassword), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, password }),
            });

            const result = await response.json();

            if (response.ok) {
                setIsSuccess(true);
                toast.success(t('updated'));
                setTimeout(() => router.push(PAGES.login), 3000);
            } else {
                toast.error(result.message || t('linkExpired'));
            }
        } catch (error) {
            console.error("Reset password error:", error);
            toast.error(t('serverUnreachable'));
        } finally {
            setIsLoading(false);
        }
    };

    if (isSuccess) {
        return (
            <div className="text-center" role="status">
                <div className="w-16 h-16 bg-green-50 text-green-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 size={32} aria-hidden="true" />
                </div>
                <h1 className="text-3xl font-black text-gray-900 mb-2">{t('successTitle')}</h1>
                <p className="text-gray-500 font-medium mb-8">{t('successBody')}</p>
                <p className="text-sm text-gray-400">{t('redirecting')}</p>
            </div>
        );
    }

    return (
        <>
            <div className="mb-10 text-center">
                <div className="w-16 h-16 bg-[#99334C]/5 text-[#99334C] rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <Lock size={32} />
                </div>
                <h1 className="text-3xl font-black text-gray-900 mb-2">{t('title')}</h1>
                <p className="text-gray-500 font-medium">{t('subtitle')}</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                    <label htmlFor="reset-password" className="block text-sm font-black text-gray-700 mb-2 px-1 uppercase tracking-wider">{ta('password')}</label>
                    <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                        <input
                            id="reset-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full pl-12 pr-12 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-[#99334C]/20 outline-none transition-all font-semibold"
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                        >
                            {showPassword ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                        </button>
                    </div>
                </div>

                <div>
                    <label htmlFor="reset-password-confirm" className="block text-sm font-black text-gray-700 mb-2 px-1 uppercase tracking-wider">{t('confirmLabel')}</label>
                    <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                        <input
                            id="reset-password-confirm"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-[#99334C]/20 outline-none transition-all font-semibold"
                        />
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={isLoading}
                    aria-busy={isLoading}
                    className="w-full py-4 bg-[#99334C] text-white rounded-2xl font-black text-lg shadow-lg shadow-[#99334C]/25 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-3"
                >
                    {isLoading ? (
                        <>
                            <Loader2 className="animate-spin" aria-hidden="true" />
                            <span className="sr-only">{t('submit')}</span>
                        </>
                    ) : t('submit')}
                </button>
            </form>
        </>
    );
}

export default function ResetPasswordPage() {
    return (
        <div className="min-h-screen bg-[#FDFCFB] flex flex-col items-center justify-center p-6">
            <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-xl shadow-gray-200/50 p-10 border border-gray-100">
                <Suspense fallback={<div className="flex justify-center py-10"><Loader2 className="animate-spin text-[#99334C]" /></div>}>
                    <ResetPasswordForm />
                </Suspense>
            </div>
        </div>
    );
}
