"use client";

import { PAGES, API_ROUTES, apiUrl } from '@/lib/routes';
import React, { useState } from 'react';
import { ArrowLeft, Mail, Loader2, CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';

export default function ForgotPasswordPage() {
    // « forgotPassword » : textes de cette page ; « auth » : libellés partagés avec la connexion.
    const t = useTranslations('forgotPassword');
    const ta = useTranslations('auth');
    const [email, setEmail] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isSent, setIsSent] = useState(false);
    const router = useRouter();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const response = await fetch(apiUrl(API_ROUTES.auth.forgotPassword), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });

            const result = await response.json();

            if (response.ok) {
                setIsSent(true);
                toast.success(t('requestSent'));
            } else {
                toast.error(result.message || t('genericError'));
            }
        } catch (error) {
            console.error("Forgot password error:", error);
            toast.error(t('serverUnreachable'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#FDFCFB] flex flex-col items-center justify-center p-6">
            <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-xl shadow-gray-200/50 p-10 border border-gray-100">
                <Link
                    href={PAGES.login}
                    className="inline-flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-[#99334C] transition-colors mb-8"
                >
                    <ArrowLeft size={16} aria-hidden="true" /> {t('backToLogin')}
                </Link>

                {!isSent ? (
                    <>
                        <div className="mb-10 text-center">
                            <div className="w-16 h-16 bg-[#99334C]/5 text-[#99334C] rounded-2xl flex items-center justify-center mx-auto mb-6">
                                <Mail size={32} />
                            </div>
                            <h1 className="text-3xl font-black text-gray-900 mb-2">{ta('forgotPassword')}</h1>
                            <p className="text-gray-500 font-medium">{t('subtitle')}</p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div>
                                <label htmlFor="forgot-email" className="block text-sm font-black text-gray-700 mb-2 px-1 uppercase tracking-wider">{ta('email')}</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                                    <input
                                        id="forgot-email"
                                        type="email"
                                        autoComplete="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder={t('emailPlaceholder')}
                                        className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-[#99334C]/20 outline-none transition-all placeholder-gray-400 font-semibold"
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
                                        <span className="sr-only">{t('sending')}</span>
                                    </>
                                ) : t('submit')}
                            </button>
                        </form>
                    </>
                ) : (
                    <div className="text-center py-4">
                        <div className="w-16 h-16 bg-green-50 text-green-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                            <CheckCircle2 size={32} />
                        </div>
                        <h1 className="text-3xl font-black text-gray-900 mb-4">{t('sentTitle')}</h1>
                        <p className="text-gray-500 font-medium mb-8">
                            {t.rich('sentBody', { email, strong: (chunks) => <strong>{chunks}</strong> })}
                        </p>

                        <Link
                            href={PAGES.login}
                            className="text-[#99334C] font-black hover:underline"
                        >
                            {t('backToLoginLink')}
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}
