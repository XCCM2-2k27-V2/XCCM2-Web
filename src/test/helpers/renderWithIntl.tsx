import React from 'react';
import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

/**
 * Affiche un composant avec les VRAIS fichiers de traduction (messages/fr.json et en.json),
 * et non une doublure qui renvoie les clés : on vérifie ainsi le texte vu par l'utilisateur
 * dans chaque langue, y compris les paramètres ({min}, {email}…) et le texte enrichi.
 */
export const TEST_MESSAGES = { fr, en } as const;
export type TestLocale = keyof typeof TEST_MESSAGES;

export function renderWithIntl(ui: React.ReactElement, locale: TestLocale = 'fr') {
  return render(
    <NextIntlClientProvider locale={locale} messages={TEST_MESSAGES[locale]}>
      {ui}
    </NextIntlClientProvider>,
  );
}
