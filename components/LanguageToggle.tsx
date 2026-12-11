'use client'

import React from 'react';
import { useLanguage } from '@/context/LanguageContext';
import type { Language } from '@/services/locales';

/** Langues proposées : code affiché et nom complet de la langue. */
const OPTIONS: { code: Language; label: string; name: string }[] = [
  { code: 'fr', label: 'FR', name: 'Français' },
  { code: 'en', label: 'EN', name: 'English' },
];

const LanguageToggle: React.FC = () => {
  const { language, setLanguage } = useLanguage();

  return (
    // Groupe nommé : les lecteurs d'écran annoncent « Langue / Language, groupe ».
    <div className="flex items-center gap-2" role="group" aria-label="Langue / Language">
      {OPTIONS.map(({ code, label, name }) => {
        const active = language === code;
        return (
          <button
            key={code}
            type="button" // n'envoie pas un formulaire si le sélecteur est placé dans un <form>
            onClick={() => setLanguage(code)}
            aria-pressed={active} // annonce la langue sélectionnée
            // Nom accessible commençant par le texte visible (critère WCAG 2.5.3),
            // complété par le nom de la langue au lieu de « F R » épelé.
            aria-label={`${label} – ${name}`}
            lang={code} // prononciation correcte du nom de la langue
            title={name}
            // Focus visible au clavier (focus-visible : pas d'anneau au clic de souris).
            className={`px-2 py-1 text-[10px] font-bold rounded transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#99334C] ${active ? 'bg-[#99334C] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};

export default LanguageToggle;
