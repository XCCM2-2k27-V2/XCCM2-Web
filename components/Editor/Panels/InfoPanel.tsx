"use client";

import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { stripHtml } from '../toc/tocTree';

// ============= STATISTIQUES =============

/**
 * Nombre de mots d'un contenu HTML (balises ignorées).
 * Un mot = une suite de lettres ou de chiffres ; les apostrophes et traits
 * d'union internes ne coupent pas : « qu'est-ce » compte pour 1, comme dans Word.
 */
export function countWords(html: string | undefined | null): number {
  if (!html) return 0;
  return stripHtml(html).match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export interface CourseStats {
  parts: number;
  chapters: number;
  paragraphs: number;
  notions: number;
  words: number;
}

/** Compte les granules et les mots de tout le cours (introductions et notions). */
export function computeCourseStats(structure: any[]): CourseStats {
  const stats: CourseStats = { parts: 0, chapters: 0, paragraphs: 0, notions: 0, words: 0 };
  for (const part of structure || []) {
    stats.parts++;
    stats.words += countWords(part.part_intro);
    for (const chap of part.chapters || []) {
      stats.chapters++;
      stats.words += countWords(chap.chapter_intro);
      for (const para of chap.paragraphs || []) {
        stats.paragraphs++;
        stats.words += countWords(para.para_intro);
        for (const notion of para.notions || []) {
          stats.notions++;
          stats.words += countWords(notion.notion_content);
        }
      }
    }
  }
  return stats;
}

// ============= COMPOSANT: InfoPanel =============


interface InfoPanelProps {
  project: {
    pr_name: string;
    owner_id: string;
    owner?: { // Ajout des infos utilisateur si disponibles
      firstname?: string;
      lastname?: string;
    };
    created_at?: string;
    updated_at?: string;
  } | null;
  structure: any[];
}

const InfoPanel: React.FC<InfoPanelProps> = ({ project, structure }) => {
  const { user } = useAuth();

  const stats = React.useMemo(() => computeCourseStats(structure), [structure]);

  if (!project) return <div className="text-gray-500 text-sm">Aucun projet chargé</div>;

  // Utilise les données de l'utilisateur connecté si c'est son projet
  const isOwner = user?.user_id === project.owner_id;
  const ownerName = isOwner && user
    ? `${user.firstname} ${user.lastname}`
    : (project.owner?.firstname && project.owner?.lastname
      ? `${project.owner.firstname} ${project.owner.lastname}`
      : project.owner_id);

  const ownerInitial = isOwner && user
    ? user.firstname?.[0]?.toUpperCase()
    : (project.owner?.firstname?.[0]?.toUpperCase() || project.owner_id.charAt(0).toUpperCase());

  return (
    <div className="space-y-6">
      <div>
        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Titre du cours</label>
        <p className="text-base mt-1 text-gray-900 font-medium">{project.pr_name}</p>
      </div>

      <div>
        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Auteur</label>
        <div className="flex items-center gap-2 mt-1">
          <div className="w-6 h-6 rounded-full bg-[#99334C] text-white flex items-center justify-center text-xs">
            {ownerInitial}
          </div>
          <p className="text-sm text-gray-900">{ownerName}</p>
        </div>
      </div>

      <div className="pt-4 border-t border-gray-100">
        <h4 className="text-sm font-semibold text-gray-900 mb-3">Statistiques</h4>
        <div className="grid grid-cols-2 gap-4">
          {([
            ['Parties', stats.parts],
            ['Chapitres', stats.chapters],
            ['Paragraphes', stats.paragraphs],
            ['Notions', stats.notions],
          ] as const).map(([label, value]) => (
            <div key={label} data-stat={label} className="bg-gray-50 p-2 rounded-lg text-center">
              <span className="block text-2xl font-bold text-[#99334C]">{value}</span>
              <span className="text-xs text-gray-500">{label}</span>
            </div>
          ))}
          <div
            data-stat="Mots"
            className="col-span-2 bg-gray-50 p-2 rounded-lg text-center"
            title="Mots des introductions et des notions, selon la dernière version enregistrée"
          >
            <span className="block text-2xl font-bold text-[#99334C]">{stats.words.toLocaleString('fr-FR')}</span>
            <span className="text-xs text-gray-500">Mots</span>
          </div>
        </div>
      </div>

      <div>
        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Statut</label>
        <span className="inline-flex items-center mt-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
          En édition
        </span>
      </div>
    </div>
  );
};

export default InfoPanel;