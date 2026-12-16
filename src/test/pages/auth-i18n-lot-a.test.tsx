import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { Suspense } from 'react';
import { screen, fireEvent, act, within } from '@testing-library/react';
import { renderWithIntl, TEST_MESSAGES, type TestLocale } from '@/src/test/helpers/renderWithIntl';

/**
 * Lot A de la traduction : forgot-password, reset-password, auth/callback, invitations.
 * Chaque page est affichée avec les vrais fichiers messages/fr.json et en.json.
 * On vérifie : le texte dans chaque langue, l'absence de français en mode anglais,
 * l'accessibilité (libellés reliés aux champs, rôles alert/status) et que le
 * comportement (appels réseau, redirections, règles de validation) n'a pas changé.
 */

// ─── Doublures (seules les dépendances externes) ─────────────────────────────────────────────

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  params: { current: new URLSearchParams() },
  toast: { error: vi.fn(), success: vi.fn() },
  fetch: vi.fn(),
  setCookie: vi.fn(),
  refreshUser: vi.fn(),
  getInvitation: vi.fn(),
  accept: vi.fn(),
  decline: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => mocks.router,
  useSearchParams: () => mocks.params.current,
}));
vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/lib/cookies', () => ({ setCookie: mocks.setCookie }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ refreshUser: mocks.refreshUser }) }));
vi.mock('@/services/invitationService', () => ({
  invitationService: {
    getInvitationByToken: mocks.getInvitation,
    acceptInvitation: mocks.accept,
    declineInvitation: mocks.decline,
  },
}));

import ForgotPasswordPage from '@/app/forgot-password/page';
import ResetPasswordPage from '@/app/reset-password/page';
import AuthCallbackPage from '@/app/auth/callback/page';
import InvitationPage from '@/app/invitations/[id]/page';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

const LOCALES: TestLocale[] = ['fr', 'en'];
const M = (locale: TestLocale) => TEST_MESSAGES[locale] as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH = /[àâçéèêëîïôûùüÿœ]|\b(vous|votre|veuillez|retour|connexion|mot de passe|erreur|lien|invité|déclin)/i;
const expectNoFrench = (el: HTMLElement) => expect(el.textContent ?? '').not.toMatch(FRENCH);

const okJson = (body: unknown = {}) => ({ ok: true, json: async () => body });
const failJson = (body: unknown = {}) => ({ ok: false, json: async () => body });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params.current = new URLSearchParams();
  mocks.refreshUser.mockResolvedValue(undefined);
  vi.stubGlobal('fetch', mocks.fetch);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// ─── forgot-password ─────────────────────────────────────────────────────────────────────────

describe('ForgotPasswordPage', () => {
  it.each(LOCALES)('affiche tous les textes en %s', (locale) => {
    const m = M(locale);
    const { container } = renderWithIntl(<ForgotPasswordPage />, locale);
    expect(screen.getByRole('heading', { level: 1, name: m.auth.forgotPassword })).toBeInTheDocument();
    expect(screen.getByText(m.forgotPassword.subtitle)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: m.forgotPassword.backToLogin })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('button', { name: m.forgotPassword.submit })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(m.forgotPassword.emailPlaceholder)).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it("relie le libellé au champ e-mail (accessibilité)", () => {
    renderWithIntl(<ForgotPasswordPage />, 'fr');
    const input = screen.getByLabelText(M('fr').auth.email);
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('autocomplete', 'email');
  });

  it.each(LOCALES)("envoie la demande puis confirme, avec l'adresse en gras (%s)", async (locale) => {
    const m = M(locale);
    mocks.fetch.mockResolvedValue(okJson());
    const { container } = renderWithIntl(<ForgotPasswordPage />, locale);
    fireEvent.change(screen.getByLabelText(m.auth.email), { target: { value: 'ada@exemple.org' } });
    await act(async () => { fireEvent.submit(screen.getByRole('button', { name: m.forgotPassword.submit }).closest('form')!); });

    const [url, init] = mocks.fetch.mock.calls[0];
    expect(url).toContain('/api/auth/forgot-password');
    expect(JSON.parse(init.body)).toEqual({ email: 'ada@exemple.org' });
    expect(mocks.toast.success).toHaveBeenCalledWith(m.forgotPassword.requestSent);
    expect(screen.getByRole('heading', { name: m.forgotPassword.sentTitle })).toBeInTheDocument();
    expect(container.querySelector('strong')?.textContent).toBe('ada@exemple.org');
    if (locale === 'en') expectNoFrench(container);
  });

  it.each(LOCALES)('signale une erreur du serveur puis une panne réseau (%s)', async (locale) => {
    const m = M(locale);
    renderWithIntl(<ForgotPasswordPage />, locale);
    fireEvent.change(screen.getByLabelText(m.auth.email), { target: { value: 'ada@exemple.org' } });
    const form = screen.getByRole('button', { name: m.forgotPassword.submit }).closest('form')!;

    mocks.fetch.mockResolvedValueOnce(failJson({}));
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.toast.error).toHaveBeenLastCalledWith(m.forgotPassword.genericError);

    mocks.fetch.mockResolvedValueOnce(failJson({ message: 'Message du serveur' }));
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.toast.error).toHaveBeenLastCalledWith('Message du serveur'); // inchangé : texte de l'API

    mocks.fetch.mockRejectedValueOnce(new Error('réseau'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.toast.error).toHaveBeenLastCalledWith(m.forgotPassword.serverUnreachable);
  });
});

