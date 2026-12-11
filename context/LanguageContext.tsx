'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOptionalAuth } from '@/context/AuthContext';
import {
  Language,
  DEFAULT_LANGUAGE,
  LANGUAGE_COOKIE,
  LANGUAGE_STORAGE_KEY,
  isSupportedLanguage,
  browserLanguage,
  fetchProfileLanguage,
  saveProfileLanguage,
} from '@/services/locales';

type LanguageContextType = {
  language: Language;
  setLanguage: (l: Language) => void;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

/**
 * Langue dans laquelle le serveur a rendu la page.
 * Le layout écrit <html lang={locale}> à partir du cookie NEXT_LOCALE
 * (ou de la langue du navigateur à la première visite, voir i18n/request.ts).
 */
function renderedLanguage(): Language | null {
  if (typeof document === 'undefined') return null;
  const lang = document.documentElement.lang;
  return isSupportedLanguage(lang) ? lang : null;
}

/** Choix enregistré dans ce navigateur, s'il est valide. */
function storedLanguage(): Language | null {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isSupportedLanguage(stored) ? stored : null;
  } catch {
    return null; // stockage indisponible (navigation privée stricte…)
  }
}

/**
 * Fournit la langue de l'interface et la conserve :
 * - dans le navigateur (localStorage et cookie lu par le serveur), pour tous les visiteurs ;
 * - dans le profil de l'utilisateur connecté, pour la retrouver sur un autre appareil.
 *
 * À la connexion, la langue du profil fait foi. Si le profil n'en a pas encore,
 * on y enregistre la langue actuelle.
 */
export const LanguageProvider = ({ children }: { children: React.ReactNode }) => {
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);
  const router = useRouter();
  const userId = useOptionalAuth()?.user?.user_id ?? null;

  // Dernier routeur connu, lu via une référence : applyLanguage reste ainsi stable,
  // et la synchronisation avec le profil ne se relance qu'au changement de compte.
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  // Langue des textes actuellement rendus par le serveur. Avant, la page était
  // rafraîchie deux fois à chaque chargement, même sans changement de langue :
  // on ne rafraîchit plus que si la langue change vraiment.
  const renderedRef = useRef<Language | null>(null);
  // Langue courante, lisible dans les effets sans les relancer.
  const languageRef = useRef<Language>(DEFAULT_LANGUAGE);
  // Incrémenté à chaque choix de l'utilisateur : une lecture du profil encore
  // en cours ne doit pas écraser un choix fait entre-temps.
  const choiceVersionRef = useRef(0);
  const initializedRef = useRef(false);

  /** Applique une langue dans le navigateur, sans l'enregistrer dans le profil. */
  const applyLanguage = useCallback((next: Language) => {
    languageRef.current = next;
    setLanguageState(next);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // stockage indisponible : le cookie suffit pour le serveur
    }
    document.cookie = `${LANGUAGE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;

    if (renderedRef.current !== next) {
      renderedRef.current = next;
      routerRef.current.refresh(); // le serveur relit le cookie et renvoie les textes dans la nouvelle langue
    }
  }, []);

  // 1. Au premier chargement : choix enregistré dans ce navigateur, sinon langue
  //    de la page rendue, sinon langue du navigateur.
  useEffect(() => {
    if (initializedRef.current) return; // une seule fois, y compris en mode strict de React
    initializedRef.current = true;
    renderedRef.current = renderedLanguage();
    applyLanguage(storedLanguage() ?? renderedRef.current ?? browserLanguage());
  }, [applyLanguage]);

  // 2. À la connexion (ou au changement de compte) : synchronisation avec le profil.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const versionAtStart = choiceVersionRef.current;

    (async () => {
      try {
        const profileLanguage = await fetchProfileLanguage();
        // Composant démonté, ou langue choisie par l'utilisateur pendant la requête.
        if (cancelled || choiceVersionRef.current !== versionAtStart) return;

        if (profileLanguage) applyLanguage(profileLanguage);
        else await saveProfileLanguage(languageRef.current); // premier enregistrement
      } catch (err) {
        // Profil injoignable : on garde la langue du navigateur, sans bloquer l'interface.
        console.warn('[LanguageContext] Synchronisation de la langue avec le profil impossible :', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, applyLanguage]);

  /** Choix de l'utilisateur (sélecteur, page Paramètres) : appliqué puis enregistré. */
  const setLanguage = useCallback((next: Language) => {
    if (!isSupportedLanguage(next)) return;
    choiceVersionRef.current += 1;
    applyLanguage(next);

    if (userId) {
      saveProfileLanguage(next).catch((err) => {
        // Le choix reste appliqué dans ce navigateur ; il sera réenregistré au prochain changement.
        console.warn('[LanguageContext] Enregistrement de la langue dans le profil impossible :', err);
      });
    }
  }, [applyLanguage, userId]);

  // Objet stable : évite de re-rendre tous les composants qui lisent la langue
  // quand le fournisseur se re-rend pour une autre raison.
  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
};
