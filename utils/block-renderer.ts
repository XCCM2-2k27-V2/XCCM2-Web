import * as katex from 'katex';
import { escapeHtml } from '@/lib/sanitizeHtml';

/**
 * Hôtes autorisés pour les contenus externes (miroir du middleware CSP).
 * Une iframe dont la source n'est pas listée est retirée du rendu.
 */
const ALLOWED_FRAME_HOSTS = new Set([
    'www.youtube-nocookie.com',
    'www.youtube.com',
    'youtube.com',
    'youtu.be',
    'player.vimeo.com',
    'vimeo.com',
    'www.dailymotion.com',
    'dailymotion.com',
    'geo.dailymotion.com',
    'www.loom.com',
    'loom.com',
    'docs.google.com',
]);

function isHttpUrl(value: string): boolean {
    try {
        const url = new URL(value, window.location.origin);
        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
        return false;
    }
}

function isSafeHref(value: string): boolean {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('#') || trimmed.startsWith('/')) return true;
    if (/^(mailto:|tel:)/i.test(trimmed)) return true;
    return isHttpUrl(trimmed);
}

function isSafeSrc(value: string): boolean {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('/') || trimmed.startsWith('blob:') || trimmed.startsWith('data:image/')) {
        return true;
    }
    return isHttpUrl(trimmed);
}

function isAllowedFrame(src: string): boolean {
    if (!isHttpUrl(src)) return false;
    try {
        return ALLOWED_FRAME_HOSTS.has(new URL(src, window.location.origin).hostname.toLowerCase());
    } catch {
        return false;
    }
}

/**
 * Nettoyage défensif côté lecture : les contenus enregistrés avant la mise en
 * place de l'assainissement serveur peuvent encore contenir des éléments actifs.
 */
function sanitizeRenderedDom(root: HTMLElement): void {
    root.querySelectorAll('script, object, embed, base, meta, link').forEach((node) => node.remove());

    root.querySelectorAll('*').forEach((node) => {
        for (const attribute of Array.from(node.attributes)) {
            const name = attribute.name.toLowerCase();
            if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
                node.removeAttribute(attribute.name);
                continue;
            }
            if ((name === 'href' || name === 'xlink:href') && !isSafeHref(attribute.value)) {
                node.removeAttribute(attribute.name);
                continue;
            }
            if (name === 'src' && !isSafeSrc(attribute.value)) {
                node.removeAttribute(attribute.name);
            }
        }
    });

    root.querySelectorAll('iframe').forEach((frame) => {
        const src = frame.getAttribute('src') || '';
        if (!isAllowedFrame(src)) {
            frame.remove();
            return;
        }
        frame.setAttribute(
            'sandbox',
            'allow-scripts allow-same-origin allow-presentation allow-popups'
        );
        frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        frame.setAttribute('loading', 'lazy');
        frame.setAttribute('title', frame.getAttribute('title') || 'Contenu externe');
    });
}

/**
 * Renders Tiptap HTML content with KaTeX support for non-editor environments.
 * It searches for data-tex attributes or specific block tags and replaces them with rendered Math.
 */
