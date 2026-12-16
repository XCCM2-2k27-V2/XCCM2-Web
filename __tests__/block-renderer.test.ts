import { describe, it, expect, vi } from 'vitest';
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

describe('renderBlockContent — attributs data-* écrits par l\'auteur', () => {
    const PAYLOAD = '<img src=x onerror="alert(document.cookie)">';
    const attr = (v: string) => v.replace(/"/g, '&quot;');
    /** Images réellement créées dans le rendu (le texte « <img » d'une valeur d'attribut est inoffensif). */
    const images = (html: string) => new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img').length;
    const visibleText = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent || '';

    it("analyse le contenu dans un document inerte, pas dans la page", () => {
        const spy = vi.spyOn(document, 'createElement');
        renderBlockContent(`<p>${PAYLOAD}</p><div data-type="discovery-hint" data-title="t">x</div>`);
        // Aucun élément créé dans le document de la page : une image piégée ne s'y charge donc jamais.
        expect(spy).not.toHaveBeenCalled();
        spy.mockRestore();
    });

    it("échappe le titre d'un indice de découverte", () => {
        const html = renderBlockContent(`<div data-type="discovery-hint" data-title="${attr(PAYLOAD)}">x</div>`);
        expect(images(html)).toBe(0);
        expect(visibleText(html)).toContain(PAYLOAD);
    });

    it('échappe la question et les options d\'un quiz', () => {
        const options = attr(JSON.stringify([PAYLOAD, 'B']));
        const html = renderBlockContent(
            `<div data-type="quiz-block" data-question="${attr(PAYLOAD)}" data-options="${options}" data-correct-index="1"></div>`
        );
        expect(images(html)).toBe(0);
        expect(visibleText(html).split(PAYLOAD).length - 1).toBe(2);
    });

    it('ignore des options qui ne sont pas une liste', () => {
        expect(() => renderBlockContent('<div data-type="quiz-block" data-options="{&quot;a&quot;:1}"></div>')).not.toThrow();
    });

    it('échappe le code, le langage et la sortie d\'un bloc de code', () => {
        const html = renderBlockContent(
            `<div data-type="code-runner-block" data-code="${attr(PAYLOAD)}" data-language="${attr(PAYLOAD)}" data-output="${attr(PAYLOAD)}"></div>`
        );
        expect(images(html)).toBe(0);
        expect(visibleText(html)).toContain(PAYLOAD);
        expect(visibleText(html)).toContain(PAYLOAD.toUpperCase());
    });
});
