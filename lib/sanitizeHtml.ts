/**
 * Assainissement du HTML affiché avec dangerouslySetInnerHTML.
 *
 * Tout HTML qui ne vient pas du code lui-même (contenu écrit par un autre
 * utilisateur, publié sur le marketplace, renvoyé par l'IA, historique d'une
 * notion) doit passer par sanitizeHtml avant d'être injecté dans la page.
 * Sans cela, un contenu contenant par exemple `<img src=x onerror=...>` exécute
 * du code dans le navigateur de chaque lecteur (faille XSS stockée).
 *
 * Ce qui est retiré : balises <script>, <iframe>, <object>, <embed>, <form>,
 * attributs d'événement (onclick, onerror…), liens javascript: et data: hors images.
 * Ce qui est gardé : la mise en forme produite par l'éditeur (titres, listes,
 * tableaux, images, liens, classes, styles en ligne, attributs data-*).
 */
import DOMPurify from "dompurify";

let hooksInstalled = false;

/** Les liens qui ouvrent un nouvel onglet ne doivent pas donner accès à la page d'origine. */
function installHooks() {
  if (hooksInstalled) return;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.getAttribute("target") === "_blank") {
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
  hooksInstalled = true;
}

const CONFIG = {
  USE_PROFILES: { html: true, svg: true, mathMl: true },
  ADD_ATTR: ["target"],
  FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select"],
};

/**
 * Renvoie une version sûre de `dirty`, prête pour dangerouslySetInnerHTML.
 *
 * Côté serveur (rendu SSR, pas de DOM), renvoie une chaîne vide plutôt que du
 * HTML non vérifié : le contenu s'affiche au rendu dans le navigateur.
 */
export function sanitizeHtml(dirty: unknown): string {
  if (typeof dirty !== "string" || dirty === "") return "";
  if (typeof window === "undefined" || !DOMPurify.isSupported) return "";
  installHooks();
  return DOMPurify.sanitize(dirty, CONFIG) as string;
}

/** Échappe un texte pour l'insérer tel quel dans du HTML. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Échappe un texte pour l'utiliser comme motif littéral dans une RegExp. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
