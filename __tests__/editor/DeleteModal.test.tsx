/**
 * Tests — Fenêtre de suppression : alerte sur les mentions qui seront rompues
 *
 * Lancer : npx vitest run __tests__/editor/DeleteModal.test.tsx
 */
import { describe, it, expect, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import DeleteModal from '@/app/edit/components/Modals/DeleteModal';

const baseConfig: ComponentProps<typeof DeleteModal>['config'] = { isOpen: true, isDeleting: false, type: 'notion', id: 'n2', title: 'Pile', brokenMentions: [] };

describe('DeleteModal — mentions rompues', () => {
    it('ne montre aucune alerte quand rien ne mentionne l’élément', () => {
        render(<DeleteModal config={baseConfig} onClose={vi.fn()} onConfirm={vi.fn()} />);
        expect(screen.getByText(/Êtes-vous sûr de vouloir supprimer/)).toBeInTheDocument();
        expect(screen.queryByText(/mention/i)).not.toBeInTheDocument();
    });

    it('liste les notions qui mentionnent la notion supprimée', () => {
        render(
            <DeleteModal
                config={{ ...baseConfig, brokenMentions: [
                    { type: 'notion', id: 'n1', name: 'Récursivité' },
                    { type: 'notion', id: 'n3', name: 'File' },
                ] }}
                onClose={vi.fn()} onConfirm={vi.fn()}
            />,
        );
        expect(screen.getByText('2 notions mentionnent cette notion')).toBeInTheDocument();
        expect(screen.getByRole('list')).toHaveTextContent('Récursivité');
        expect(screen.getByRole('list')).toHaveTextContent('File');
        expect(screen.getByText(/apparaîtront barrées/)).toBeInTheDocument();
        // L'alerte fait partie de la description de la fenêtre
        expect(screen.getByRole('dialog')).toHaveAccessibleDescription(/2 notions mentionnent cette notion/);
    });

    it('adapte le message au type d’élément supprimé, au singulier', () => {
        render(
            <DeleteModal
                config={{ ...baseConfig, type: 'chapter', title: 'Chapitre 1', brokenMentions: [{ type: 'notion', id: 'n4', name: 'Arbre' }] }}
                onClose={vi.fn()} onConfirm={vi.fn()}
            />,
        );
        expect(screen.getByText('1 notion mentionne une notion de ce chapitre')).toBeInTheDocument();
    });

    it('distingue les introductions des notions', () => {
        render(
            <DeleteModal
                config={{ ...baseConfig, brokenMentions: [
                    { type: 'chapter', id: 'c1', name: 'Chapitre 1' },
                    { type: 'notion', id: 'n1', name: 'Récursivité' },
                ] }}
                onClose={vi.fn()} onConfirm={vi.fn()}
            />,
        );
        expect(screen.getByText('1 notion et 1 introduction mentionnent cette notion')).toBeInTheDocument();
        expect(screen.getByRole('list')).toHaveTextContent('Introduction de « Chapitre 1 »');
    });

    it('laisse confirmer la suppression malgré l’alerte', () => {
        const onConfirm = vi.fn();
        render(
            <DeleteModal
                config={{ ...baseConfig, brokenMentions: [{ type: 'notion', id: 'n1', name: 'Récursivité' }] }}
                onClose={vi.fn()} onConfirm={onConfirm}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
        expect(onConfirm).toHaveBeenCalledOnce();
    });
});

describe('DeleteModal — annulation possible', () => {
    it.each(['notion', 'paragraph', 'chapter', 'part'])('dit comment annuler la suppression (%s), sans la dire irréversible', (type) => {
        render(<DeleteModal config={{ ...baseConfig, type }} onClose={vi.fn()} onConfirm={vi.fn()} />);
        expect(screen.getByRole('dialog')).toHaveAccessibleDescription(/annuler.*Ctrl\+Z/i);
        expect(screen.queryByText(/irréversible/i)).not.toBeInTheDocument();
    });
});