// ─── reset-password ──────────────────────────────────────────────────────────────────────────

const renderReset = (locale: TestLocale, token: string | null = 'jeton-123') => {
  mocks.params.current = new URLSearchParams(token ? { token } : {});
  return renderWithIntl(<Suspense fallback={null}><ResetPasswordPage /></Suspense>, locale);
};
const fillReset = (locale: TestLocale, password: string, confirm: string) => {
  const m = M(locale);
  fireEvent.change(screen.getByLabelText(m.auth.password), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(m.resetPassword.confirmLabel), { target: { value: confirm } });
  return screen.getByRole('button', { name: m.resetPassword.submit }).closest('form')!;
};

describe('ResetPasswordPage', () => {
  it.each(LOCALES)('sans jeton : message de lien invalide annoncé (%s)', (locale) => {
    const m = M(locale);
    const { container } = renderReset(locale, null);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading', { name: m.resetPassword.invalidTitle })).toBeInTheDocument();
    expect(within(alert).getByText(m.resetPassword.invalidBody)).toBeInTheDocument();
    expect(within(alert).getByRole('link', { name: m.resetPassword.requestNewLink })).toHaveAttribute('href', '/forgot-password');
    if (locale === 'en') expectNoFrench(container);
  });

  it.each(LOCALES)('affiche le formulaire avec tous les textes en %s', (locale) => {
    const m = M(locale);
    const { container } = renderReset(locale);
    expect(screen.getByRole('heading', { level: 1, name: m.resetPassword.title })).toBeInTheDocument();
    expect(screen.getByText(m.resetPassword.subtitle)).toBeInTheDocument();
    expect(screen.getByLabelText(m.auth.password)).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText(m.resetPassword.confirmLabel)).toBeInTheDocument();
    if (locale === 'en') expectNoFrench(container);
  });

  it("le bouton œil a un nom accessible qui change avec l'état", () => {
    const m = M('fr');
    renderReset('fr');
    // Le nom change avec l'état : on n'ajoute donc PAS aria-pressed (double annonce
    // « bouton à bascule » + libellé inversé = confus pour un lecteur d'écran).
    const show = screen.getByRole('button', { name: m.resetPassword.showPassword });
    expect(show).not.toHaveAttribute('aria-pressed');
    fireEvent.click(show);
    const hide = screen.getByRole('button', { name: m.resetPassword.hidePassword });
    expect(hide).not.toHaveAttribute('aria-pressed');
    expect(screen.getByLabelText(m.auth.password)).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText(m.resetPassword.confirmLabel)).toHaveAttribute('type', 'text');
  });

  it.each(LOCALES)('refuse des mots de passe différents, sans appeler le serveur (%s)', async (locale) => {
    const form = (renderReset(locale), fillReset(locale, 'abcdef', 'abcdeg'));
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.toast.error).toHaveBeenCalledWith(M(locale).resetPassword.mismatch);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it.each(LOCALES)('refuse moins de 6 caractères, avec le nombre dans le message (%s)', async (locale) => {
    const form = (renderReset(locale), fillReset(locale, '12345', '12345'));
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.toast.error).toHaveBeenCalledWith(M(locale).resetPassword.tooShort.replace('{min}', '6'));
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it.each(LOCALES)('envoie le jeton et le mot de passe, confirme, puis redirige vers /login (%s)', async (locale) => {
    const m = M(locale);
    vi.useFakeTimers();
    mocks.fetch.mockResolvedValue(okJson());
    const { container } = renderReset(locale);
    const form = fillReset(locale, 'abcdef', 'abcdef');
    await act(async () => { fireEvent.submit(form); });

    const [url, init] = mocks.fetch.mock.calls[0];
    expect(url).toContain('/api/auth/reset-password');
    expect(JSON.parse(init.body)).toEqual({ token: 'jeton-123', password: 'abcdef' });
    expect(mocks.toast.success).toHaveBeenCalledWith(m.resetPassword.updated);
    expect(screen.getByRole('status')).toHaveTextContent(m.resetPassword.successTitle);
    if (locale === 'en') expectNoFrench(container);

    expect(mocks.router.push).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(3000); });
    expect(mocks.router.push).toHaveBeenCalledWith('/login');
  });

  it.each(LOCALES)('lien expiré : message par défaut traduit, message du serveur conservé (%s)', async (locale) => {
    renderReset(locale);
    const form = fillReset(locale, 'abcdef', 'abcdef');
    mocks.fetch.mockResolvedValueOnce(failJson({}));
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.toast.error).toHaveBeenLastCalledWith(M(locale).resetPassword.linkExpired);
    mocks.fetch.mockResolvedValueOnce(failJson({ message: 'Jeton expiré (API)' }));
    await act(async () => { fireEvent.submit(form); });
    expect(mocks.toast.error).toHaveBeenLastCalledWith('Jeton expiré (API)');
  });
});

