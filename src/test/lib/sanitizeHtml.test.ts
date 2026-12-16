import { describe, it, expect } from "vitest";
import { sanitizeHtml, escapeHtml, escapeRegExp, isAllowedFrameSrc } from "@/lib/sanitizeHtml";
import { EMBED_FRAME_ORIGINS } from "@/components/Editor/Blocks/embedProviders";

describe("sanitizeHtml", () => {
    it("retire les scripts et les attributs d'événement", () => {
        const out = sanitizeHtml('<p>Bonjour</p><script>alert(1)</script><img src="x" onerror="alert(2)">');
        expect(out).toContain("<p>Bonjour</p>");
        expect(out).not.toMatch(/script/i);
        expect(out).not.toMatch(/onerror/i);
        expect(out).toContain('<img src="x">');
    });

    it("neutralise les liens javascript:", () => {
        const out = sanitizeHtml('<a href="javascript:alert(1)">clic</a>');
        expect(out).not.toMatch(/javascript:/i);
        expect(out).toContain("clic");
    });

    it("retire iframes, formulaires et balises style", () => {
        const out = sanitizeHtml('<iframe src="https://evil.example"></iframe><form action="/x"><input name="p"></form><style>body{display:none}</style><p>ok</p>');
        expect(out).toBe("<p>ok</p>");
    });

    it("garde la mise en forme de l'éditeur (titres, listes, tableaux, classes, data-*)", () => {
        const html = '<h2 class="titre">T</h2><ul><li><strong>a</strong></li></ul>'
            + '<table><tbody><tr><td style="text-align: center;">1</td></tr></tbody></table>'
            + '<div data-type="note-block" data-variant="definition">Déf.</div>';
        expect(sanitizeHtml(html)).toBe(html);
    });

    it("protège les liens qui ouvrent un nouvel onglet", () => {
        const out = sanitizeHtml('<a href="https://exemple.org" target="_blank">lien</a>');
        expect(out).toContain('target="_blank"');
        expect(out).toContain('rel="noopener noreferrer"');
    });

    it("renvoie une chaîne vide pour une valeur absente ou qui n'est pas du texte", () => {
        expect(sanitizeHtml(undefined)).toBe("");
        expect(sanitizeHtml(null)).toBe("");
        expect(sanitizeHtml({ html: "<p>x</p>" })).toBe("");
    });
});

describe("escapeHtml et escapeRegExp", () => {
    it("échappe les caractères HTML", () => {
        expect(escapeHtml(`<img src=x onerror="a('b')">&`)).toBe("&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
    });

    it("rend un motif de recherche littéral", () => {
        const re = new RegExp(escapeRegExp("a+b (c)"), "g");
        expect("x a+b (c) y".replace(re, "#")).toBe("x # y");
    });
});

describe("sanitizeHtml et les mentions de notions", () => {
    it("garde les attributs posés sur un lien de mention", () => {
        const html =
            '<a data-type="notion-mention" data-reference-id="n42" href="#n42" class="mention" ' +
            'aria-disabled="true" title="Aller à « Algèbre »">Algèbre</a>';
        const out = sanitizeHtml(html);
        for (const attr of ['data-type="notion-mention"', 'data-reference-id="n42"', 'href="#n42"', 'class="mention"', 'aria-disabled="true"', 'title="Aller à « Algèbre »"']) {
            expect(out).toContain(attr);
        }
    });

    it("retire quand même un script glissé dans une mention", () => {
        const out = sanitizeHtml('<a data-type="notion-mention" href="#n1" onclick="alert(1)">x<script>alert(2)</script></a>');
        expect(out).not.toMatch(/onclick|<script/i);
        expect(out).toContain('href="#n1"');
    });
});

describe("sanitizeHtml et les iframes des blocs « contenu externe »", () => {
    const iframe = (src: string, extra = "") => `<iframe src="${src}" title="Vidéo"${extra}></iframe>`;

    it("garde chaque origine de EMBED_FRAME_ORIGINS", () => {
        for (const origin of EMBED_FRAME_ORIGINS) {
            const out = sanitizeHtml(iframe(`${origin}/embed/abc`));
            expect(out, origin).toContain(`<iframe src="${origin}/embed/abc"`);
        }
    });

    it("garde un bloc vidéo tel que l'éditeur l'enregistre", () => {
        const html =
            '<figure data-type="embed-block" data-provider="youtube" data-url="https://youtu.be/dQw4w9WgXcQ" ' +
            'data-embed-url="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" data-aspect-ratio="16 / 9" class="embed-block">' +
            '<div class="embed-frame" style="aspect-ratio: 16 / 9;">' +
            '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Vidéo YouTube" loading="lazy" ' +
            'allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen="true" ' +
            'referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups">' +
            '</iframe></div><figcaption>Légende</figcaption></figure>';
        const doc = new DOMParser().parseFromString(sanitizeHtml(html), "text/html");
        const frame = doc.querySelector("figure.embed-block iframe");
        expect(frame?.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
        expect(frame?.getAttribute("allow")).toContain("autoplay");
        expect(frame?.hasAttribute("allowfullscreen")).toBe(true);
        expect(doc.querySelector("figure")?.getAttribute("data-provider")).toBe("youtube");
        expect(doc.querySelector("figcaption")?.textContent).toBe("Légende");
    });

    it("retire une iframe d'une origine non autorisée, sans toucher au reste", () => {
        const out = sanitizeHtml(`<p>avant</p>${iframe("https://exemple.com/page")}<p>après</p>`);
        expect(out).not.toContain("<iframe");
        expect(out).toContain("<p>avant</p>");
        expect(out).toContain("<p>après</p>");
    });

    it("retire une adresse qui imite une origine autorisée", () => {
        for (const src of [
            "https://www.youtube.com.exemple.com/embed/abc",
            "https://www.youtube.com@exemple.com/embed/abc",
            "http://www.youtube.com/embed/abc",
            "javascript:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "//www.youtube.com/embed/abc",
        ]) {
            expect(sanitizeHtml(iframe(src)), src).not.toContain("<iframe");
        }
        expect(sanitizeHtml('<iframe title="sans src"></iframe>')).not.toContain("<iframe");
    });

    it("impose le bac à sable et retire srcdoc et les événements", () => {
        const out = sanitizeHtml(
            iframe("https://player.vimeo.com/video/123456", ' sandbox="allow-top-navigation allow-scripts" srcdoc="<script>alert(1)</script>" onload="alert(2)"'),
        );
        const frame = new DOMParser().parseFromString(out, "text/html").querySelector("iframe");
        expect(frame?.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-presentation allow-popups");
        expect(frame?.hasAttribute("srcdoc")).toBe(false);
        expect(frame?.hasAttribute("onload")).toBe(false);
    });

    it("isAllowedFrameSrc compare l'origine exacte", () => {
        expect(isAllowedFrameSrc("https://docs.google.com/presentation/d/x/embed")).toBe(true);
        expect(isAllowedFrameSrc("https://docs.google.com.exemple.com/")).toBe(false);
        expect(isAllowedFrameSrc("pas une url")).toBe(false);
        expect(isAllowedFrameSrc(null)).toBe(false);
    });
});
