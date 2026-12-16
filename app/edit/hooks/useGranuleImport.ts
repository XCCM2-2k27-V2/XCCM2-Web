import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import toast from 'react-hot-toast';
import { structureService, type Part } from '@/services/structureService';
import { vaultService } from '@/services/vaultService';
import { marketplaceService } from '@/services/marketplaceService';
import { createMentionCopier, MENTIONS_LEFT_AS_TEXT } from '@/lib/copiedMentions';
import type { EditorContext } from './useEditorState';
import { resolveGranuleByTitles, type ResolvedGranule } from '../lib/granuleLookup';
import type { SelectOptions } from './useGranuleNavigation';

type PendingGranule = { type: 'part' | 'chapter' | 'paragraph' | 'notion'; content: string } | null;

const STRUCTURE_TYPES = new Set(['part', 'chapter', 'paragraph', 'notion']);
const iconFor = (type: string) =>
  type === 'notion' ? 'File' : type === 'paragraph' ? 'FileText' : type === 'chapter' ? 'Book' : 'Folder';
const sameTitle = (a: string, b: string) => a.toLowerCase().trim() === b.toLowerCase().trim();

interface Options {
  projectName: string | null;
  guestMode: boolean;
  structure: Part[];
  currentContext: EditorContext | null;
  loadProject: (isSilent?: boolean) => Promise<Part[] | null>;
  setPendingGranule: Dispatch<SetStateAction<PendingGranule>>;
  setPulsingId: Dispatch<SetStateAction<string | null>>;
  /** Renvoie false si la navigation a été bloquée (texte non enregistré). */
  openResolved: (resolved: ResolvedGranule, opts?: SelectOptions) => Promise<boolean>;
}

/**
 * Granules importables (coffre-fort + marketplace) et import par glisser-déposer
 * dans la table des matières ou l'éditeur, avec création récursive des enfants.
 */
