import { getRequestConfig } from 'next-intl/server';
import { headers, cookies } from 'next/headers';
import { LANGUAGE_COOKIE, resolveLocale } from '@/services/locales';

/**
 * Langue et traductions utilisées pour rendre chaque page côté serveur.
 *
 * Les adresses n'ont pas de préfixe de langue (/fr/…, /en/…) : la langue vient
 * du cookie NEXT_LOCALE, posé par LanguageContext. À la première visite, sans
 * cookie, on suit la langue du navigateur (en-tête Accept-Language) : la page
 * arrive directement dans la bonne langue, sans second chargement.
 */
export default getRequestConfig(async () => {
    const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);

    // Toujours "fr" ou "en" : une valeur de cookie inconnue ne peut plus faire échouer l'import.
    const locale = resolveLocale(
        cookieStore.get(LANGUAGE_COOKIE)?.value,
        headerStore.get('accept-language')
    );

    return {
        locale,
        messages: (await import(`../messages/${locale}.json`)).default
    };
});
