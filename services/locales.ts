/**
 * Langues de l'application : liste de référence, détection de la langue préférée
 * et enregistrement du choix dans le profil de l'utilisateur.
 *
 * Utilisé côté serveur (i18n/request.ts) et côté navigateur (context/LanguageContext.tsx).
 * Les fonctions qui appellent l'API ne s'exécutent que dans le navigateur.
 */
import { getAuthHeaders } from '@/lib/apiHelper';

export type Language = 'fr' | 'en';

/** Langues prises en charge : une par fichier messages/*.json. */
export const SUPPORTED_LANGUAGES: readonly Language[] = ['fr', 'en'];

/** Langue utilisée quand aucune préférence n'est connue. */
export const DEFAULT_LANGUAGE: Language = 'fr';

/** Cookie lu par le serveur (i18n/request.ts) pour choisir la langue des textes. */
export const LANGUAGE_COOKIE = 'NEXT_LOCALE';

/** Clé du choix de langue dans le stockage du navigateur. */
export const LANGUAGE_STORAGE_KEY = 'xccm2_language';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').trim();

/** Vrai si la valeur est une langue prise en charge ("fr" ou "en"). */
export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/**
 * Trouve la langue préférée parmi celles prises en charge, à partir d'une liste
 * au format de l'en-tête Accept-Language (ex. "de-DE,en;q=0.9,fr;q=0.8").
 * Les poids q sont respectés ; à poids égal, l'ordre de la liste départage.
 * @returns la langue trouvée, ou null si aucune n'est prise en charge
 */
export function languageFromAcceptHeader(header: string | null | undefined): Language | null {
  if (!header) return null;

  const candidates = header.split(',').map((part, index) => {
    const [tag, ...params] = part.trim().split(';');
    const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
    const weight = q ? Number(q.slice(2)) : 1;
    return {
      lang: tag.trim().toLowerCase().split('-')[0], // "en-US" → "en"
      weight: Number.isFinite(weight) ? weight : 0,
      index,
    };
  });

  candidates.sort((a, b) => b.weight - a.weight || a.index - b.index);
  const match = candidates.find((c) => c.weight > 0 && isSupportedLanguage(c.lang));
  return match ? (match.lang as Language) : null;
}

/**
 * Langue utilisée par le serveur pour rendre une page :
 * 1. le cookie NEXT_LOCALE, s'il contient une langue prise en charge ;
 * 2. sinon la langue préférée du navigateur (première visite) ;
 * 3. sinon le français.
 *
 * Toute autre valeur du cookie est ignorée. Avant, une valeur inconnue (ex. "de")
 * faisait échouer le chargement du fichier de traductions, et donc toute la page.
 */
export function resolveLocale(
  cookieValue: string | null | undefined,
  acceptLanguage: string | null | undefined
): Language {
  if (isSupportedLanguage(cookieValue)) return cookieValue;
  return languageFromAcceptHeader(acceptLanguage) ?? DEFAULT_LANGUAGE;
}

/**
 * Langue préférée du navigateur, côté client.
 * Parcourt toutes les langues configurées (navigator.languages) et pas seulement
 * la première : un navigateur réglé « allemand puis anglais » obtient l'anglais.
 */
export function browserLanguage(): Language {
  if (typeof navigator === 'undefined') return DEFAULT_LANGUAGE;
  const list = navigator.languages?.length ? navigator.languages.join(',') : navigator.language;
  return languageFromAcceptHeader(list) ?? DEFAULT_LANGUAGE;
}

/**
 * Lit la langue enregistrée dans le profil de l'utilisateur connecté.
 * @returns la langue, ou null si le profil n'en contient pas (encore) de valide
 * @throws si la requête échoue (hors ligne, session expirée…)
 */
export async function fetchProfileLanguage(): Promise<Language | null> {
  const response = await fetch(`${API_BASE_URL}/api/user/settings`, {
    headers: getAuthHeaders(),
  });
  if (!response.ok) throw new Error(`Lecture des préférences impossible (HTTP ${response.status})`);

  const body = await response.json();
  const language = body?.data?.settings?.language;
  return isSupportedLanguage(language) ? language : null;
}

/**
 * Enregistre la langue dans le profil de l'utilisateur connecté.
 * PATCH ne modifie que la clé "language" : thème, notifications et état
 * de l'onboarding sont conservés.
 * @throws si la requête échoue
 */
export async function saveProfileLanguage(language: Language): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/user/settings`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ language }),
  });
  if (!response.ok) throw new Error(`Enregistrement de la langue impossible (HTTP ${response.status})`);
}
