import { useEffect, useState } from 'react';

const MIN_WIDTH = 200;
const MAX_WIDTH = 600;

/** Largeur de la barre latérale, redimensionnable à la souris. */
export function useSidebarResize(initialWidth = 320) {
  const [width, setWidth] = useState(initialWidth);
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    if (!isResizing) return;
    const onMove = (e: MouseEvent) => {
      if (e.clientX >= MIN_WIDTH && e.clientX <= MAX_WIDTH) setWidth(e.clientX);
    };
    const onUp = () => setIsResizing(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizing]);

  return { width, startResize: () => setIsResizing(true) };
}
