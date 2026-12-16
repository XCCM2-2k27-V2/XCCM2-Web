/**
 * Assainissement du HTML affiché avec dangerouslySetInnerHTML.
 *
 * Tout HTML qui ne vient pas du code lui-même (contenu écrit par un autre
 * utilisateur, publié sur le marketplace, renvoyé par l'IA, historique d'une
 * notion) doit passer par sanitizeHtml avant d'être injecté dans la page.
 * Sans cela, un contenu contenant par exemple `<img src=x onerror=...>` exécute
 * du code dans le navigateur de chaque lecteur (faille XSS stockée).
 *
 * Ce qui est retiré : balises <script>, <object>, <embed>, <form>, attributs
 * d'événement (onclick, onerror…), liens javascript: et data: hors images, et
 * toute <iframe> dont l'adresse n'est pas chez un fournisseur autorisé.
 * Ce qui est gardé : la mise en forme produite par l'éditeur (titres, listes,
 * tableaux, images, liens, classes, styles en ligne, attributs data-*), et les
 * iframes des blocs « contenu externe » (YouTube, Vimeo, Dailymotion, Loom,
 * Google Slides : liste EMBED_FRAME_ORIGINS du bloc EmbedBlock).
 */
import DOMPurify from "dompurify";
import { EMBED_FRAME_ORIGINS } from "@/components/Editor/Blocks/embedProviders";

/** Bac à sable imposé à chaque iframe gardée, quel que soit celui du contenu (même valeur que EmbedBlock). */
const IFRAME_SANDBOX = "allow-scripts allow-same-origin allow-presentation allow-popups";

/**
 * Vrai si `src` est une adresse https dont l'origine est exactement l'une des
 * origines autorisées. On compare l'origine et non le début de la chaîne :
 * « https://www.youtube.com.exemple.com/… » commence comme YouTube mais n'en est pas.
 */
export function isAllowedFrameSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && EMBED_FRAME_ORIGINS.includes(url.origin);
  } catch {
    return false;
  }
}

let hooksInstalled = false;

/** Les liens qui ouvrent un nouvel onglet ne doivent pas donner accès à la page d'origine. */
function installHooks() {
  if (hooksInstalled) return;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.getAttribute("target") === "_blank") {
      node.setAttribute("rel", "noopener noreferrer");
    }
    if (node.tagName === "IFRAME") {
      if (!isAllowedFrameSrc(node.getAttribute("src"))) {
        node.parentNode?.removeChild(node);
        return;
      }
      node.setAttribute("sandbox", IFRAME_SANDBOX);
      node.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    }
  });
  hooksInstalled = true;
}

const CONFIG = {
  USE_PROFILES: { html: true, svg: true, mathMl: true },
  ADD_TAGS: ["iframe"],
  ADD_ATTR: ["target", "allow", "allowfullscreen", "referrerpolicy", "sandbox", "loading", "frameborder"],
  FORBID_ATTR: ["srcdoc"],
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