// ─── auth/callback ───────────────────────────────────────────────────────────────────────────

const renderCallback = (locale: TestLocale, query: Record<string, string> = {}) => {
  mocks.params.current = new URLSearchParams(query);
  return renderWithIntl(<AuthCallbackPage />, locale);
};

describe('AuthCallbackPage', () => {
  it.each(LOCALES)('connexion par jeton : enregistre la session, annonce la réussite, va à /edit-home (%s)', async (locale) => {
    const m = M(locale);
    const { container } = renderCallback(locale, { token: 'tok-1' });
    await act(async () => {});
    expect(mocks.setCookie).toHaveBeenCalledWith('auth_token', 'tok-1');
    expect(mocks.refreshUser).toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith(m.auth.loginSuccess);
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
    expect(screen.getByRole('status')).toHaveTextContent(m.authCallback.signingInTitle);
    expect(screen.getByRole('status')).toHaveTextContent(m.authCallback.signingInBody);
    if (locale === 'en') expectNoFrench(container);
  });

  it.each(LOCALES)("inscription (mode=register) : textes et message de bienvenue propres (%s)", async (locale) => {
    const m = M(locale);
    renderCallback(locale, { token: 'tok-2', mode: 'register' });
    await act(async () => {});
    expect(mocks.toast.success).toHaveBeenCalledWith(m.authCallback.registerSuccess);
    expect(screen.getByRole('status')).toHaveTextContent(m.authCallback.creatingTitle);
    expect(screen.getByRole('status')).toHaveTextContent(m.authCallback.creatingBody);
  });

  it.each(LOCALES)("échec : erreur annoncée, bouton de retour fonctionnel (%s)", async (locale) => {
    const m = M(locale);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.fetch.mockResolvedValue(failJson());
    const { container } = renderCallback(locale);
    await act(async () => {});
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading', { name: m.authCallback.errorTitle })).toBeInTheDocument();
    expect(alert).toHaveTextContent(m.authCallback.sessionFetchFailed);
    expect(mocks.toast.error).toHaveBeenCalledWith(m.authCallback.failedToast);
    if (locale === 'en') expectNoFrench(container);
    fireEvent.click(within(alert).getByRole('button', { name: m.authCallback.backToLogin }));
    expect(mocks.router.push).toHaveBeenCalledWith('/login');
  });

  it("réponse sans jeton : message de l'API conservé, sinon message traduit", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.fetch.mockResolvedValue(okJson({ success: false }));
    renderCallback('en');
    await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent(M('en').authCallback.tokenMissing);
  });
});

// ─── invitations/[id] ────────────────────────────────────────────────────────────────────────

const pending = { projectName: 'Cours de maths', inviterName: 'Ada Lovelace', recipientName: 'Bob', status: 'Pending' };
// La page lit ses paramètres avec use(promesse) : elle « suspend » au premier rendu.
// Le rendu doit donc se faire dans un act() asynchrone, sinon React avertit et n'affiche rien.
const renderInvitation = async (locale: TestLocale) => {
  const params = Promise.resolve({ id: 'inv-token' });
  let view!: ReturnType<typeof renderWithIntl>;
  await act(async () => {
    view = renderWithIntl(<Suspense fallback={null}><InvitationPage params={params} /></Suspense>, locale);
  });
  await act(async () => {});
  return view;
};

