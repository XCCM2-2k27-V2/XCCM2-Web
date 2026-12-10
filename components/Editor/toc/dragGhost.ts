import type { TocItemType } from './tocTree';
import { typeColors, typeIcons } from './tocStyles';

/**
 * Crée l'image « fantôme » qui suit le curseur pendant un glisser.
 * Le titre est inséré comme texte (jamais comme HTML) : un titre contenant
 * des balises ne peut rien exécuter.
 */
export function createDragGhost(type: TocItemType, title: string): HTMLElement {
  const color = typeColors[type];
  const ghost = document.createElement('div');
  ghost.style.position = 'absolute';
  ghost.style.top = '-1000px';
  ghost.style.left = '-1000px';
  ghost.style.zIndex = '9999';

  const box = document.createElement('div');
  box.style.cssText = `
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: linear-gradient(135deg, ${color}15, ${color}08);
    border: 2px solid ${color};
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15), 0 0 0 1px ${color}40;
    font-family: system-ui, -apple-system, sans-serif;
    font-size: 13px;
    font-weight: 500;
    color: ${color};
    white-space: nowrap;
    max-width: 200px;
    overflow: hidden;
    backdrop-filter: blur(8px);
  `;

  const icon = document.createElement('span');
  icon.style.fontSize = '14px';
  icon.textContent = typeIcons[type];

  const label = document.createElement('span');
  label.style.overflow = 'hidden';
  label.style.textOverflow = 'ellipsis';
  label.textContent = title;

  box.append(icon, label);
  ghost.appendChild(box);
  document.body.appendChild(ghost);
  return ghost;
}
