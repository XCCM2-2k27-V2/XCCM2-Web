import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Lot B de la traduction : page d'inscription (/register) + liens légaux de la page de connexion.
 * La page est affichée avec les VRAIS fichiers messages/fr.json et en.json (pas une doublure
 * qui renvoie les clés). On vérifie : le texte dans chaque langue, l'absence de français en
 * mode anglais, l'accessibilité, et que les règles et appels existants n'ont pas changé.
 */

// ─── Doublures (seulement les dépendances externes) ──────────────────────────────────────────

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  params: { current: new URLSearchParams() },
  toast: { error: vi.fn(), success: vi.fn() },
  register: vi.fn(),
  login: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => mocks.router,
  useSearchParams: () => mocks.params.current,
}));
vi.mock('react-hot-toast', () => ({ default: mocks.toast, toast: mocks.toast }));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ register: mocks.register, login: mocks.login, authUser: null, isLoading: false }),
}));

import RegisterPage from '@/app/register/page';
import LoginPage from '@/app/login/page';

// ─── Outils ──────────────────────────────────────────────────────────────────────────────────

type Locale = 'fr' | 'en';
const LOCALES: Locale[] = ['fr', 'en'];
const MESSAGES = { fr, en } as const;
const M = (locale: Locale) => MESSAGES[locale] as any;

/** Mots et accents propres au français : ne doivent jamais apparaître en mode anglais. */
const FRENCH = /[àâçéèêëîïôûùüÿœ]|\b(vous|votre|veuillez|retour|connexion|mot de passe|erreur|inscription|créer|nom)\b/i;
const expectNoFrench = (el: HTMLElement) => expect(el.textContent ?? '').not.toMatch(FRENCH);

const tree = (ui: React.ReactElement, locale: Locale) => (
  <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>{ui}</NextIntlClientProvider>
);

async function renderPage(ui: React.ReactElement, locale: Locale = 'fr') {
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(tree(ui, locale)); });
  return view;
}
const renderRegister = (locale: Locale = 'fr') => renderPage(<RegisterPage />, locale);

