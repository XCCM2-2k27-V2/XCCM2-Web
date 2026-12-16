import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import React from 'react';
import { SlashMenu } from '@/components/Editor/SlashMenu';

function options() {
    return screen.getAllByRole('option');
}

describe('SlashMenu — navigation clavier', () => {
    beforeEach(() => {
        // jsdom n'implémente pas scrollIntoView.
        Element.prototype.scrollIntoView = vi.fn();
    });

    it('parcourt tous les éléments avec les flèches et garde l’actif visible', () => {
        render(
            <SlashMenu
                position={{ top: 100, left: 100 }}
                filter=""
                onClose={vi.fn()}
                onSelect={vi.fn()}
            />
        );

        const items = options();
        expect(items.length).toBeGreaterThan(10);
        expect(items[0]).toHaveAttribute('aria-selected', 'true');

        for (let i = 1; i < items.length; i += 1) {
            fireEvent.keyDown(window, { key: 'ArrowDown' });
            expect(options()[i]).toHaveAttribute('aria-selected', 'true');
        }

        // L'élément actif est ramené dans la zone visible de la liste.
        expect(Element.prototype.scrollIntoView).toHaveBeenCalled();

        // Fin et début de liste.
        fireEvent.keyDown(window, { key: 'Home' });
        expect(options()[0]).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(window, { key: 'End' });
        expect(options()[options().length - 1]).toHaveAttribute('aria-selected', 'true');
    });

    it('sélectionne l’élément actif avec Entrée et empêche l’éditeur de le traiter', () => {
        const onSelect = vi.fn();
        render(
            <SlashMenu
                position={{ top: 100, left: 100 }}
                filter=""
                onClose={vi.fn()}
                onSelect={onSelect}
            />
        );

        fireEvent.keyDown(window, { key: 'ArrowDown' });
        fireEvent.keyDown(window, { key: 'ArrowDown' });

        // Un listener au niveau cible ne doit pas recevoir l'événement : le menu
        // l'a intercepté en phase de capture.
        const targetListener = vi.fn();
        document.body.addEventListener('keydown', targetListener);

        const event = new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            cancelable: true,
        });
        window.dispatchEvent(event);

        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'ul' }));
        expect(event.defaultPrevented).toBe(true);
        expect(targetListener).not.toHaveBeenCalled();

        document.body.removeEventListener('keydown', targetListener);
    });

    it('ferme le menu avec Échap', () => {
        const onClose = vi.fn();
        render(
            <SlashMenu
                position={{ top: 100, left: 100 }}
                filter=""
                onClose={onClose}
                onSelect={vi.fn()}
            />
        );

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