export function renderBlockContent(html: string): string {
    if (typeof document === 'undefined') return html;

    // Document inerte (createHTMLDocument) : le HTML du contenu y est analysé sans
    // être exécuté. Avec document.createElement, une balise comme
    // <img src=x onerror=…> se chargeait et exécutait son code dès l'affectation
    // d'innerHTML, avant tout nettoyage.
    const doc = document.implementation.createHTMLDocument('');
    const div = doc.createElement('div');
    div.innerHTML = html;

    // Sécurité : neutralise les contenus actifs avant tout traitement.
    sanitizeRenderedDom(div);

    // Render MathBlocks and MathInlines
    // Tiptap might render them as spans or divs with data-type
    const mathNodes = div.querySelectorAll('[data-type="math-block"], [data-type="math-inline"], .math-block, .math-inline');

    mathNodes.forEach(node => {
        // Prefer data-tex, but fallback to textContent if Tiptap didn't serialize data-tex correctly in some cases
        let tex = node.getAttribute('data-tex');

        // If no data-tex, check if node content is just the TeX string
        if (!tex) {
            tex = node.textContent?.trim() || '';
        }

        const isInline = node.getAttribute('data-type') === 'math-inline' || node.classList.contains('math-inline');

        try {
            if (tex) {
                node.innerHTML = katex.renderToString(tex, {
                    throwOnError: false,
                    displayMode: !isInline,
                    output: 'html'
                });

                // Add some basic styling for rendered math
                if (!isInline) {
                    (node as HTMLElement).style.display = 'block';
                    (node as HTMLElement).style.margin = '1.5rem 0';
                    (node as HTMLElement).style.textAlign = 'center';
                } else {
                    (node as HTMLElement).style.display = 'inline-block';
                    (node as HTMLElement).style.padding = '0 0.25rem';
                }
            }
        } catch (e) {
            console.error('KaTeX rendering error:', e);
        }
    });

    // Handle DiscoveryHint Blocks
    const discoveryNodes = div.querySelectorAll('[data-type="discovery-hint"], .discovery-hint');
    discoveryNodes.forEach(node => {
        const el = node as HTMLElement;
        const title = el.getAttribute('data-title') || 'Indice de découverte';

        const header = doc.createElement('div');
        header.className = 'discovery-hint-header';
        header.style.background = '#f8fafc';
        header.style.padding = '0.75rem 1rem';
        header.style.fontWeight = 'bold';
        header.style.color = '#475569';
        header.style.fontSize = '0.9rem';
        header.style.borderBottom = '1px solid #e2e8f0';
        header.innerHTML = `📘 ${escapeHtml(title)} <span style="float: right; font-size: 0.7rem; color: #94a3b8;">[Version Statique]</span>`;

        el.prepend(header);
        el.style.border = '1px solid #e2e8f0';
        el.style.borderRadius = '8px';
        el.style.margin = '2rem 0';
        el.style.overflow = 'hidden';
    });

    // Handle Capture zones
    const captureNodes = div.querySelectorAll('[data-type="capture-zone"], .capture-zone-block');
    captureNodes.forEach(node => {
        const el = node as HTMLElement;
        el.style.background = '#f9fafb';
        el.style.border = '2px dashed #d1d5db';
        el.style.borderRadius = '12px';
        el.style.padding = '2rem';
        el.style.margin = '2rem 0';
        el.style.textAlign = 'center';
        el.style.color = '#6b7280';
        el.innerHTML = `<div style="font-weight: 600;">📷 Zone de capture</div><div style="font-size: 0.8rem; opacity: 0.7;">(Réservé au cours interactif)</div>`;
    });

    // Handle Quiz blocks
    const quizNodes = div.querySelectorAll('[data-type="quiz-block"]');
    quizNodes.forEach(node => {
        const el = node as HTMLElement;

        // Try to extract quiz data from data attributes or text content
        let question = el.getAttribute('data-question') || el.getAttribute('question') || 'Question sans titre';
        let options: string[] = [];
        let correctIndex = -1;

        try {
            const optionsAttr = el.getAttribute('data-options') || el.getAttribute('options');
            if (optionsAttr) {
                const parsed = JSON.parse(optionsAttr);
                options = Array.isArray(parsed) ? parsed : [];
            }
        } catch {
            // If parsing fails, check for default options
            options = ['Option A', 'Option B', 'Option C', 'Option D'];
        }

        try {
            const correctAttr = el.getAttribute('data-correct-index') || el.getAttribute('correctindex');
            if (correctAttr) {
                correctIndex = parseInt(correctAttr, 10);
            }
        } catch {
            // Default to -1 if no correct answer is specified
        }

        el.style.background = '#ffffff';
        el.style.border = '1px solid #e2e8f0';
        el.style.borderRadius = '12px';
        el.style.margin = '2rem 0';
        el.style.padding = '1.5rem';

        let optionsHtml = '';
        if (options.length > 0) {
            optionsHtml = options.map((opt, idx) => {
                const isCorrect = idx === correctIndex;
                const bgColor = isCorrect ? '#dcfce7' : '#f9fafb';
                const borderColor = isCorrect ? '#86efac' : '#e5e7eb';
                const icon = isCorrect ? '✓' : String.fromCharCode(65 + idx); // A, B, C, D...

                return `
                    <div style="display: flex; align-items: center; gap: 0.75rem; padding: 0.75rem 1rem; background: ${bgColor}; border: 1px solid ${borderColor}; border-radius: 8px; margin-bottom: 0.5rem;">
                        <span style="width: 24px; height: 24px; border-radius: 50%; background: white; border: 2px solid ${borderColor}; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 0.75rem; color: #374151;">${icon}</span>
                        <span style="flex: 1; color: #1f2937;">${escapeHtml(String(opt))}</span>
                        ${isCorrect ? '<span style="font-size: 0.7rem; color: #059669; font-weight: bold;">BONNE RÉPONSE</span>' : ''}
                    </div>
                `;
            }).join('');
        } else {
            optionsHtml = '<div style="color: #9ca3af; font-style: italic; text-align: center; padding: 1rem;">Aucune option définie</div>';
        }

        el.innerHTML = `
            <div style="font-weight: bold; color: #99334C; margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem;">
                <span style="font-size: 1.2rem;">❓</span> Question de Quiz
            </div>
            <div style="font-size: 1.1rem; font-weight: 500; margin-bottom: 1.25rem; color: #111827;">${escapeHtml(question)}</div>
            <div style="margin-top: 1rem;">
                ${optionsHtml}
            </div>
            <div style="border-top: 1px solid #f1f5f9; margin-top: 1rem; padding-top: 0.75rem; color: #64748b; font-style: italic; font-size: 0.75rem; text-align: center;">
                (Version statique - Dans la version interactive, l'utilisateur peut sélectionner une réponse)
            </div>
        `;
    });

    // Handle CodeRunner blocks
    const codeNodes = div.querySelectorAll('[data-type="code-runner-block"]');
    codeNodes.forEach(node => {
        const el = node as HTMLElement;

        // Try to extract code from data attributes or text content
        let code = el.getAttribute('data-code') || el.getAttribute('code') || el.textContent?.trim() || '// Aucun code défini...';
        let lang = el.getAttribute('data-language') || el.getAttribute('language') || 'javascript';
        let output = el.getAttribute('data-output') || el.getAttribute('output') || '';

        // Clean up code formatting
        code = code.replace(/\\n/g, '\n').replace(/\\t/g, '    ');

        el.style.background = '#1e293b';
        el.style.color = '#f8fafc';
        el.style.borderRadius = '8px';
        el.style.margin = '2rem 0';
        el.style.overflow = 'hidden';

        let outputHtml = '';
        if (output && output.trim()) {
            outputHtml = `
                <div style="border-top: 1px solid rgba(255,255,255,0.1); padding: 1rem 1.5rem; background: rgba(0,0,0,0.2);">
                    <div style="font-size: 0.7rem; text-transform: uppercase; opacity: 0.6; margin-bottom: 0.5rem;">Sortie (dernière exécution) :</div>
                    <pre style="margin: 0; font-family: 'Fira Code', 'Courier New', monospace; font-size: 0.85rem; opacity: 0.9; white-space: pre-wrap;">${escapeHtml(output)}</pre>
                </div>
            `;
        }

        el.innerHTML = `
            <div style="background: rgba(255,255,255,0.1); padding: 0.5rem 1rem; font-size: 0.8rem; font-family: monospace; display: flex; justify-content: space-between; align-items: center;">
                <span>💻 CODE (${escapeHtml(lang.toUpperCase())})</span>
                <span style="opacity: 0.6; font-size: 0.7rem;">[Version Statique]</span>
            </div>
            <div style="padding: 1.5rem; font-family: 'Fira Code', 'Courier New', monospace; font-size: 0.9rem; line-height: 1.6; white-space: pre-wrap; max-height: 400px; overflow-y: auto;">${escapeHtml(code)}</div>
            ${outputHtml}
        `;
    });

    // Handle Media blocks (vidéo / audio)
    const mediaNodes = div.querySelectorAll('[data-type="media-block"], .media-block');
    mediaNodes.forEach(node => {
        const el = node as HTMLElement;
        el.classList.add('media-block');

        el.querySelectorAll('video, audio').forEach(media => {
            const element = media as HTMLElement;
            element.setAttribute('controls', '');
            element.setAttribute('preload', 'metadata');
            if (!element.getAttribute('title')) {
                element.setAttribute('title', 'Média');
            }
        });
    });

    // Handle Embed blocks : cadre responsive + iframe déjà validée/sandboxée.
    const embedNodes = div.querySelectorAll('[data-type="embed-block"], .embed-block');
    embedNodes.forEach(node => {
        const el = node as HTMLElement;
        el.classList.add('embed-block');

        const frame = el.querySelector('iframe');
        if (!frame) return;

        let wrapper = el.querySelector('.embed-frame') as HTMLElement | null;
        if (!wrapper) {
            wrapper = doc.createElement('div');
            wrapper.className = 'embed-frame';
            frame.replaceWith(wrapper);
            wrapper.appendChild(frame);
        }
        wrapper.style.aspectRatio = el.getAttribute('data-aspect-ratio') || '16 / 9';

        const caption = el.getAttribute('data-caption');
        if (caption && !el.querySelector('figcaption')) {
            const figcaption = doc.createElement('figcaption');
            figcaption.textContent = caption;
            el.appendChild(figcaption);
        }
    });

    // Handle NoteBlocks (avec variantes)
    const noteThemes: Record<string, { background: string; border: string; color: string; icon: string; title: string }> = {
        note: { background: '#fdf2f4', border: '#99334C', color: '#99334C', icon: '📝', title: 'Note' },
        definition: { background: '#eff6ff', border: '#2563eb', color: '#1d4ed8', icon: '📘', title: 'Définition' },
        exemple: { background: '#ecfdf5', border: '#059669', color: '#047857', icon: '💡', title: 'Exemple' },
        attention: { background: '#fffbeb', border: '#d97706', color: '#b45309', icon: '⚠️', title: 'Attention' },
        'a-retenir': { background: '#f5f3ff', border: '#7c3aed', color: '#6d28d9', icon: '🎯', title: 'À retenir' },
    };

    const noteNodes = div.querySelectorAll('[data-type="note-block"], .note-block');
    noteNodes.forEach(node => {
        const el = node as HTMLElement;
        const variant = el.getAttribute('data-variant') || 'note';
        const theme = noteThemes[variant] || noteThemes.note;

        el.classList.add('note-block');
        el.style.background = theme.background;
        el.style.borderLeft = `4px solid ${theme.border}`;
        el.style.padding = '1.5rem';
        el.style.margin = '2rem 0';
        el.style.borderRadius = '0 4px 4px 0';

        // Le HTML de l'éditeur contient déjà un en-tête (.note-header) : ne pas
        // en ajouter un second, sinon le titre apparaît deux fois en aperçu.
        const existingHeader = el.querySelector<HTMLElement>('.note-header, .note-block-header');
        if (existingHeader) {
            existingHeader.classList.add('note-header');
            existingHeader.style.color = theme.color;
        } else {
            const header = doc.createElement('div');
            header.className = 'note-header';
            header.style.fontWeight = 'bold';
            header.style.color = theme.color;
            header.style.fontSize = '0.8rem';
            header.style.textTransform = 'uppercase';
            header.style.marginBottom = '0.5rem';
            header.innerHTML = `${theme.icon} ${theme.title}`;
            el.prepend(header);
        }
    });

    return div.innerHTML;
}