/** Remplit l'étape 1 avec des valeurs valides (libellés lus dans les messages de la langue). */
function fillStep1(locale: Locale, extra: { occupation?: string; org?: string } = {}) {
  const m = M(locale).register;
  fireEvent.change(screen.getByLabelText(m.lastName), { target: { value: 'Dupont' } });
  fireEvent.change(screen.getByLabelText(m.firstName), { target: { value: 'Awa' } });
  fireEvent.change(screen.getByLabelText(M(locale).auth.email), { target: { value: 'awa@example.com' } });
  if (extra.occupation) fireEvent.change(screen.getByLabelText(new RegExp(`^${m.occupation}`)), { target: { value: extra.occupation } });
  if (extra.org) fireEvent.change(screen.getByLabelText(new RegExp(`^${m.organization}`)), { target: { value: extra.org } });
}
const clickContinue = (locale: Locale) =>
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${M(locale).register.continue}`) }));

const passwordField = (locale: Locale) => screen.getByLabelText(M(locale).auth.password) as HTMLInputElement;
const confirmField = (locale: Locale) => screen.getByLabelText(M(locale).register.confirmPassword) as HTMLInputElement;
const fillStep2 = (locale: Locale, password: string, confirmation = password) => {
  fireEvent.change(passwordField(locale), { target: { value: password } });
  fireEvent.change(confirmField(locale), { target: { value: confirmation } });
};
const clickCreate = (locale: Locale) =>
  fireEvent.click(screen.getByRole('button', { name: M(locale).register.createAccount }));

/** Va jusqu'à l'étape 2 avec des données valides. */
async function goToStep2(locale: Locale, extra: { occupation?: string; org?: string } = {}) {
  fillStep1(locale, extra);
  await act(async () => { clickContinue(locale); });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params.current = new URLSearchParams();
  mocks.register.mockResolvedValue({});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// ─── Textes dans chaque langue ───────────────────────────────────────────────────────────────

describe('RegisterPage : textes', () => {
  it.each(LOCALES)("étape 1 entièrement dans la langue demandée (%s)", async (locale) => {
    const m = M(locale);
    const { container } = await renderRegister(locale);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`${m.register.welcomeTo}XCCM2`);
    expect(screen.getAllByRole('heading', { level: 2, name: m.register.title }).length).toBeGreaterThan(0);
    expect(screen.getByText(m.register.stepProgress.replace('{step}', '1').replace('{total}', '2'))).toBeInTheDocument();
    expect(screen.getByText(m.register.step1Title)).toBeInTheDocument();
    expect(screen.getByText(m.register.step2Desc)).toBeInTheDocument();
    expect(screen.getByText(m.register.photoOptional)).toBeInTheDocument();
    expect(screen.getByText(m.register.orSignUpWith)).toBeInTheDocument();
    expect(screen.getByText(m.register.haveAccount, { exact: false })).toBeInTheDocument();

    // Champs : libellé relié au champ + texte d'exemple traduit
    expect(screen.getByLabelText(m.register.lastName)).toHaveAttribute('placeholder', m.register.lastNamePlaceholder);
    expect(screen.getByLabelText(m.register.firstName)).toHaveAttribute('placeholder', m.register.firstNamePlaceholder);
    expect(screen.getByLabelText(m.auth.email)).toHaveAttribute('placeholder', m.register.emailPlaceholder);
    expect(screen.getByLabelText(new RegExp(`^${m.register.occupation}`))).toHaveAttribute('placeholder', m.register.occupationPlaceholder);
    expect(screen.getByLabelText(new RegExp(`^${m.register.organization}`))).toHaveAttribute('placeholder', m.register.organizationPlaceholder);

    expect(screen.getByRole('button', { name: new RegExp(`^${m.register.continue}`) })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: m.auth.login })).toHaveAttribute('href', '/login');
    if (locale === 'en') expectNoFrench(container);
  });

  it.each(LOCALES)("étape 2 entièrement dans la langue demandée (%s)", async (locale) => {
    const m = M(locale);
    const { container } = await renderRegister(locale);
    await goToStep2(locale);

    expect(screen.getByText(m.register.stepProgress.replace('{step}', '2').replace('{total}', '2'))).toBeInTheDocument();
    expect(passwordField(locale)).toHaveAttribute('placeholder', m.register.passwordPlaceholder.replace('{min}', '8'));
    expect(confirmField(locale)).toHaveAttribute('placeholder', m.register.confirmPasswordPlaceholder);
    expect(screen.getByText(m.register.requirementsTitle)).toBeInTheDocument();
    expect(screen.getByText(m.register.reqLength.replace('{min}', '8'))).toBeInTheDocument();
    expect(screen.getByText(m.register.reqUpper)).toBeInTheDocument();
    expect(screen.getByText(m.register.reqLower)).toBeInTheDocument();
    expect(screen.getByText(m.register.reqDigit)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.register.createAccount })).toBeInTheDocument();
    // « Retour » : bouton de l'étape 2 + les deux boutons de retour à l'accueil (desktop et mobile)
    expect(screen.getAllByRole('button', { name: m.common.back })).toHaveLength(3);
    if (locale === 'en') expectNoFrench(container);
  });
});

// ─── Validation (mêmes règles qu'avant, messages traduits) ───────────────────────────────────

describe('RegisterPage : validation', () => {
  it.each(LOCALES)("étape 1 : champs obligatoires, messages liés aux champs (%s)", async (locale) => {
    const m = M(locale);
    await renderRegister(locale);
    await act(async () => { clickContinue(locale); });

    const alerts = screen.getAllByRole('alert').map((a) => a.textContent);
    expect(alerts).toEqual([m.register.lastNameRequired, m.register.firstNameRequired, m.auth.emailRequired]);

    const lastName = screen.getByLabelText(m.register.lastName);
    expect(lastName).toHaveAttribute('aria-invalid', 'true');
    expect(lastName).toHaveAttribute('aria-describedby', 'lastname-error');
    expect(document.getElementById('lastname-error')).toHaveTextContent(m.register.lastNameRequired);
    // On reste à l'étape 1
    expect(screen.queryByLabelText(m.register.confirmPassword)).not.toBeInTheDocument();
  });

  it.each(LOCALES)("étape 1 : e-mail invalide (%s)", async (locale) => {
    await renderRegister(locale);
    fillStep1(locale);
    fireEvent.change(screen.getByLabelText(M(locale).auth.email), { target: { value: 'pas-un-email' } });
    await act(async () => { clickContinue(locale); });
    expect(screen.getByRole('alert')).toHaveTextContent(M(locale).auth.emailInvalid);
  });

  it.each(LOCALES)("corriger un champ efface son erreur (%s)", async (locale) => {
    await renderRegister(locale);
    await act(async () => { clickContinue(locale); });
    expect(screen.getAllByRole('alert')).toHaveLength(3);
    fireEvent.change(screen.getByLabelText(M(locale).register.lastName), { target: { value: 'Dupont' } });
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });

  it.each(LOCALES)("étape 2 : règles du mot de passe inchangées (%s)", async (locale) => {
    const m = M(locale);
    await renderRegister(locale);
    await goToStep2(locale);

    // vide
    await act(async () => { clickCreate(locale); });
    expect(document.getElementById('reg-password-error')).toHaveTextContent(m.auth.passwordRequired);

    // trop court (le paramètre {min} est bien remplacé par 8)
    fillStep2(locale, 'Ab1');
    await act(async () => { clickCreate(locale); });
    expect(document.getElementById('reg-password-error')).toHaveTextContent(m.register.passwordTooShort.replace('{min}', '8'));

    // 8 caractères mais sans majuscule
    fillStep2(locale, 'abcdefg1');
    await act(async () => { clickCreate(locale); });
    expect(document.getElementById('reg-password-error')).toHaveTextContent(m.register.passwordComplexity);

    // sans minuscule, sans chiffre
    fillStep2(locale, 'ABCDEFG1');
    await act(async () => { clickCreate(locale); });
    expect(document.getElementById('reg-password-error')).toHaveTextContent(m.register.passwordComplexity);
    fillStep2(locale, 'Abcdefgh');
    await act(async () => { clickCreate(locale); });
    expect(document.getElementById('reg-password-error')).toHaveTextContent(m.register.passwordComplexity);

    // confirmation différente
    fillStep2(locale, 'Abcdefg1', 'Abcdefg2');
    await act(async () => { clickCreate(locale); });
    expect(document.getElementById('confirm-password-error')).toHaveTextContent(m.register.passwordMismatch);
    expect(confirmField(locale)).toHaveAttribute('aria-describedby', 'confirm-password-error');

    expect(mocks.register).not.toHaveBeenCalled();
  });

  it("les messages d'erreur déjà affichés suivent un changement de langue", async () => {
    const view = await renderRegister('fr');
    await act(async () => { clickContinue('fr'); });
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toContain(fr.register.lastNameRequired);

    // Même page, même état, nouvelle langue : les erreurs sont retraduites sans revalider.
    await act(async () => { view.rerender(tree(<RegisterPage />, 'en')); });
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([
      en.register.lastNameRequired,
      en.register.firstNameRequired,
      en.auth.emailRequired,
    ]);
  });
});

// ─── Envoi du formulaire ─────────────────────────────────────────────────────────────────────

describe('RegisterPage : envoi', () => {
  it.each(LOCALES)("succès : mêmes données envoyées, toast traduit, redirection (%s)", async (locale) => {
    await renderRegister(locale);
    await goToStep2(locale, { occupation: 'Enseignante', org: 'Université de Douala' });
    fillStep2(locale, 'Abcdefg1');
    await act(async () => { clickCreate(locale); });

    expect(mocks.register).toHaveBeenCalledTimes(1);
    expect(mocks.register).toHaveBeenCalledWith({
      lastname: 'Dupont',
      firstname: 'Awa',
      email: 'awa@example.com',
      occupation: 'Enseignante',
      org: 'Université de Douala',
      password: 'Abcdefg1',
      password_confirmation: 'Abcdefg1',
      profile_picture: undefined,
    });
    expect(mocks.toast.success).toHaveBeenCalledWith(M(locale).register.registerSuccess);
    expect(mocks.router.push).toHaveBeenCalledWith('/edit-home');
  });

  it("champs facultatifs vides : envoyés comme « undefined », comme avant", async () => {
    await renderRegister('fr');
    await goToStep2('fr');
    fillStep2('fr', 'Abcdefg1');
    await act(async () => { clickCreate('fr'); });
    const payload = mocks.register.mock.calls[0][0];
    expect(payload.occupation).toBeUndefined();
    expect(payload.org).toBeUndefined();
  });

  it.each(LOCALES)("échec avec un message de l'API : il est affiché tel quel (%s)", async (locale) => {
    mocks.register.mockRejectedValue(new Error('Message du serveur'));
    await renderRegister(locale);
    await goToStep2(locale);
    fillStep2(locale, 'Abcdefg1');
    await act(async () => { clickCreate(locale); });
    expect(mocks.toast.error).toHaveBeenCalledWith('Message du serveur');
    expect(mocks.router.push).not.toHaveBeenCalled();
    // le bouton redevient utilisable
    expect(screen.getByRole('button', { name: M(locale).register.createAccount })).toBeEnabled();
  });

  it.each(LOCALES)("échec sans message : texte par défaut traduit (%s)", async (locale) => {
    mocks.register.mockRejectedValue(new Error(''));
    await renderRegister(locale);
    await goToStep2(locale);
    fillStep2(locale, 'Abcdefg1');
    await act(async () => { clickCreate(locale); });
    expect(mocks.toast.error).toHaveBeenCalledWith(M(locale).register.registerFailed);
  });

  it("une erreur qui parle de l'e-mail ramène à l'étape 1 (comportement conservé)", async () => {
    mocks.register.mockRejectedValue(new Error("Cet email est déjà utilisé"));
    await renderRegister('fr');
    await goToStep2('fr');
    fillStep2('fr', 'Abcdefg1');
    await act(async () => { clickCreate('fr'); });
    expect(screen.getByLabelText(fr.register.lastName)).toBeInTheDocument();
  });

  it("pendant l'envoi : bouton occupé et texte « Création… »", async () => {
    let finish!: () => void;
    mocks.register.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    await renderRegister('fr');
    await goToStep2('fr');
    fillStep2('fr', 'Abcdefg1');
    await act(async () => { clickCreate('fr'); });
    const busy = screen.getByRole('button', { name: fr.register.creating });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
    await act(async () => { finish(); });
  });
});

// ─── Erreurs renvoyées dans l'adresse (?error=…) ─────────────────────────────────────────────

describe('RegisterPage : paramètre ?error=', () => {
  const cases: Array<[string, (m: any) => string]> = [
    ['google', (m) => m.register.oauthFailed.replace('{provider}', 'Google')],
    ['microsoft', (m) => m.register.oauthFailed.replace('{provider}', 'Microsoft')],
    ['OAuthCallback', (m) => m.register.oauthFailed.replace('{provider}', 'SSO')],
    ['SessionMissing', (m) => m.register.oauthSessionMissing],
    ['BridgeError', (m) => m.register.bridgeError],
    ['autre-chose', (m) => m.register.genericError],
  ];

  it.each(LOCALES.flatMap((locale) => cases.map(([code, text]) => [locale, code, text] as const)))(
    '(%s) ?error=%s',
    async (locale, code, text) => {
      mocks.params.current = new URLSearchParams({ error: code });
      await renderRegister(locale);
      expect(mocks.toast.error).toHaveBeenCalledTimes(1);
      expect(mocks.toast.error).toHaveBeenCalledWith(text(M(locale)));
    },
  );

  it('sans paramètre : aucun toast', async () => {
    await renderRegister('fr');
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });
});

// ─── Photo de profil ─────────────────────────────────────────────────────────────────────────

describe('RegisterPage : photo de profil', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:photo') }));
  });

  it.each(LOCALES)("le champ fichier est accessible au clavier et nommé (%s)", async (locale) => {
    await renderRegister(locale);
    const input = screen.getByLabelText(M(locale).register.photoChoose);
    expect(input).toHaveAttribute('type', 'file');
    // « hidden » (display:none) l'aurait exclu du parcours au clavier
    expect(input).not.toHaveClass('hidden');
    expect(input).toHaveClass('sr-only');
  });

  it.each(LOCALES)("image de plus de 5 Mo refusée avec un message traduit (%s)", async (locale) => {
    await renderRegister(locale);
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grosse.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(M(locale).register.photoChoose), { target: { files: [big] } });
    expect(mocks.toast.error).toHaveBeenCalledWith(M(locale).register.photoTooLarge.replace('{max}', '5'));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it.each(LOCALES)("image valide : aperçu avec texte alternatif traduit, envoyée à l'API (%s)", async (locale) => {
    await renderRegister(locale);
    const photo = new File(['x'], 'moi.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(M(locale).register.photoChoose), { target: { files: [photo] } });
    expect(screen.getByRole('img', { name: M(locale).register.photoPreviewAlt })).toHaveAttribute('src', 'blob:photo');

    await goToStep2(locale);
    fillStep2(locale, 'Abcdefg1');
    await act(async () => { clickCreate(locale); });
    expect(mocks.register.mock.calls[0][0].profile_picture).toBe(photo);
  });
});

// ─── Accessibilité ───────────────────────────────────────────────────────────────────────────

describe('RegisterPage : accessibilité', () => {
  it.each(LOCALES)("barre de progression annoncée aux lecteurs d'écran (%s)", async (locale) => {
    const m = M(locale);
    await renderRegister(locale);
    const bar = screen.getByRole('progressbar', { name: m.register.progressLabel });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '2');
    expect(bar).toHaveAttribute('aria-valuetext', m.register.stepProgress.replace('{step}', '1').replace('{total}', '2'));
    await goToStep2(locale);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
  });

  it.each(LOCALES)("champs : saisie automatique et obligation déclarées (%s)", async (locale) => {
    const m = M(locale);
    await renderRegister(locale);
    expect(screen.getByLabelText(m.register.lastName)).toHaveAttribute('autocomplete', 'family-name');
    expect(screen.getByLabelText(m.register.firstName)).toHaveAttribute('autocomplete', 'given-name');
    expect(screen.getByLabelText(m.auth.email)).toHaveAttribute('autocomplete', 'email');
    for (const label of [m.register.lastName, m.register.firstName, m.auth.email]) {
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-required', 'true');
    }
    await goToStep2(locale);
    expect(passwordField(locale)).toHaveAttribute('autocomplete', 'new-password');
    expect(confirmField(locale)).toHaveAttribute('autocomplete', 'new-password');
  });

  it.each(LOCALES)("boutons œil : nom accessible qui suit l'état, sans aria-pressed (%s)", async (locale) => {
    const m = M(locale).register;
    await renderRegister(locale);
    await goToStep2(locale);

    const show = screen.getByRole('button', { name: m.showPassword });
    expect(show).not.toHaveAttribute('aria-pressed');
    fireEvent.click(show);
    expect(screen.getByRole('button', { name: m.hidePassword })).toBeInTheDocument();
    expect(passwordField(locale)).toHaveAttribute('type', 'text');
    expect(confirmField(locale)).toHaveAttribute('type', 'password'); // l'autre champ n'est pas touché

    fireEvent.click(screen.getByRole('button', { name: m.showConfirmation }));
    expect(screen.getByRole('button', { name: m.hideConfirmation })).toBeInTheDocument();
    expect(confirmField(locale)).toHaveAttribute('type', 'text');
  });

  it.each(LOCALES)("conditions du mot de passe : l'état est aussi dit en texte, pas seulement en couleur (%s)", async (locale) => {
    const m = M(locale).register;
    await renderRegister(locale);
    await goToStep2(locale);
    const hint = document.getElementById('password-hint') as HTMLElement;

    expect(within(hint).getAllByText(`(${m.requirementPending})`)).toHaveLength(4);
    expect(within(hint).queryByText(`(${m.requirementMet})`)).not.toBeInTheDocument();

    fireEvent.change(passwordField(locale), { target: { value: 'Abcdefg1' } });
    expect(within(hint).getAllByText(`(${m.requirementMet})`)).toHaveLength(4);

    fireEvent.change(passwordField(locale), { target: { value: 'abc' } });
    // minuscule seulement : 1 condition remplie sur 4
    expect(within(hint).getAllByText(`(${m.requirementMet})`)).toHaveLength(1);
    expect(within(hint).getAllByText(`(${m.requirementPending})`)).toHaveLength(3);
  });

  it.each(LOCALES)("boutons Google / Microsoft : nom accessible même quand le texte est masqué (%s)", async (locale) => {
    const m = M(locale).register;
    await renderRegister(locale);
    expect(screen.getByRole('button', { name: m.signUpWith.replace('{provider}', 'Google') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.signUpWith.replace('{provider}', 'Microsoft') })).toBeInTheDocument();
  });

  it("l'image de fond est décorative (texte alternatif vide)", async () => {
    const { container } = await renderRegister('fr');
    const bg = container.querySelector('img[src="/login-background.jpg"]');
    expect(bg).toHaveAttribute('alt', '');
  });
});

// ─── Inscription via Google / Microsoft ──────────────────────────────────────────────────────

describe('RegisterPage : inscription SSO', () => {
  const stubLocation = () => {
    const location = { href: '' };
    vi.stubGlobal('location', location);
    return location;
  };

  it.each(LOCALES)("Google : redirige vers l'API et indique « Redirection… » (%s)", async (locale) => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test');
    const location = stubLocation();
    const m = M(locale).register;
    await renderRegister(locale);

    fireEvent.click(screen.getByRole('button', { name: m.signUpWith.replace('{provider}', 'Google') }));

    const callback = encodeURIComponent('http://api.test/api/auth/bridge?mode=register&provider=google');
    expect(location.href).toBe(`http://api.test/api/auth/signin/google?callbackUrl=${callback}`);
    // Les deux boutons passent en « Redirection… » / sont désactivés pendant le transfert
    const busy = screen.getByRole('button', { name: m.redirecting });
    expect(busy).toBeDisabled();
    expect(screen.getByRole('button', { name: m.signUpWith.replace('{provider}', 'Microsoft') })).toBeDisabled();
  });

  it("Microsoft : redirige vers azure-ad avec mode=register", async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test');
    const location = stubLocation();
    await renderRegister('fr');
    fireEvent.click(screen.getByRole('button', { name: fr.register.signUpWith.replace('{provider}', 'Microsoft') }));
    const callback = encodeURIComponent('http://api.test/api/auth/bridge?mode=register&provider=microsoft');
    expect(location.href).toBe(`http://api.test/api/auth/signin/azure-ad?callbackUrl=${callback}`);
  });
});

