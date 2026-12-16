import { describe, it, expect, afterEach } from "vitest";
import { Editor, Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TextSelection } from "@tiptap/pm/state";
import { isPlainTextSelection, wordDiff } from "@/lib/editorContentUtils";

// Nœud inline qui imite une formule (atome non textuel)
const MathInline = Node.create({
    name: "mathInline",
    group: "inline",
    inline: true,
    atom: true,
    parseHTML: () => [{ tag: "span[data-math]" }],
    renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-math": "" })],
});

let editor: Editor | null = null;

function makeEditor(html: string) {
    editor = new Editor({
        extensions: [StarterKit, Image.configure({ inline: true }), MathInline],
        content: html,
    });
    return editor;
}

/** Sélectionne du caractère `from` au caractère `to` du document. */
function select(ed: Editor, from: number, to: number) {
    ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, from, to)));
    return ed.state;
}

afterEach(() => {
    editor?.destroy();
    editor = null;
});

describe("isPlainTextSelection", () => {
    it("accepte du texte simple dans un paragraphe, même en gras", () => {
        const ed = makeEditor("<p>Une <strong>pile</strong> est une structure.</p>");
        expect(isPlainTextSelection(select(ed, 1, 20))).toBe(true);
    });

    it("refuse une sélection vide", () => {
        const ed = makeEditor("<p>Texte</p>");
        expect(isPlainTextSelection(select(ed, 2, 2))).toBe(false);
    });

    it("refuse une sélection qui contient une formule", () => {
        const ed = makeEditor("<p>Soit <span data-math></span> la formule.</p>");
        expect(isPlainTextSelection(select(ed, 1, 12))).toBe(false);
    });

    it("refuse une sélection qui contient une image", () => {
        const ed = makeEditor('<p>Voir <img src="a.png"> ici.</p>');
        expect(isPlainTextSelection(select(ed, 1, 10))).toBe(false);
    });

    it("refuse une sélection sur plusieurs paragraphes", () => {
        const ed = makeEditor("<p>Premier</p><p>Second</p>");
        expect(isPlainTextSelection(select(ed, 2, 12))).toBe(false);
    });

    it("refuse un saut de ligne dans la sélection", () => {
        const ed = makeEditor("<p>Ligne 1<br>Ligne 2</p>");
        expect(isPlainTextSelection(select(ed, 1, 14))).toBe(false);
    });

    it("refuse sans état d'éditeur", () => {
        expect(isPlainTextSelection(null)).toBe(false);
    });
});

describe("wordDiff", () => {
    it("marque les mots ajoutés et retirés", () => {
        const types = wordDiff("le chat dort", "le chien dort").map((t) => `${t.type}:${t.text}`);
        expect(types).toContain("removed:chat");
        expect(types).toContain("added:chien");
        expect(types).toContain("equal:le");
    });
});
