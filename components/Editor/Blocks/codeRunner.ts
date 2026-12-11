/**
 * Exécution réelle du code d'un bloc « Code » dans le navigateur.
 *
 * - JavaScript : exécuté dans un Web Worker (isolé de la page, sans accès au
 *   DOM ni aux cookies), arrêté au bout de quelques secondes (boucle infinie).
 *   Les console.log et le résultat de la dernière expression sont affichés.
 * - HTML / CSS : rendus dans un aperçu (iframe isolée, voir CodeRunnerBlockView).
 * - Python : aucun interpréteur n'est embarqué ; message explicite.
 */

export const RUN_TIMEOUT_MS = 3000;

export type RunnableLanguage = 'javascript' | 'python' | 'html' | 'css';

export interface RunResult {
  /** Texte affiché dans la console du bloc. */
  output: string;
  ok: boolean;
}

/** Code du worker : redirige console.* et renvoie les lignes produites. */
const WORKER_SOURCE = `
const lines = [];
const fmt = (v) => {
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v, null, 2) ?? String(v); } catch { return String(v); }
};
const push = (prefix) => (...args) => lines.push(prefix + args.map(fmt).join(' '));
console.log = push('');
console.info = push('');
console.warn = push('⚠ ');
console.error = push('✖ ');
self.onmessage = async (e) => {
  try {
    const result = await (0, eval)(e.data);
    if (result !== undefined) lines.push('← ' + fmt(result));
    self.postMessage({ ok: true, lines });
  } catch (err) {
    lines.push('✖ ' + (err && err.name ? err.name + ': ' + err.message : String(err)));
    self.postMessage({ ok: false, lines });
  }
};
`;

/** Exécute du JavaScript dans un worker isolé, avec une limite de temps. */
export function runJavaScript(code: string, timeoutMs = RUN_TIMEOUT_MS): Promise<RunResult> {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') {
    return Promise.resolve({ ok: false, output: "Exécution impossible : ce navigateur ne permet pas d'isoler le code." });
  }
  const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
  const worker = new Worker(url);
  return new Promise<RunResult>((resolve) => {
    const finish = (result: RunResult) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timer = setTimeout(() => finish({
      ok: false,
      output: `✖ Arrêté après ${timeoutMs / 1000} s (boucle infinie ?)`,
    }), timeoutMs);
    worker.onmessage = (e: MessageEvent<{ ok: boolean; lines: string[] }>) => {
      const { ok, lines } = e.data;
      finish({ ok, output: lines.length ? lines.join('\n') : '(aucune sortie)' });
    };
    worker.onerror = (e) => {
      e.preventDefault();
      finish({ ok: false, output: `✖ ${e.message || 'Erreur de syntaxe'}` });
    };
    worker.postMessage(code);
  });
}

/** Document affiché dans l'aperçu HTML / CSS. */
export function previewDocument(language: RunnableLanguage, code: string): string {
  if (language === 'css') {
    return `<!DOCTYPE html><html><head><style>${code}</style></head><body>
<h1>Titre</h1><p>Paragraphe d'exemple avec un <a href="#">lien</a>.</p>
<button>Bouton</button><ul><li>Élément 1</li><li>Élément 2</li></ul></body></html>`;
  }
  return code;
}

/** Exécute le code du bloc. HTML et CSS n'ont pas de sortie texte : l'aperçu s'en charge. */
export async function runCode(language: RunnableLanguage, code: string): Promise<RunResult> {
  if (!code.trim()) return { ok: false, output: 'Aucun code à exécuter.' };
  switch (language) {
    case 'javascript':
      return runJavaScript(code);
    case 'html':
    case 'css':
      return { ok: true, output: 'Aperçu affiché ci-dessous.' };
    case 'python':
    default:
      return {
        ok: false,
        output: "L'exécution Python n'est pas disponible dans le navigateur. Utilisez JavaScript, ou HTML / CSS pour un aperçu.",
      };
  }
}