// ─── Liens légaux (inscription + connexion) ──────────────────────────────────────────────────

describe('Liens légaux', () => {
  it.each(LOCALES)("inscription : vrais liens, nouvel onglet, texte traduit, sur desktop et mobile (%s)", async (locale) => {
    const m = M(locale);
    await renderRegister(locale);
    const privacy = screen.getAllByRole('link', { name: new RegExp(`^${m.auth.privacyPolicy}`) });
    const terms = screen.getAllByRole('link', { name: new RegExp(`^${m.auth.termsOfUse}`) });
    // une fois dans le panneau de gauche (desktop), une fois sous le formulaire (mobile)
    expect(privacy).toHaveLength(2);
    expect(terms).toHaveLength(2);
    for (const link of privacy) {
      expect(link).toHaveAttribute('href', '/confidentialite');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link).toHaveTextContent(m.common.opensInNewTab);
    }
    for (const link of terms) expect(link).toHaveAttribute('href', '/conditions');
    expect(screen.getAllByText(m.register.legalIntro, { exact: false })).toHaveLength(2);
  });

  it.each(LOCALES)("connexion : les liens ne pointent plus vers « # » (%s)", async (locale) => {
    const m = M(locale);
    await renderPage(<LoginPage />, locale);
    const privacy = screen.getAllByRole('link', { name: new RegExp(`^${m.auth.privacyPolicy}`) });
    const terms = screen.getAllByRole('link', { name: new RegExp(`^${m.auth.termsOfUse}`) });
    expect(privacy.length).toBeGreaterThan(0);
    for (const link of privacy) {
      expect(link).toHaveAttribute('href', '/confidentialite');
      expect(link).toHaveAttribute('target', '_blank');
    }
    for (const link of terms) {
      expect(link).toHaveAttribute('href', '/conditions');
      expect(link).toHaveAttribute('target', '_blank');
    }
  });
});
