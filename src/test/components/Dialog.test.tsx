import { describe, it, expect, vi } from 'vitest';
import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Dialog from '@/components/UI/Dialog';

/**
 * Fenêtre modale accessible (components/UI/Dialog.tsx), utilisée par le tableau de bord.
 * Avant : les fenêtres du tableau de bord étaient de simples <div> (pas de rôle « dialog »,
 * pas de fermeture par Échap, le clavier pouvait « sortir » de la fenêtre).
 */

const Basic = ({ onClose = vi.fn() }: { onClose?: () => void }) => (
  <Dialog titleId="t" onClose={onClose}>
    <h2 id="t">Titre de la fenêtre</h2>
    <button>Premier</button>
    <input aria-label="Champ" />
    <button>Dernier</button>
  </Dialog>
);

/** Page avec un bouton d'ouverture, comme le tableau de bord. */
const Opener = ({ withAutoFocus = false }: { withAutoFocus?: boolean }) => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>Ouvrir</button>
      {open && (
        <Dialog titleId="t2" onClose={() => setOpen(false)}>
          <h2 id="t2">Fenêtre</h2>
          <button>Autre</button>
          <input aria-label="Nom" autoFocus={withAutoFocus} />
        </Dialog>
      )}
    </div>
  );
};

describe('Dialog — sémantique', () => {
  it('expose role="dialog", aria-modal et un nom accessible tiré du titre', () => {
    render(<Basic />);
    const dialog = screen.getByRole('dialog', { name: 'Titre de la fenêtre' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 't');
  });

  it('applique les classes du fond et du panneau fournies par l’appelant', () => {
    render(
      <Dialog titleId="t" onClose={vi.fn()} backdropClassName="fond-test" className="panneau-test">
        <h2 id="t">T</h2>
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('panneau-test');
    expect(dialog.parentElement).toHaveClass('fond-test');
  });

  it('utilise un fond par défaut plein écran quand aucune classe n’est donnée', () => {
    render(
      <Dialog titleId="t" onClose={vi.fn()}>
        <h2 id="t">T</h2>
      </Dialog>,
    );
    expect(screen.getByRole('dialog').parentElement).toHaveClass('fixed', 'inset-0');
  });
});

describe('Dialog — clic sur le fond', () => {
  it('ne ferme pas la fenêtre par défaut', () => {
    const onClose = vi.fn();
    render(
      <Dialog titleId="t" onClose={onClose}>
        <h2 id="t">T</h2>
      </Dialog>,
    );
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('avec closeOnBackdropClick : un clic sur le fond ferme, un clic dans le panneau non', () => {
    const onClose = vi.fn();
    render(
      <Dialog titleId="t" onClose={onClose} closeOnBackdropClick>
        <h2 id="t">T</h2>
        <button>Dedans</button>
      </Dialog>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dedans' }));
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Dialog — Échap', () => {
  it('appelle onClose quand on appuie sur Échap', () => {
    const onClose = vi.fn();
    render(<Basic onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignore les autres touches', () => {
    const onClose = vi.fn();
    render(<Basic onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'a' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('appelle toujours la DERNIÈRE version de onClose (pas de fonction périmée)', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Basic onClose={first} />);
    rerender(<Basic onClose={second} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('retire son écouteur clavier quand la fenêtre se ferme', () => {
    const onClose = vi.fn();
    const { unmount } = render(<Basic onClose={onClose} />);
    unmount();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Dialog — focus', () => {
  it('place le focus sur le premier élément atteignable à l’ouverture', () => {
    render(<Basic />);
    expect(screen.getByRole('button', { name: 'Premier' })).toHaveFocus();
  });

  it('respecte autoFocus : ne déplace pas un focus déjà dans la fenêtre', () => {
    render(<Opener withAutoFocus />);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(screen.getByRole('textbox', { name: 'Nom' })).toHaveFocus();
  });

  it('Tab sur le dernier élément revient au premier', () => {
    render(<Basic />);
    const last = screen.getByRole('button', { name: 'Dernier' });
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Premier' })).toHaveFocus();
  });

  it('Maj+Tab sur le premier élément va au dernier', () => {
    render(<Basic />);
    const first = screen.getByRole('button', { name: 'Premier' });
    first.focus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'Dernier' })).toHaveFocus();
  });

  it('Tab au milieu de la fenêtre n’est pas intercepté (navigation normale)', () => {
    render(<Basic />);
    const middle = screen.getByRole('textbox', { name: 'Champ' });
    middle.focus();
    const notPrevented = fireEvent.keyDown(middle, { key: 'Tab' });
    // fireEvent renvoie false quand preventDefault a été appelé
    expect(notPrevented).toBe(true);
    expect(middle).toHaveFocus();
  });

  it('ramène dans la fenêtre un focus qui s’en est échappé', () => {
    render(
      <div>
        <button>Dehors</button>
        <Basic />
      </div>,
    );
    const outside = screen.getByRole('button', { name: 'Dehors' });
    outside.focus();
    fireEvent.keyDown(outside, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Premier' })).toHaveFocus();
  });

  it('rend le focus au bouton qui avait ouvert la fenêtre, une fois fermée', () => {
    render(<Opener />);
    const opener = screen.getByRole('button', { name: 'Ouvrir' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(opener).not.toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('rend aussi le focus quand la fenêtre contenait un champ autoFocus', () => {
    render(<Opener withAutoFocus />);
    const opener = screen.getByRole('button', { name: 'Ouvrir' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('textbox', { name: 'Nom' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(opener).toHaveFocus();
  });
});
