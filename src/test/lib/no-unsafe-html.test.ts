import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Garde contre la faille XSS stockée : tout HTML injecté avec
 * dangerouslySetInnerHTML doit passer par sanitizeHtml() ou escapeHtml()
 * (lib/sanitizeHtml.ts).
 *
 * Si ce test échoue après une fusion, envelopper l'expression signalée :
 *     dangerouslySetInnerHTML={{ __html: sanitizeHtml(contenu) }}
 * ou, si le HTML est produit par une bibliothèque de confiance, l'ajouter à
 * ALLOWED avec la raison.
 */

const ROOT = path.resolve(__dirname, "../../..");
const SCANNED_DIRS = ["app", "components"];

/** Exceptions justifiées : fichier relatif → expressions admises. */
const ALLOWED: Record<string, { exprs: string[]; reason: string }> = {
    "components/Editor/Blocks/Views/DiagramBlockView.tsx": {
        exprs: ["svg"],
        reason: "SVG produit par mermaid avec securityLevel 'strict' (mermaid l'assainit avec DOMPurify)",
    },
    "components/Editor/Blocks/Views/MathBlockView.tsx": {
        exprs: ["renderedHtml"],
        reason: "HTML produit par KaTeX (trust désactivé par défaut) ; formule échappée en cas d'erreur",
    },
    "app/book-reader/components/ReaderContent.tsx": {
        exprs: ["notionHtml"],
        reason: "calculé par sanitizeHtml(annotate(...)) dans le useMemo",
    },
    "app/classrooms/[classId]/reader/components/ClassroomReaderContent.tsx": {
        exprs: ["notionHtml"],
        reason: "calculé par sanitizeHtml(annotate(...)) dans le useMemo",
    },
    "components/Editor/Panels/ai/ChatMessageItem.tsx": {
        exprs: ["html"],
        reason: "texte de l'IA passé par escapeHtml() avant la mise en forme (renderContent)",
    },
};

const SAFE_PREFIXES = ["sanitizeHtml(", "escapeHtml("];

function listFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
            out.push(...listFiles(full));
        } else if (/\.(tsx|ts|jsx|js)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

function findUnsafe(): string[] {
    const problems: string[] = [];
    for (const dir of SCANNED_DIRS) {
        for (const file of listFiles(path.join(ROOT, dir))) {
            const rel = path.relative(ROOT, file).split(path.sep).join("/");
            const src = fs.readFileSync(file, "utf8");
            const re = /dangerouslySetInnerHTML=\{\{\s*__html:\s*([\s\S]*?)\s*\}\}/g;
            let m: RegExpExecArray | null;
            while ((m = re.exec(src))) {
                const expr = m[1].trim();
                if (SAFE_PREFIXES.some((p) => expr.startsWith(p))) continue;
                if (ALLOWED[rel]?.exprs.includes(expr)) continue;
                const line = src.slice(0, m.index).split("\n").length;
                problems.push(`${rel}:${line} → ${expr}`);
            }
        }
    }
    return problems;
}

describe("HTML injecté dans la page", () => {
    it("passe toujours par sanitizeHtml() ou escapeHtml()", () => {
        expect(findUnsafe()).toEqual([]);
    });
});
