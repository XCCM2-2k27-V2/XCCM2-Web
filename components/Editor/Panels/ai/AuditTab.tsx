"use client";

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3, CheckCircle2, ChevronDown, ChevronUp, Lightbulb, RefreshCw, Sparkles, Wand2,
} from 'lucide-react';
import type { SocraticData } from './types';
import { sanitizeHtml } from '@/lib/sanitizeHtml';

const TYPE_LABELS: Record<string, string> = {
  part: 'Partie', chapter: 'Chapitre', paragraph: 'Paragraphe', notion: 'Notion',
};
const TYPE_COLORS: Record<string, string> = {
  part: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  chapter: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  paragraph: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  notion: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
};

function ScoreCard({ label, score, icon: Icon, color }: { label: string; score: number; icon: React.ElementType; color: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 p-3 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-lg ${color}`}>
            <Icon size={14} className="text-white" />
          </div>
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</span>
        </div>
        <span className="text-sm font-bold text-gray-900 dark:text-gray-100">{score}%</span>
      </div>
      <div className="w-full bg-gray-100 dark:bg-gray-700 h-1.5 rounded-full overflow-hidden">
        <motion.div
          className={`h-full ${color.replace('/10', '')}`}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

interface AuditTabProps {
  socraticData: SocraticData;
  onAudit: () => void;
  onApplyContent?: (content: string) => void;
  /** Crée un granule suggéré via le chat. */
  onCreateGranule: (request: string) => void;
}

/** Onglet Audit : scores, suggestions, version améliorée, granules suggérés. */
export function AuditTab({ socraticData, onAudit, onApplyContent, onCreateGranule }: AuditTabProps) {
  const [showScores, setShowScores] = useState(true);
  const score = socraticData.bloomScore;

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-sm font-bold flex items-center gap-2">
          <BarChart3 size={16} className="text-[#99334C]" />
          Scores Pédagogiques
        </h4>
        <button onClick={() => setShowScores(!showScores)} className="text-gray-400 hover:text-gray-600">
          {showScores ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {showScores && (
        <div className="grid grid-cols-1 gap-3 mb-6">
          <ScoreCard label="Clarté" score={score?.clarityScore || 0} icon={Sparkles} color="bg-blue-500" />
          <ScoreCard label="Engagement" score={score?.engagementScore || 0} icon={Lightbulb} color="bg-amber-500" />
          <div className="bg-white dark:bg-gray-800 p-3 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center justify-between">
            <span className="text-xs font-medium text-gray-500">Bloom :</span>
            <span className="text-sm font-bold text-[#99334C]">{score?.bloomLevel || '—'}</span>
          </div>
        </div>
      )}

      <h4 className="text-sm font-bold flex items-center gap-2 mb-3">
        <Lightbulb size={16} className="text-[#99334C]" />
        Suggestions de l&apos;IA
      </h4>

      <div className="space-y-3">
        {score?.suggestions?.map((s: string, idx: number) => (
          <div key={idx} className="p-3 bg-white dark:bg-gray-800 rounded-xl border-l-4 border-amber-400 shadow-sm text-xs italic text-gray-600 leading-relaxed">
            &quot;{s}&quot;
          </div>
        ))}
        {(!score?.suggestions || score.suggestions.length === 0) && (
          <div className="text-center py-8 opacity-40">
            <RefreshCw size={32} className="mx-auto mb-2 animate-spin-slow" />
            <p className="text-xs">Lancez un audit pour voir les suggestions.</p>
          </div>
        )}
      </div>

      <div className="mt-6">
        <h4 className="text-sm font-bold flex items-center gap-2 mb-3">
          <Sparkles size={16} className="text-[#99334C]" />
          Blocs recommandés
        </h4>
        <div className="flex flex-wrap gap-2">
          {score?.recommendedBlocks?.map((b: string) => (
            <span key={b} className="px-3 py-1 bg-[#99334C]/10 text-[#99334C] text-[10px] font-bold rounded-full uppercase tracking-wider">
              {b}
            </span>
          ))}
        </div>
      </div>

      {score?.improvedContent && (
        <div className="mt-6">
          <h4 className="text-sm font-bold flex items-center gap-2 mb-3">
            <Wand2 size={16} className="text-[#99334C]" />
            Version améliorée
          </h4>
          <div
            className="text-xs text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 max-h-48 overflow-y-auto prose prose-xs dark:prose-invert shadow-sm"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(score.improvedContent) }}
          />
          {onApplyContent && (
            <button
              onClick={() => onApplyContent(score.improvedContent)}
              className="mt-2 w-full py-2 bg-[#99334C]/10 hover:bg-[#99334C] text-[#99334C] hover:text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2"
            >
              <CheckCircle2 size={14} />
              Appliquer cette version
            </button>
          )}
        </div>
      )}

      {score?.suggestedGranules?.length > 0 && (
        <div className="mt-6">
          <h4 className="text-sm font-bold flex items-center gap-2 mb-3">
            <Sparkles size={16} className="text-[#99334C]" />
            Granules suggérés
          </h4>
          <div className="space-y-2">
            {score.suggestedGranules.map((g: any, idx: number) => (
              <div key={idx} className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl p-3 shadow-sm">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${TYPE_COLORS[g.type] || TYPE_COLORS.notion}`}>
                      {TYPE_LABELS[g.type] || g.type}
                    </span>
                    <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">{g.title}</p>
                  </div>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-1 leading-relaxed">{g.description}</p>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 italic mb-2">{g.rationale}</p>
                <button
                  onClick={() => onCreateGranule(`Crée ${TYPE_LABELS[g.type]?.toLowerCase() || 'une notion'} intitulé(e) "${g.title}" : ${g.description}`)}
                  className="w-full py-1.5 bg-[#99334C]/8 hover:bg-[#99334C] text-[#99334C] hover:text-white border border-[#99334C]/20 hover:border-[#99334C] rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <Wand2 size={11} />
                  Créer via l&apos;IA
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={onAudit}
        disabled={socraticData.isAnalyzing}
        className="mt-6 w-full py-3 bg-[#99334C] text-white rounded-xl font-bold text-sm shadow-lg shadow-[#99334C]/20 hover:bg-[#802a3f] active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <RefreshCw size={18} className={socraticData.isAnalyzing ? 'animate-spin' : ''} />
        Relancer l&apos;Analyse
      </button>
    </>
  );
}
