"use client";

import React from 'react';
import { FileText, Folder, FolderOpen, Search } from 'lucide-react';
import { highlightParts, type TocSearchResult } from './tocTree';

interface TocSearchPanelProps {
  query: string;
  onQueryChange: (value: string) => void;
  results: TocSearchResult[];
  onPick: (result: TocSearchResult) => void;
}

const ResultIcon = ({ type }: { type: TocSearchResult['type'] }) =>
  type === 'part' ? <Folder size={14} />
    : type === 'chapter' ? <FolderOpen size={14} />
      : type === 'paragraph' ? <FileText size={14} />
        : <FileText size={14} color="#99334C" />;

/** Champ de recherche et liste des résultats (titres et contenus de tout le projet). */
export default function TocSearchPanel({ query, onQueryChange, results, onPick }: TocSearchPanelProps) {
  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-gray-900">
      <div className="p-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            autoFocus
            type="text"
            placeholder="Chercher dans le cours..."
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-[#99334C] outline-none transition-all placeholder:text-gray-400 dark:text-gray-100"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar">
        {query.trim() === '' ? (
          <div className="text-center py-10 text-gray-400">
            <Search className="w-8 h-8 mx-auto mb-2 opacity-20" />
            <p className="text-xs">Tapez pour chercher dans tous les contenus.</p>
          </div>
        ) : results.length === 0 ? (
          <div className="text-center py-10 text-gray-400">
            <p className="text-sm">Aucun résultat trouvé.</p>
          </div>
        ) : (
          results.map((res) => (
            <div
              key={`${res.type}-${res.id}`}
              className="p-2.5 rounded-xl hover:bg-[#99334C]/5 border border-transparent hover:border-[#99334C]/20 transition-all cursor-pointer group"
              onClick={() => onPick(res)}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="text-gray-400"><ResultIcon type={res.type} /></span>
                <span className="text-[11px] font-black text-gray-700 truncate" title={res.path}>{res.path}</span>
              </div>
              {res.snippet && (
                <div className="text-[11px] text-gray-500 italic bg-white p-2 rounded-lg border border-gray-100 group-hover:border-[#99334C]/20 shadow-sm mt-1.5 leading-relaxed">
                  {highlightParts(res.snippet, query).map((part, i) =>
                    part.match
                      ? <mark key={i} className="bg-amber-100 text-[#99334C] font-black p-0.5 rounded shadow-sm">{part.text}</mark>
                      : <React.Fragment key={i}>{part.text}</React.Fragment>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
