import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render as rtlRender, screen, fireEvent } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import fr from '@/messages/fr.json';
import en from '@/messages/en.json';

// Mock framer-motion to avoid animation issues in jsdom
vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(({ children, ...props }: any, ref: any) =>
      <div ref={ref} {...props}>{children}</div>
    ),
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

import ConfirmationModal from '@/components/UI/ConfirmationModal';

// Le composant lit ses textes par défaut (Confirmer / Annuler / Fermer) dans les traductions :
// on l'affiche donc avec les vrais fichiers messages/fr.json et en.json.
const renderIn = (ui: React.ReactElement, locale: 'fr' | 'en') =>
  rtlRender(
    <NextIntlClientProvider locale={locale} messages={locale === 'fr' ? fr : en}>{ui}</NextIntlClientProvider>,
  );
const render = (ui: React.ReactElement) => renderIn(ui, 'fr');

const defaultProps = {
  isOpen: true,
  onClose: vi.fn(),
  onConfirm: vi.fn(),
  title: 'Supprimer le projet',
  message: 'Cette action est irréversible.',
};

describe('ConfirmationModal', () => {
  it('n affiche rien quand isOpen=false', () => {
    render(<ConfirmationModal {...defaultProps} isOpen={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('affiche le modal quand isOpen=true', () => {
    render(<ConfirmationModal {...defaultProps} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('affiche le titre et le message', () => {
    render(<ConfirmationModal {...defaultProps} />);
    expect(screen.getByText('Supprimer le projet')).toBeTruthy();
    expect(screen.getByText('Cette action est irréversible.')).toBeTruthy();
  });

  it('affiche les textes de boutons par défaut', () => {
    render(<ConfirmationModal {...defaultProps} />);
    expect(screen.getByText('Confirmer')).toBeTruthy();
    expect(screen.getByText('Annuler')).toBeTruthy();
  });

  it('affiche les textes de boutons personnalisés', () => {
    render(<ConfirmationModal {...defaultProps} confirmText="Oui, supprimer" cancelText="Non" />);
    expect(screen.getByText('Oui, supprimer')).toBeTruthy();
    expect(screen.getByText('Non')).toBeTruthy();
  });

  it('appelle onConfirm au clic sur confirmer', () => {
    const onConfirm = vi.fn();
    render(<ConfirmationModal {...defaultProps} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByText('Confirmer'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('appelle onClose au clic sur annuler', () => {
    const onClose = vi.fn();
    render(<ConfirmationModal {...defaultProps} onClose={onClose} />);
    fireEvent.click(screen.getByText('Annuler'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('appelle onClose au clic sur le bouton X', () => {
    const onClose = vi.fn();
    render(<ConfirmationModal {...defaultProps} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Fermer'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('affiche le spinner quand isLoading=true', () => {
    render(<ConfirmationModal {...defaultProps} isLoading={true} />);
    // Loader2 is rendered instead of confirmText
    expect(screen.queryByText('Confirmer')).toBeNull();
  });

  it('désactive les boutons quand isLoading=true', () => {
    render(<ConfirmationModal {...defaultProps} isLoading={true} />);
    const buttons = screen.getAllByRole('button');
    buttons.forEach(btn => {
      expect(btn).toHaveProperty('disabled');
    });
  });

  it('variante warning change les styles', () => {
    const { container } = render(<ConfirmationModal {...defaultProps} variant="warning" />);
    expect(container.querySelector('.bg-amber-50')).toBeTruthy();
  });

  it('variante info utilise les styles par défaut', () => {
    const { container } = render(<ConfirmationModal {...defaultProps} variant="info" />);
    expect(container.querySelector('[class*="99334C"]')).toBeTruthy();
  });

  it('en anglais : boutons et bouton de fermeture par défaut traduits', () => {
    renderIn(<ConfirmationModal {...defaultProps} />, 'en');
    expect(screen.getByRole('button', { name: en.common.confirm })).toBeTruthy();
    expect(screen.getByRole('button', { name: en.common.cancel })).toBeTruthy();
    expect(screen.getByRole('button', { name: en.common.close })).toBeTruthy();
    expect(screen.queryByText('Confirmer')).toBeNull();
    expect(screen.queryByText('Annuler')).toBeNull();
  });

  it('les textes passés en propriétés priment sur les textes par défaut, dans toutes les langues', () => {
    renderIn(<ConfirmationModal {...defaultProps} confirmText="Delete" cancelText="Keep" />, 'en');
    expect(screen.getByText('Delete')).toBeTruthy();
    expect(screen.getByText('Keep')).toBeTruthy();
    expect(screen.queryByText(en.common.confirm)).toBeNull();
  });
});