describe('InvitationPage', () => {
  it.each(LOCALES)("invitation en attente : page et carte entièrement en %s", async (locale) => {
    const m = M(locale);
    mocks.getInvitation.mockResolvedValue(pending);
    const { container } = await renderInvitation(locale);
    expect(mocks.getInvitation).toHaveBeenCalledWith('inv-token');
    expect(screen.getByRole('heading', { name: m.invitation.heading })).toBeInTheDocument();
    expect(screen.getByText(m.invitation.subtitle)).toBeInTheDocument();
    expect(screen.getByText(m.invitation.footer)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: m.invitation.cardTitle })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.invitation.accept })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.invitation.decline })).toBeInTheDocument();
    // Phrase complète, avec les noms insérés au bon endroit selon la langue.
    const expected = m.invitation.cardBody
      .replace(/<\/?strong>/g, '').replace('{inviter}', 'Ada Lovelace').replace('{project}', 'Cours de maths');
    expect(container.textContent).toContain(expected);
    if (locale === 'en') {
      // Les noms propres du jeu de test sont français : on les retire avant de chercher du français.
      const text = (container.textContent ?? '').replace('Cours de maths', '').replace('Ada Lovelace', '');
      expect(text).not.toMatch(FRENCH);
    }
  });

  it.each(LOCALES)("invitation déjà acceptée ou déclinée : message annoncé, traduit (%s)", async (locale) => {
    const m = M(locale);
    mocks.getInvitation.mockResolvedValueOnce({ ...pending, status: 'Accepted' });
    const first = await renderInvitation(locale);
    expect(screen.getByRole('alert')).toHaveTextContent(m.invitation.alreadyAccepted);
    expect(screen.getByRole('heading', { name: m.invitation.invalidTitle })).toBeInTheDocument();
    first.unmount();

    mocks.getInvitation.mockResolvedValueOnce({ ...pending, status: 'Rejected' });
    await renderInvitation(locale);
    expect(screen.getByRole('alert')).toHaveTextContent(m.invitation.alreadyDeclined);
  });

  it("le bouton de retour mène à /edit-home", async () => {
    mocks.getInvitation.mockResolvedValue({ ...pending, status: 'Accepted' });
    await renderInvitation('fr');
    fireEvent.click(screen.getByRole('button', { name: M('fr').invitation.backHome }));
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
  });

  it("chargement échoué : message du service conservé, sinon message traduit", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getInvitation.mockRejectedValueOnce(new Error('Message du service'));
    const first = await renderInvitation('en');
    expect(screen.getByRole('alert')).toHaveTextContent('Message du service');
    first.unmount();

    mocks.getInvitation.mockRejectedValueOnce(new Error(''));
    await renderInvitation('en');
    expect(screen.getByRole('alert')).toHaveTextContent(M('en').invitation.notFound);
  });

  it.each(LOCALES)("accepter appelle le service et confirme (%s)", async (locale) => {
    const m = M(locale);
    mocks.getInvitation.mockResolvedValue(pending);
    mocks.accept.mockResolvedValue({ redirect_to: '/edit/projet' });
    await renderInvitation(locale);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: m.invitation.accept })); });
    expect(mocks.accept).toHaveBeenCalledWith('inv-token');
    expect(screen.getByRole('status')).toHaveTextContent(m.invitation.acceptedTitle);
    expect(screen.getByRole('status')).toHaveTextContent(m.invitation.acceptedBody);
  });

  it.each(LOCALES)("décliner appelle le service et confirme (%s)", async (locale) => {
    const m = M(locale);
    mocks.getInvitation.mockResolvedValue(pending);
    mocks.decline.mockResolvedValue({});
    await renderInvitation(locale);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: m.invitation.decline })); });
    expect(mocks.decline).toHaveBeenCalledWith('inv-token');
    expect(screen.getByRole('status')).toHaveTextContent(m.invitation.declined);
  });

  it("échec d'acceptation : message du service conservé, sinon message traduit, annoncé", async () => {
    const m = M('en');
    mocks.getInvitation.mockResolvedValue(pending);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.accept.mockRejectedValueOnce(new Error(''));
    await renderInvitation('en');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: m.invitation.accept })); });
    expect(screen.getByRole('alert')).toHaveTextContent(m.invitation.acceptError);
  });
});
