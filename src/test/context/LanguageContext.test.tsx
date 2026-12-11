import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';

// Routeur stable (comme dans Next.js) avec un refresh observable.
const { router, auth } = vi.hoisted(() => ({
  router: { refresh: vi.fn() },
  auth: { current: undefined as undefined | { user: { user_id: string } | null } },
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
// Session simulée : undefined = hors AuthProvider, { user } = utilisateur connecté.
vi.mock('@/context/AuthContext', () => ({ useOptionalAuth: () => auth.current }));

import { LanguageProvider, useLanguage } from '@/context/LanguageContext';

function Wrapper({ children }: { children: React.ReactNode }) {
  return <LanguageProvider>{children}</LanguageProvider>;
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = '';
  auth.current = undefined;
  router.refresh.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LanguageProvider / useLanguage', () => {
  it('fournit la langue par défaut "fr" si navigator.language n est pas anglais', async () => {
    vi.stubGlobal('navigator', { ...navigator, language: 'fr-FR' });
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    await act(async () => {});
    expect(result.current.language).toBe('fr');
  });

  it('lit la langue depuis localStorage si présente', async () => {
    localStorage.setItem('xccm2_language', 'en');
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    await act(async () => {});
    expect(result.current.language).toBe('en');
  });

  it('setLanguage change la langue', async () => {
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    act(() => { result.current.setLanguage('en'); });
    expect(result.current.language).toBe('en');
  });

  it('lève une erreur si useLanguage est utilisé hors Provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useLanguage())).toThrow(
      'useLanguage must be used within LanguageProvider'
    );
    spy.mockRestore();
  });

  it('ignore une valeur inconnue dans localStorage', async () => {
    localStorage.setItem('xccm2_language', 'de');
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    await act(async () => {});
    expect(result.current.language).toBe('en');
  });
});

describe('Rafraîchissement de la page', () => {
  it('ne rafraîchit pas au chargement si la langue est déjà celle de la page', async () => {
    document.documentElement.lang = 'fr';
    localStorage.setItem('xccm2_language', 'fr');
    renderHook(() => useLanguage(), { wrapper: Wrapper });
    await act(async () => {});
    expect(router.refresh).not.toHaveBeenCalled(); // avant : 2 rafraîchissements à chaque chargement
  });

  it('rafraîchit une seule fois si la langue enregistrée diffère de la page', async () => {
    document.documentElement.lang = 'fr';
    localStorage.setItem('xccm2_language', 'en');
    renderHook(() => useLanguage(), { wrapper: Wrapper });
    await act(async () => {});
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('écrit le cookie lu par le serveur', async () => {
    document.documentElement.lang = 'fr';
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    act(() => { result.current.setLanguage('en'); });
    expect(document.cookie).toContain('NEXT_LOCALE=en');
    expect(localStorage.getItem('xccm2_language')).toBe('en');
  });
});

describe('Synchronisation avec le profil', () => {
  beforeEach(() => {
    document.documentElement.lang = 'fr';
    localStorage.setItem('xccm2_language', 'fr');
  });

  it('applique la langue du profil à la connexion', async () => {
    auth.current = { user: { user_id: 'u1' } };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ data: { settings: { language: 'en' } } }));
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.language).toBe('en'));
  });

  it('enregistre la langue actuelle si le profil n en a pas', async () => {
    auth.current = { user: { user_id: 'u1' } };
    const spy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ data: { settings: {} } }))   // lecture du profil
      .mockResolvedValueOnce(jsonResponse({ success: true }));           // enregistrement
    renderHook(() => useLanguage(), { wrapper: Wrapper });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    const [, opts] = spy.mock.calls[1] as [string, RequestInit];
    expect(opts.method).toBe('PATCH');
    expect(JSON.parse(opts.body as string)).toEqual({ language: 'fr' });
  });

  it('enregistre dans le profil le choix d un utilisateur connecté', async () => {
    auth.current = { user: { user_id: 'u1' } };
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ data: { settings: { language: 'fr' } } }));
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1)); // lecture du profil terminée
    act(() => { result.current.setLanguage('en'); });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(JSON.parse((spy.mock.calls[1][1] as RequestInit).body as string)).toEqual({ language: 'en' });
  });

  it('n écrase pas un choix fait pendant la lecture du profil', async () => {
    auth.current = { user: { user_id: 'u1' } };
    let answer!: (r: Response) => void;
    vi.spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => new Promise<Response>((r) => { answer = r; })) // profil lent
      .mockResolvedValue(jsonResponse({ success: true }));
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    act(() => { result.current.setLanguage('en'); });              // choix pendant la requête
    await act(async () => { answer(jsonResponse({ data: { settings: { language: 'fr' } } })); });
    expect(result.current.language).toBe('en');
  });

  it('garde la langue du navigateur si le profil est injoignable', async () => {
    auth.current = { user: { user_id: 'u1' } };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('hors ligne'));
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    await act(async () => {});
    expect(result.current.language).toBe('fr');
  });

  it('n appelle pas l API sans utilisateur connecté', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const { result } = renderHook(() => useLanguage(), { wrapper: Wrapper });
    act(() => { result.current.setLanguage('en'); });
    await act(async () => {});
    expect(spy).not.toHaveBeenCalled();
  });
});
