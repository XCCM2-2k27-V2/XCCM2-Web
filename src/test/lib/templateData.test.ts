import { describe, it, expect } from "vitest";
import { TEMPLATE_DATA, GENERIC_TEMPLATE, getTemplateStructure, type TemplateStructure } from "@/app/templates/TemplateData";

/** Squelette d'une structure : nombre d'éléments à chaque niveau, et balises HTML du contenu. */
const skeleton = (t: TemplateStructure) =>
    t.parts.map((p) => p.chapters.map((c) => c.paragraphs.map((para) =>
        (para.notions ?? []).map((n) => n.content.match(/<\/?[a-z0-9]+/gi)?.join(""))
    )));

const texts = (t: TemplateStructure): string[] =>
    t.parts.flatMap((p) => [p.title, p.intro, ...p.chapters.flatMap((c) => [c.title, ...c.paragraphs.flatMap((para) =>
        [para.name, ...(para.notions ?? []).flatMap((n) => [n.name, n.content])])])]);

describe("modèles de cours dans la langue de l'utilisateur", () => {
    it("renvoie la version française par défaut", () => {
        expect(getTemplateStructure(1, "fr")).toBe(TEMPLATE_DATA[1]);
        expect(getTemplateStructure(999, "fr")).toBe(GENERIC_TEMPLATE);
    });

    for (const id of Object.keys(TEMPLATE_DATA).map(Number)) {
        it(`modèle ${id} : la version anglaise a exactement la même structure et le même balisage`, () => {
            const en = getTemplateStructure(id, "en-US");
            expect(en).not.toBe(TEMPLATE_DATA[id]);
            expect(skeleton(en)).toEqual(skeleton(TEMPLATE_DATA[id]));
        });

        it(`modèle ${id} : aucun texte français dans la version anglaise`, () => {
            const all = texts(getTemplateStructure(id, "en")).join("\n");
            expect(all).not.toMatch(/[éèêàùçôîœ«»]/i);
            expect(all).not.toMatch(/INSÉRER|Cliquez|Vous /);
        });
    }

    it("structure vide traduite pour un modèle inconnu", () => {
        expect(getTemplateStructure(999, "en").parts[0].title).toBe("Empty Structure");
    });
});
