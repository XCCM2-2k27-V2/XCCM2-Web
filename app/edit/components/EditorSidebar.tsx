import React from 'react';
import { X } from 'lucide-react';
import { motion } from 'framer-motion';

interface EditorSidebarProps {
  width: number;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onStartResize: () => void;
  children: React.ReactNode;
}

/**
 * Barre latérale de la table des matières : fixe sur ordinateur
 * (redimensionnable), tiroir avec fond assombri sur mobile.
 */
export default function EditorSidebar({ width, isMobileOpen, onCloseMobile, onStartResize, children }: EditorSidebarProps) {
  return (
    <>
      {isMobileOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/20 backdrop-blur-[2px] z-[60] lg:hidden"
        />
      )}

      <motion.aside
        id="toc-panel"
        initial={isMobileOpen ? { x: -320 } : false}
        animate={{ x: 0 }}
        exit={{ x: -320 }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        style={{ width: `${width}px` }}
        className={`
          h-full flex flex-col border-r border-gray-100 bg-gray-50/30 shrink-0 z-[70]
          fixed lg:relative lg:flex inset-y-0 left-0
          ${isMobileOpen ? 'flex shadow-2xl' : 'hidden lg:flex'}
        `}
      >
        <div className="lg:hidden absolute right-4 top-4 z-10">
          <button
            onClick={onCloseMobile}
            aria-label="Fermer la table des matières"
            className="p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-[#99334C] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </motion.aside>
      <div
        onMouseDown={onStartResize}
        className="hidden lg:block w-1 cursor-col-resize hover:bg-[#99334C] transition-colors z-10"
      />
    </>
  );
}
