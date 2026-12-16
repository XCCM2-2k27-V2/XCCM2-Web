import { describe, it, expect } from "vitest";
import { sanitizeHtml, escapeHtml, escapeRegExp } from "@/lib/sanitizeHtml";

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
