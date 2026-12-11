import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isSupportedLanguage,
  languageFromAcceptHeader,
  resolveLocale,
  browserLanguage,
  fetchProfileLanguage,
  saveProfileLanguage,
} from '@/services/locales';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isSupportedLanguage', () => {
  it('accepte fr et en uniquement', () => {
    expect(isSupportedLanguage('fr')).toBe(true);
    expect(isSupportedLanguage('en')).toBe(true);
    expect(isSupportedLanguage('de')).toBe(false);
    expect(isSupportedLanguage('../fr')).toBe(false);
    expect(isSupportedLanguage(null)).toBe(false);
  });
});

describe('languageFromAcceptHeader', () => {
  it('prend la première langue prise en charge', () => {
    expect(languageFromAcceptHeader('en-US,en;q=0.9,fr;q=0.8')).toBe('en');
    expect(languageFromAcceptHeader('fr-CM,fr;q=0.9,en;q=0.8')).toBe('fr');
  });

  it('ignore les langues non prises en charge', () => {
    expect(languageFromAcceptHeader('de-DE,en;q=0.7')).toBe('en');
  });

  it('respecte les poids q, quel que soit l\'ordre', () => {
    expect(languageFromAcceptHeader('fr;q=0.2,en;q=0.9')).toBe('en');
  });

  it('ignore une langue de poids nul', () => {
    expect(languageFromAcceptHeader('en;q=0,fr;q=0.5')).toBe('fr');
  });

  it('renvoie null si rien ne correspond', () => {
    expect(languageFromAcceptHeader('de,es')).toBeNull();
    expect(languageFromAcceptHeader('')).toBeNull();
    expect(languageFromAcceptHeader(null)).toBeNull();
  });
});

describe('resolveLocale', () => {
  it('utilise le cookie s\'il est valide', () => {
    expect(resolveLocale('en', 'fr')).toBe('en');
  });

  it('ignore un cookie inconnu (qui faisait planter la page)', () => {
    expect(resolveLocale('de', null)).toBe('fr');
    expect(resolveLocale('../../package', 'en-US')).toBe('en');
  });

  it('suit la langue du navigateur sans cookie', () => {
    expect(resolveLocale(undefined, 'en-GB,en;q=0.9')).toBe('en');
  });

  it('se rabat sur le français', () => {
    expect(resolveLocale(undefined, undefined)).toBe('fr');
  });
});

describe('browserLanguage', () => {
  it('parcourt toutes les langues du navigateur', () => {
    vi.stubGlobal('navigator', { language: 'de-DE', languages: ['de-DE', 'en-US'] });
    expect(browserLanguage()).toBe('en');
  });

  it('se rabat sur navigator.language, puis sur le français', () => {
    vi.stubGlobal('navigator', { language: 'en-US' });
    expect(browserLanguage()).toBe('en');
    vi.stubGlobal('navigator', { language: 'de-DE' });
    expect(browserLanguage()).toBe('fr');
  });
});

describe('fetchProfileLanguage / saveProfileLanguage', () => {
  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('lit la langue du profil', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ data: { settings: { language: 'en' } } }));
    await expect(fetchProfileLanguage()).resolves.toBe('en');
  });

  it('renvoie null si le profil n\'a pas de langue valide', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ data: { settings: { language: 'xx' } } }));
    await expect(fetchProfileLanguage()).resolves.toBeNull();
  });

  it('lève une erreur si la requête échoue', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}, 401));
    await expect(fetchProfileLanguage()).rejects.toThrow('HTTP 401');
  });

  it('enregistre la langue avec PATCH, sans autre clé', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ success: true }));
    await saveProfileLanguage('en');
    const [url, opts] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/api/user/settings');
    expect(opts.method).toBe('PATCH');
    expect(JSON.parse(opts.body as string)).toEqual({ language: 'en' });
  });
});
