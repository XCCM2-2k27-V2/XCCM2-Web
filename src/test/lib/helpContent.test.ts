import { describe, it, expect } from "vitest";
import { getHelpContent, HELP_SECTION_IDS } from "@/app/help/helpContent";

/**
 * Centre d'aide : la version anglaise est une traduction complète de la version
 * française, article par article (mêmes rubriques, mêmes lignes, mêmes puces).
 */
const fr = getHelpContent("fr");
const en = getHelpContent("en");

const shape = (text = "") => text.split("\n").map((line) => {
    const t = line.trim();
    if (t === "") return "vide";
    if (t.startsWith("•")) return "puce";
    if (/^\d+\./.test(t)) return "étape";
    if (/^(Q|R|A) ?:/.test(t)) return "q/r";
    return "texte";
});

describe("contenu du centre d'aide", () => {
    it("choisit la langue d'après la locale", () => {
        expect(getHelpContent("en-GB")).toBe(en);
        expect(getHelpContent("fr")).toBe(fr);
    });

    for (const [section, ids] of Object.entries(HELP_SECTION_IDS)) {
        for (const id of ids) {
            it(`${section}/${id} existe dans les deux langues avec la même structure`, () => {
                const a = fr[section]?.[id];
                const b = en[section]?.[id];
                expect(a, `article français ${section}/${id}`).toBeDefined();
                expect(b, `article anglais ${section}/${id}`).toBeDefined();
                if (a.title !== "Moodle") expect(b.title).not.toBe(a.title); // nom propre, identique
                expect(Boolean(b.isForm)).toBe(Boolean(a.isForm));
                expect(shape(b.content)).toEqual(shape(a.content));
            });
        }
    }

    it("le texte anglais ne contient pas de français resté tel quel", () => {
        const all = Object.values(en).flatMap((s) => Object.values(s)).map((a) => `${a.title}\n${a.content ?? ""}`).join("\n");
        expect(all).not.toMatch(/[éèêàùç]|« | »/);
    });
});
