"use client";

import { PAGES } from '@/lib/routes';
import React, { useState } from 'react';
import Link from 'next/link';
import { Play, Check, ChevronRight, Laptop, Smartphone, Tablet, Monitor } from 'lucide-react';
import { useTranslations } from 'next-intl';

const DemoPage = () => {
    const t = useTranslations('demo');
    const [activeStep, setActiveStep] = useState(0);

    const steps = [
        {
            title: t('step1Title'),
            desc: t('step1Desc'),
            video: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&q=80&w=1600"
        },
        {
            title: t('step2Title'),
            desc: t('step2Desc'),
            video: "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&q=80&w=1600"
        },
        {
            title: t('step3Title'),
            desc: t('step3Desc'),
            video: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&q=80&w=1600"
        }
    ];

    return (
        <div className="min-h-screen bg-white">
            {/* Sticky Header for Demo */}
            <div className="sticky top-0 bg-white/80 backdrop-blur-md z-50 border-b border-gray-100 py-4 px-6">
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <span className="font-bold text-xl text-[#99334C]">{t('brand')}</span>
                    <div className="flex gap-4">
                        <Link href={PAGES.home} className="px-4 py-2 text-gray-600 font-medium hover:text-[#99334C]">{t('back')}</Link>
                        <Link href={PAGES.register} className="px-4 py-2 bg-[#99334C] text-white rounded-lg font-bold hover:bg-[#7a283d] transition-colors">{t('cta')}</Link>
                    </div>
                </div>
            </div>

            {/* Hero Interactive */}
            <section className="py-20 px-6">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center mb-16">
                        <h1 className="text-5xl md:text-6xl font-bold mb-6 text-gray-900">
                            {t('heroBefore')} <span className="text-[#99334C]">{t('heroAccent')}</span> {t('heroAfter')}
                        </h1>
                        <p className="text-xl text-gray-500 max-w-2xl mx-auto">
                            {t('subtitle')}
                        </p>
                    </div>

                    <div className="grid lg:grid-cols-2 gap-12 items-center">

                        {/* Left: Steps Navigator */}
                        <div role="group" aria-label={t('stepsLabel')} className="space-y-4">
                            {steps.map((step, index) => (
                                <button
                                    type="button"
                                    key={index}
                                    onClick={() => setActiveStep(index)}
                                    aria-pressed={activeStep === index}
                                    className={`w-full text-left p-6 rounded-2xl cursor-pointer transition-all duration-300 border-2 ${activeStep === index
                                        ? 'bg-white border-[#99334C] shadow-xl scale-105'
                                        : 'bg-gray-50 border-transparent hover:bg-gray-100'
                                        }`}
                                >
                                    {/* Contenu d'un bouton : uniquement des <span> (un <div> n'est pas autorisé dans un <button>). */}
                                    <span className="flex items-start gap-4">
                                        <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg ${activeStep === index ? 'bg-[#99334C] text-white' : 'bg-gray-300 text-gray-600'
                                            }`}>
                                            {index + 1}
                                        </span>
                                        <span className="block">
                                            <span className={`block text-xl font-bold mb-2 ${activeStep === index ? 'text-[#99334C]' : 'text-gray-900'}`}>
                                                {step.title}
                                            </span>
                                            <span className="block text-gray-600">
                                                {step.desc}
                                            </span>
                                        </span>
                                    </span>
                                </button>
                            ))}
                        </div>

                        {/* Right: "Screen" Mockup */}
                        <div className="relative">
                            <div className="aspect-[4/3] bg-gray-900 rounded-3xl shadow-2xl overflow-hidden border-8 border-gray-900 relative">
                                {/* Fake Browser UI */}
                                <div className="bg-gray-800 h-8 flex items-center px-4 gap-2">
                                    <div className="w-3 h-3 rounded-full bg-red-500"></div>
                                    <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                                    <div className="w-3 h-3 rounded-full bg-green-500"></div>
                                </div>

                                {/* Content Switcher */}
                                <div className="relative w-full h-full">
                                    <img
                                        src={steps[activeStep].video}
                                        alt={t('previewAlt', { step: activeStep + 1, title: steps[activeStep].title })}
                                        className="w-full h-full object-cover transition-opacity duration-500"
                                    />
                                    <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                                        <button type="button" aria-label={t('play')} className="w-20 h-20 bg-white/30 backdrop-blur-sm rounded-full flex items-center justify-center hover:scale-110 transition-transform">
                                            <Play className="w-8 h-8 text-white fill-white ml-1" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Decorative Elements */}
                            <div aria-hidden="true" className="absolute -bottom-10 -right-10 bg-white p-6 rounded-2xl shadow-xl border border-gray-100 hidden md:block animate-bounce">
                                <div className="flex items-center gap-3">
                                    <div className="bg-green-100 p-2 rounded-lg">
                                        <Check className="w-6 h-6 text-green-600" />
                                    </div>
                                    <div>
                                        <p className="text-sm text-gray-500">{t('exportDone')}</p>
                                        <p className="font-bold text-gray-900">{t('pdfGenerated')}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>
            </section>

            {/* Responsive Section */}
            <section className="bg-gray-900 text-white py-20 px-6">
                <div className="max-w-7xl mx-auto text-center">
                    <h2 className="text-3xl font-bold mb-12">{t('availableTitle')}</h2>
                    <div className="flex flex-wrap justify-center gap-12 text-gray-400">
                        <div className="flex flex-col items-center gap-4 hover:text-white transition-colors">
                            <Monitor className="w-16 h-16" aria-hidden="true" />
                            <span className="font-semibold">{t('deviceDesktop')}</span>
                        </div>
                        <div className="flex flex-col items-center gap-4 hover:text-white transition-colors">
                            <Laptop className="w-16 h-16" aria-hidden="true" />
                            <span className="font-semibold">{t('deviceLaptop')}</span>
                        </div>
                        <div className="flex flex-col items-center gap-4 hover:text-white transition-colors">
                            <Tablet className="w-16 h-16" aria-hidden="true" />
                            <span className="font-semibold">{t('deviceTablet')}</span>
                        </div>
                        <div className="flex flex-col items-center gap-4 hover:text-white transition-colors">
                            <Smartphone className="w-16 h-16" aria-hidden="true" />
                            <span className="font-semibold">{t('deviceMobile')}</span>
                        </div>
                    </div>
                </div>
            </section>

        </div>
    );
}

export default DemoPage;