export function useGranuleImport(o: Options) {
  const [importableGranules, setImportableGranules] = useState<any[]>([]);

  useEffect(() => {
    if (o.guestMode) return;
    let cancelled = false;
    (async () => {
      try {
        const [vaultItems, marketItems] = await Promise.all([
          vaultService.getVaultItems().catch(() => []),
          marketplaceService.getItems().catch(() => []),
        ]);
        if (cancelled) return;

        const fromVault = vaultItems
          .filter((item) => STRUCTURE_TYPES.has(item.type))
          .map((item) => ({
            id: `vault-${item.id}`,
            type: item.type,
            content: item.title,
            icon: iconFor(item.type),
            author: 'Coffre-fort',
            previewContent: item.content,
            introduction: item.content,
          }));

        const fromMarket = marketItems.map((item) => ({
          id: `market-${item.id}`,
          type: item.type,
          content: item.title,
          icon: iconFor(item.type),
          author: item.seller ? `${item.seller.firstname} ${item.seller.lastname}`.trim() : 'Marketplace',
          previewContent: item.content || item.description,
          introduction: item.description,
        }));

        setImportableGranules([...fromVault, ...fromMarket]);
      } catch (err) {
        console.error('Chargement granules import:', err);
      }
    })();
    return () => { cancelled = true; };
  }, [o.guestMode]);

  const handleDragStart = (e: React.DragEvent, granule: any) => {
    e.dataTransfer.setData('granule', JSON.stringify(granule));
    e.dataTransfer.effectAllowed = 'copy';
  };

  /** Titres de la partie, du chapitre et du paragraphe visés par le dépôt. */
  const resolveDropTarget = (granule: any, targetType?: string, targetId?: string, targetParentId?: string | null) => {
    const { structure, currentContext } = o;
    let partTitle = '';
    let chapterTitle = '';
    let paraName = '';

    if (targetType === 'part') {
      const part = structure.find((p) => p.part_id === targetId) || structure.find((p) => p.part_title === currentContext?.partTitle);
      partTitle = part?.part_title || currentContext?.partTitle || structure[0]?.part_title || '';
      if (granule.type === 'notion') {
        const firstChap = part?.chapters?.[0];
        chapterTitle = firstChap?.chapter_title || '';
        paraName = firstChap?.paragraphs?.[0]?.para_name || '';
      }
    } else if (targetType === 'chapter') {
      const part = structure.find((p) => p.part_id === targetParentId) || structure.find((p) => p.part_title === currentContext?.partTitle);
      partTitle = part?.part_title || currentContext?.partTitle || '';
      const chapter = part?.chapters?.find((c) => c.chapter_id === targetId);
      chapterTitle = chapter?.chapter_title || currentContext?.chapterTitle || '';
      if (granule.type === 'notion') paraName = chapter?.paragraphs?.[0]?.para_name || '';
    } else if (targetType === 'paragraph') {
      const part = structure.find((p) => p.chapters?.some((c) => c.chapter_id === targetParentId));
      const chapter = part?.chapters?.find((c) => c.chapter_id === targetParentId);
      if (part && chapter) {
        partTitle = part.part_title;
        chapterTitle = chapter.chapter_title;
        paraName = chapter.paragraphs?.find((pa) => pa.para_id === targetId)?.para_name || '';
      } else {
        partTitle = currentContext?.partTitle || '';
        chapterTitle = currentContext?.chapterTitle || '';
        paraName = currentContext?.paraName || '';
      }
    }

    // Repli : contexte courant, sinon premier élément de la structure
    if (!partTitle && structure.length > 0) {
      const partObj = structure.find((p) => p.part_title === (currentContext?.partTitle || structure[0].part_title)) || structure[0];
      partTitle = partObj.part_title;
      if (!chapterTitle) chapterTitle = currentContext?.chapterTitle || partObj.chapters?.[0]?.chapter_title || '';
      if (!paraName && chapterTitle) {
        const chapObj = partObj.chapters?.find((c) => c.chapter_title === chapterTitle) || partObj.chapters?.[0];
        paraName = currentContext?.paraName || chapObj?.paragraphs?.[0]?.para_name || '';
      }
    }
    return { partTitle, chapterTitle, paraName };
  };

  const handleDropGranule = async (granule: any, targetType?: string, targetId?: string, targetParentId?: string | null) => {
    const { projectName, structure, currentContext } = o;
    if (!projectName) return;

    const toastId = toast.loading(`Importation de "${granule.content}"...`);
    o.setPendingGranule({ type: granule.type, content: granule.content });

    try {
      const drop = resolveDropTarget(granule, targetType, targetId, targetParentId);

      // Première notion créée : elle sera ouverte à la fin de l'import
      let firstNotion: { partTitle: string; chapterTitle: string; paraName: string; notionName: string } | null = null;
      const trackFirstNotion = (partTitle: string, chapterTitle: string, paraName: string, notionName: string) => {
        if (!firstNotion) firstNotion = { partTitle, chapterTitle, paraName, notionName };
      };

      // Contenu sérialisé (marketplace) : l'arbre complet est dans previewContent
      let data = granule;
      if (granule.previewContent && (granule.previewContent.startsWith('{') || granule.previewContent.startsWith('['))) {
        try { data = JSON.parse(granule.previewContent); } catch { /* contenu HTML simple */ }
      }

      const mentions = createMentionCopier(projectName, structure);

      const createNotions = async (pTitle: string, cTitle: string, paName: string, paraData: any) => {
        const notions = paraData.notions || paraData.children || [];
        for (let k = 0; k < notions.length; k++) {
          const notion = notions[k];
          const notionName = notion.notion_name || notion.content;
          const content = notion.notion_content || notion.previewContent || '';
          const newNotion = await structureService.createNotion(projectName, pTitle, cTitle, paName, {
            notion_name: notionName,
            notion_content: mentions.contentToCreate(content),
            notion_number: k + 1,
          });
          mentions.created(newNotion.notion_id, 'notion_content', content, notion.notion_id);
          trackFirstNotion(pTitle, cTitle, paName, notionName);
        }
      };
      const createParagraphs = async (pTitle: string, cTitle: string, chapData: any) => {
        const paragraphs = chapData.paragraphs || chapData.children || [];
        for (let j = 0; j < paragraphs.length; j++) {
          const para = paragraphs[j];
          const newPara = await structureService.createParagraph(projectName, pTitle, cTitle, {
            para_name: para.para_name || para.content,
            para_number: j + 1,
          });
          await createNotions(pTitle, cTitle, newPara.para_name, para);
        }
      };

      const lastPartTitle = () =>
        drop.partTitle || currentContext?.partTitle || structure[structure.length - 1]?.part_title || structure[0]?.part_title || 'Partie 1';

      if (granule.type === 'part') {
        const intro = data.part_intro || data.introduction || '';
        const newPart = await structureService.createPart(projectName, {
          part_title: data.part_title || data.content,
          part_number: structure.length + 1,
          part_intro: mentions.contentToCreate(intro),
        });
        mentions.created(newPart.part_id, 'part_intro', intro);
        o.setPulsingId(newPart.part_id);
        const chapters = data.chapters || data.children || [];
        for (let i = 0; i < chapters.length; i++) {
          const chap = chapters[i];
          const newChapter = await structureService.createChapter(projectName, newPart.part_title, {
            chapter_title: chap.chapter_title || chap.content,
            chapter_number: i + 1,
          });
          await createParagraphs(newPart.part_title, newChapter.chapter_title, chap);
        }
      } else if (granule.type === 'chapter') {
        const parentPart = lastPartTitle();
        const partObj = structure.find((p) => sameTitle(p.part_title, parentPart));
        const newChapter = await structureService.createChapter(projectName, parentPart, {
          chapter_title: data.chapter_title || data.content,
          chapter_number: (partObj?.chapters?.length || 0) + 1,
        });
        o.setPulsingId(newChapter.chapter_id);
        await createParagraphs(parentPart, newChapter.chapter_title, data);
      } else if (granule.type === 'paragraph') {
        const parentPart = lastPartTitle();
        const partObj = structure.find((p) => sameTitle(p.part_title, parentPart));
        const parentChapter = drop.chapterTitle || currentContext?.chapterTitle || partObj?.chapters?.[0]?.chapter_title || 'Chapitre 1';
        const chapObj = partObj?.chapters?.find((c) => sameTitle(c.chapter_title, parentChapter));
        const newPara = await structureService.createParagraph(projectName, parentPart, parentChapter, {
          para_name: data.para_name || data.content,
          para_number: (chapObj?.paragraphs?.length || 0) + 1,
        });
        o.setPulsingId(newPara.para_id);
        await createNotions(parentPart, parentChapter, newPara.para_name, data);
      } else if (granule.type === 'notion') {
        const rawPart = drop.partTitle || currentContext?.partTitle || structure[0]?.part_title || 'Partie 1';
        let partObj: any = structure.find((p) => sameTitle(p.part_title, rawPart)) || structure[0];
        // Aucune structure : créer une partie, un chapitre et un paragraphe par défaut
        if (!partObj) {
          const newP = await structureService.createPart(projectName, { part_title: 'Partie 1', part_number: 1 });
          partObj = { ...newP, chapters: [] };
        }
        const parentPart = partObj.part_title;

        const wantedChapter = drop.chapterTitle || currentContext?.chapterTitle || '';
        let chapObj: any = partObj.chapters?.find((c: any) => sameTitle(c.chapter_title, wantedChapter)) || partObj.chapters?.[0];
        if (!chapObj) {
          chapObj = await structureService.createChapter(projectName, parentPart, { chapter_title: 'Chapitre 1', chapter_number: 1 });
          chapObj.paragraphs = [];
        }
        const parentChapter = chapObj.chapter_title;

        const wantedPara = drop.paraName || currentContext?.paraName || '';
        let paraObj: any = chapObj.paragraphs?.find((p: any) => sameTitle(p.para_name, wantedPara)) || chapObj.paragraphs?.[0];
        if (!paraObj) {
          paraObj = await structureService.createParagraph(projectName, parentPart, parentChapter, { para_name: 'Paragraphe 1', para_number: 1 });
        }
        const parentPara = paraObj.para_name;

        const notionName = data.notion_name || data.content || 'Nouvelle Notion';
        const content = data.notion_content || data.previewContent || '';
        const newNotion = await structureService.createNotion(projectName, parentPart, parentChapter, parentPara, {
          notion_name: notionName,
          notion_content: mentions.contentToCreate(content),
          notion_number: (paraObj?.notions?.length || 0) + 1,
        });
        mentions.created(newNotion.notion_id, 'notion_content', content, data.notion_id);
        trackFirstNotion(parentPart, parentChapter, parentPara, notionName);
      }

      const allLinked = await mentions.linkMentions();
      const updatedStructure = await o.loadProject(true);
      o.setPendingGranule(null);
      toast.success('Importation réussie !', { id: toastId });
      if (!allLinked) toast(MENTIONS_LEFT_AS_TEXT, { icon: '⚠️' });
      setTimeout(() => o.setPulsingId(null), 1000);

      // Ouvrir la première notion importée
      const target = firstNotion as { partTitle: string; chapterTitle: string; paraName: string; notionName: string } | null;
      if (target && updatedStructure) {
        const resolved = resolveGranuleByTitles(updatedStructure, { type: 'notion', ...target }, projectName);
        if (resolved) {
          // Le granule quitté est enregistré d'abord ; en cas d'échec on y reste
          await o.openResolved(resolved, { animate: true, saveFirst: true, remountEditor: true });
        }
      }
    } catch (err: any) {
      console.error('Drop error:', err);
      o.setPendingGranule(null);
      toast.error("Échec de l'importation: " + (err.message || 'Erreur inconnue'), { id: toastId });
    }
  };

  return { importableGranules, setImportableGranules, handleDragStart, handleDropGranule };
}
