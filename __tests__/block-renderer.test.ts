import { describe, it, expect } from 'vitest';
import { renderBlockContent } from '@/utils/block-renderer';

describe('renderBlockContent — sécurisation', () => {
    it('supprime les scripts, gestionnaires et URL javascript:', () => {
        const html = renderBlockContent(
            '<p onclick="alert(1)">Texte</p><script>alert(1)</script><a href="javascript:alert(1)">Lien</a>'
        );
        expect(html).not.toContain('<script');
        expect(html).not.toContain('onclick');
        expect(html).not.toContain('javascript:');
        expect(html).toContain('Texte');
        expect(html).toContain('Lien');
    });

    it('retire une iframe dont l’hôte n’est pas autorisé', () => {
        const html = renderBlockContent(
            '<figure data-type="embed-block"><iframe src="https://evil.example.com/embed"></iframe></figure>'
        );
        expect(html).not.toContain('<iframe');
    });

    it('conserve une iframe autorisée avec sandbox et referrerpolicy', () => {
        const html = renderBlockContent(
            '<figure data-type="embed-block" data-aspect-ratio="4 / 3" data-caption="Capsule">' +
                '<iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe>' +
                '</figure>'
        );
        expect(html).toContain('<iframe');
        expect(html).toContain('sandbox=');
        expect(html).toContain('referrerpolicy="strict-origin-when-cross-origin"');
        expect(html).toContain('embed-frame');
        expect(html).toContain('aspect-ratio: 4 / 3');
        expect(html).toContain('<figcaption>Capsule</figcaption>');
    });
});

describe('renderBlockContent — médias et encadrés', () => {
    it('ajoute les contrôles aux vidéos et audio', () => {
        const html = renderBlockContent(
            '<figure data-type="media-block" data-media-type="video">' +
                '<video src="https://cdn.example.com/v.mp4"></video>' +
                '</figure>' +
                '<figure data-type="media-block" data-media-type="audio">' +
                '<audio src="https://cdn.example.com/a.mp3"></audio>' +
                '</figure>'
        );
        expect(html.match(/controls/g)?.length).toBe(2);
        expect(html).toContain('media-block');
    });

    it('applique le thème de la variante « à retenir »', () => {
        const html = renderBlockContent(
            '<div data-type="note-block" data-variant="a-retenir"><p>Essentiel</p></div>'
        );
        expect(html).toContain('rgb(124, 58, 237)');
        expect(html).toContain('À retenir');
    });

    it('ne duplique pas le titre quand l’en-tête est déjà sérialisé', () => {
        const html = renderBlockContent(
            '<div data-type="note-block" data-variant="definition">' +
                '<div class="note-header"><span class="note-icon">📘</span>' +
                '<span class="note-title">Définition</span></div>' +
                '<div class="note-content"><p>Texte</p></div>' +
                '</div>'
        );
        expect(html.match(/note-title/g)?.length).toBe(1);
        expect(html.match(/class="note-header"/g)?.length).toBe(1);
        expect(html).not.toContain('note-block-header');
    });

    it('reconnaît aussi l’ancien en-tête .note-block-header', () => {
        const html = renderBlockContent(
            '<div data-type="note-block" data-variant="exemple">' +
                '<div class="note-block-header">💡 Exemple</div>' +
                '<p>Cas concret</p>' +
                '</div>'
        );
        expect(html.match(/note-block-header/g)?.length).toBe(1);
        expect(html).not.toContain('class="note-header"');
    });
});
