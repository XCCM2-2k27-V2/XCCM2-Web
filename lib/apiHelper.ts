// lib/apiHelper.ts
import { API_ROUTES } from '@/lib/routes';

/**
 * Récupère le token d'authentification depuis les cookies
 */
export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  const value = `; ${document.cookie}`;
  const parts = value.split(`; auth_token=`);
  if (parts.length === 2) return parts.pop()?.split(';').shift() || null;
  return null;
}

/**
 * Crée les headers pour les requêtes authentifiées
 */
export function getAuthHeaders(): HeadersInit {
  const token = getAuthToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  return headers;
}

/**
 * Wrapper fetch avec gestion automatique de l'authentification
 */
export async function authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const authHeaders = getAuthHeaders();
  
  // If the body is FormData, we MUST NOT set Content-Type: application/json
  // The browser will automatically set Content-Type: multipart/form-data with the boundary
  const headers: any = {
    ...authHeaders,
    ...options.headers,
  };

  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  // Détection globale de l'expiration du token
  if (response.status === 401 && typeof window !== 'undefined') {
    // Éviter les boucles si on est déjà en train de vérifier l'auth ou de se déconnecter
    if (!url.includes(API_ROUTES.auth.me) && !url.includes(API_ROUTES.auth.logout)) {
      console.warn("🔒 Session expirée détectée via 401. Notification globale envoyée.");
      window.dispatchEvent(new CustomEvent('xccm2:auth-expired'));
    }
  }

  return response;
}

// ---------------------------------------------------------------------------
// Messages d'erreur compréhensibles
// ---------------------------------------------------------------------------

export type ErrorKind = 'network' | 'timeout' | 'unknown';

/** Erreur destinée à l'utilisateur : `message` est lisible, `technicalMessage` sert au débogage. */
export class ApiError extends Error {
  status?: number;
  kind?: ErrorKind;
  technicalMessage: string;

  constructor(
    message: string,
    options: { status?: number; kind?: ErrorKind; technicalMessage?: string } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.kind = options.kind;
    this.technicalMessage = options.technicalMessage ?? message;
  }
}

const MSG_VALIDATION = "Les informations envoyées ne sont pas valides. Vérifiez-les et réessayez.";
const MSG_TIMEOUT = "Le serveur met trop de temps à répondre. Réessayez dans un instant.";
const MSG_NETWORK = "Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez.";
const MSG_SERVER = "Un problème est survenu de notre côté. Réessayez dans un instant ; s'il persiste, prévenez l'équipe.";
const MSG_UNKNOWN = "Une erreur inattendue est survenue. Réessayez.";

const STATUS_MESSAGES: Record<number, string> = {
  400: MSG_VALIDATION,
  401: "Votre session a expiré. Reconnectez-vous pour continuer.",
  403: "Vous n'avez pas l'autorisation d'effectuer cette action.",
  404: "L'élément demandé est introuvable. Il a peut-être été supprimé ou déplacé.",
  408: MSG_TIMEOUT,
  409: "Cette action est impossible : elle entre en conflit avec des données existantes.",
  413: "Le fichier envoyé est trop volumineux.",
  422: MSG_VALIDATION,
  429: "Trop de tentatives en peu de temps. Patientez quelques minutes avant de réessayer.",
};

/**
 * Transforme une erreur (ou un code HTTP) en phrase compréhensible, sans code technique.
 * Exemples : getFriendlyErrorMessage(404), getFriendlyErrorMessage(error)
 */
export function getFriendlyErrorMessage(error: any): string {
  if (error instanceof ApiError) return error.message;

  const status: number | undefined = typeof error === 'number' ? error : error?.status;
  if (status) {
    if (STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
    if (status >= 500) return MSG_SERVER;
  }

  const text = String(error?.message ?? '');
  if (error?.name === 'AbortError' || /timeout/i.test(text)) return MSG_TIMEOUT;
  if (/failed to fetch|network|load failed/i.test(text)) return MSG_NETWORK;
  return MSG_UNKNOWN;
}

/** Convertit n'importe quelle erreur en ApiError lisible (le texte technique est conservé). */
export function toApiError(error: any): ApiError {
  if (error instanceof ApiError) return error;
  const text = String(error?.message ?? error ?? '');
  const kind: ErrorKind =
    error?.name === 'AbortError' || /timeout/i.test(text)
      ? 'timeout'
      : /failed to fetch|network|load failed/i.test(text)
        ? 'network'
        : 'unknown';
  return new ApiError(getFriendlyErrorMessage(error), {
    status: error?.status,
    kind,
    technicalMessage: text,
  });
}
