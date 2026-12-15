/**
 * Nettoie un contenu HTML écrit par des collaborateurs avant de l'afficher en lecture seule
 * (anciennes versions, historique) : retire scripts, cadres, styles et gestionnaires d'événements.
 */

const FORBIDDEN_TAGS = ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'select'];
const URL_ATTRS = ['href', 'src', 'xlink:href', 'action', 'formaction'];

export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    // Rendu serveur : version texte sûre
    return html.replace(/<[^>]*>/g, ' ');
  }
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return '';

  root.querySelectorAll(FORBIDDEN_TAGS.join(',')).forEach((el) => el.remove());
  root.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
      } else if (URL_ATTRS.includes(name) && (value.startsWith('javascript:') || value.startsWith('vbscript:') || (value.startsWith('data:') && !value.startsWith('data:image/')))) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return root.innerHTML;
}
