import { useState } from 'react';
import toast from 'react-hot-toast';
import { structureService } from '@/services/structureService';
import { granuleIdsUnder, mentionSources, type GranuleType, type MentionSource } from '@/lib/notionMentions';

/** Granule de la structure, avec ses enfants, à partir de son type et de son identifiant. */
function findGranuleInStructure(structure: any[], type: string, id: string): any | null {
    for (const part of structure ?? []) {
        if (type === 'part' && part.part_id === id) return part;
        for (const chapter of part.chapters ?? []) {
            if (type === 'chapter' && chapter.chapter_id === id) return chapter;
            for (const paragraph of chapter.paragraphs ?? []) {
                if (type === 'paragraph' && paragraph.para_id === id) return paragraph;
                const notion = type === 'notion' && paragraph.notions?.find((n: any) => n.notion_id === id);
                if (notion) return notion;
            }
        }
    }
    return null;
}

export const useEditorModals = (
    projectName: string | null,
    structure: any[], // ✅ Added structure for auto-increment
    setStructure: (parts: any) => void,
    loadProject: (silent?: boolean) => Promise<any[] | null>,
    setPendingGranule?: (pending: any) => void,
    setPulsingId?: (id: string | null) => void,
    addAction?: (action: any) => void // ✅ Added for undo/redo
) => {
    const [showPartModal, setShowPartModal] = useState(false);
    const [showChapterModal, setShowChapterModal] = useState(false);
    const [showParagraphModal, setShowParagraphModal] = useState(false);
    const [showNotionModal, setShowNotionModal] = useState(false);

    const [modalContext, setModalContext] = useState<{
        partTitle?: string;
        chapterTitle?: string;
        paraName?: string;
    }>({});

    const [partFormData, setPartFormData] = useState({ title: '', number: 1 });
    const [chapterFormData, setChapterFormData] = useState({ title: '', number: 1, intro: '' });
    const [paragraphFormData, setParagraphFormData] = useState({ name: '', number: 1, intro: '' });
    const [notionFormData, setNotionFormData] = useState({ name: '', number: 1 });

    const [isCreatingPart, setIsCreatingPart] = useState(false);
    const [isCreatingChapter, setIsCreatingChapter] = useState(false);
    const [isCreatingParagraph, setIsCreatingParagraph] = useState(false);
    const [isCreatingNotion, setIsCreatingNotion] = useState(false);

    const [deleteModalConfig, setDeleteModalConfig] = useState<{
        isOpen: boolean;
        isDeleting: boolean;
        type: string;
        id: string;
        title: string;
        brokenMentions: MentionSource[];
    }>({
        isOpen: false,
        isDeleting: false,
        type: '',
        id: '',
        title: '',
        brokenMentions: []
    });

    const handleCreatePart = () => {
        // Auto-increment Part
        const maxNum = structure.reduce((max, p) => Math.max(max, p.part_number || 0), 0);
        setPartFormData({ title: '', number: maxNum + 1 });
        setShowPartModal(true);
    };

    const handleCreateChapter = (partTitle: string) => {
        const part = structure.find(p => p.part_title === partTitle);
        const maxNum = part?.chapters?.reduce((max: number, c: any) => Math.max(max, c.chapter_number || 0), 0) || 0;

        setModalContext({ partTitle });
        setChapterFormData({ title: '', number: maxNum + 1, intro: '' });
        setShowChapterModal(true);
    };

    const handleCreateParagraph = (partTitle: string, chapterTitle: string) => {
        const part = structure.find(p => p.part_title === partTitle);
        const chapter = part?.chapters?.find((c: any) => c.chapter_title === chapterTitle);
        const maxNum = chapter?.paragraphs?.reduce((max: number, p: any) => Math.max(max, p.para_number || 0), 0) || 0;

        setModalContext({ partTitle, chapterTitle });
        setParagraphFormData({ name: '', number: maxNum + 1, intro: '' });
        setShowParagraphModal(true);
    };

    const handleCreateNotion = (partTitle: string, chapterTitle: string, paraName: string) => {
        const part = structure.find(p => p.part_title === partTitle);
        const chapter = part?.chapters?.find((c: any) => c.chapter_title === chapterTitle);
        const para = chapter?.paragraphs?.find((p: any) => p.para_name === paraName);
        const maxNum = para?.notions?.reduce((max: number, n: any) => Math.max(max, n.notion_number || 0), 0) || 0;

        setModalContext({ partTitle, chapterTitle, paraName });
        setNotionFormData({ name: '', number: maxNum + 1 });
        setShowNotionModal(true);
    };

    const confirmCreatePart = async () => {
        if (!projectName || partFormData.title.trim().length < 3) return;
        try {
            setIsCreatingPart(true);
            setPendingGranule?.({ type: 'part', content: partFormData.title });
            const newPart = await structureService.createPart(projectName, {
                part_title: partFormData.title,
                part_number: partFormData.number
            });
            toast.success("Partie créée");
            setShowPartModal(false);
            await loadProject(true);
            setPendingGranule?.(null);
            setPulsingId?.(newPart.part_id);

            // ✅ Track history
            addAction?.({
                type: 'create',
                description: `Créer partie "${partFormData.title}"`,
                undo: async () => {
                    await structureService.deletePart(projectName, partFormData.title);
                    await loadProject(true);
                },
                redo: async () => {
                    await structureService.createPart(projectName, {
                        part_title: partFormData.title,
                        part_number: partFormData.number
                    });
                    await loadProject(true);
                }
            });

            setTimeout(() => setPulsingId?.(null), 3000);
        } catch (err: any) {
            setPendingGranule?.(null);
            toast.error("Impossible de créer la partie");
        } finally {
            setIsCreatingPart(false);
        }
    };

    const confirmCreateChapter = async () => {
        if (!projectName || !modalContext.partTitle || chapterFormData.title.trim().length < 3) return;
        try {
            setIsCreatingChapter(true);
            setPendingGranule?.({ type: 'chapter', content: chapterFormData.title });
            const newChapter = await structureService.createChapter(projectName, modalContext.partTitle, {
                chapter_title: chapterFormData.title,
                chapter_number: chapterFormData.number,
                ...(chapterFormData.intro ? { chapter_intro: chapterFormData.intro } : {})
            });
            toast.success("Chapitre créé");
            setShowChapterModal(false);
            await loadProject(true);
            setPendingGranule?.(null);
            setPulsingId?.(newChapter.chapter_id);

            // ✅ Track history
            if (modalContext.partTitle) {
                const pTitle = modalContext.partTitle;
                const cTitle = chapterFormData.title;
                const cNum = chapterFormData.number;
                addAction?.({
                    type: 'create',
                    description: `Créer chapitre "${cTitle}" dans "${pTitle}"`,
                    undo: async () => {
                        await structureService.deleteChapter(projectName, pTitle, cTitle);
                        await loadProject(true);
                    },
                    redo: async () => {
                        await structureService.createChapter(projectName, pTitle, {
                            chapter_title: cTitle,
                            chapter_number: cNum
                        });
                        await loadProject(true);
                    }
                });
            }

            setTimeout(() => setPulsingId?.(null), 3000);
        } catch (err: any) {
            setPendingGranule?.(null);
            toast.error("Impossible de créer le chapitre");
        } finally {
            setIsCreatingChapter(false);
        }
    };

    const confirmCreateParagraph = async () => {
        if (!projectName || !modalContext.partTitle || !modalContext.chapterTitle || paragraphFormData.name.trim().length < 3) return;
        try {
            setIsCreatingParagraph(true);
            setPendingGranule?.({ type: 'paragraph', content: paragraphFormData.name });
            const newPara = await structureService.createParagraph(projectName, modalContext.partTitle, modalContext.chapterTitle, {
                para_name: paragraphFormData.name,
                para_number: paragraphFormData.number,
                ...(paragraphFormData.intro ? { para_intro: paragraphFormData.intro } : {})
            });
            toast.success("Paragraphe créé");
            setShowParagraphModal(false);
            await loadProject(true);
            setPendingGranule?.(null);
            setPulsingId?.(newPara.para_id);

            // ✅ Track history
            if (modalContext.partTitle && modalContext.chapterTitle) {
                const pTitle = modalContext.partTitle;
                const cTitle = modalContext.chapterTitle;
                const paName = paragraphFormData.name;
                const paNum = paragraphFormData.number;
                addAction?.({
                    type: 'create',
                    description: `Créer paragraphe "${paName}"`,
                    undo: async () => {
                        await structureService.deleteParagraph(projectName, pTitle, cTitle, paName);
                        await loadProject(true);
                    },
                    redo: async () => {
                        await structureService.createParagraph(projectName, pTitle, cTitle, {
                            para_name: paName,
                            para_number: paNum
                        });
                        await loadProject(true);
                    }
                });
            }

            setTimeout(() => setPulsingId?.(null), 3000);
        } catch (err: any) {
            setPendingGranule?.(null);
            toast.error("Impossible de créer le paragraphe");
        } finally {
            setIsCreatingParagraph(false);
        }
    };

    const confirmCreateNotion = async () => {
        if (!projectName || !modalContext.partTitle || !modalContext.chapterTitle || !modalContext.paraName || notionFormData.name.trim().length < 3) return;
        try {
            setIsCreatingNotion(true);
            setPendingGranule?.({ type: 'notion', content: notionFormData.name });
            const newNotion = await structureService.createNotion(projectName, modalContext.partTitle, modalContext.chapterTitle, modalContext.paraName, {
                notion_name: notionFormData.name,
                notion_content: '',
                notion_number: notionFormData.number
            });
            toast.success("Notion créée");
            setShowNotionModal(false);
            await loadProject(true);
            setPendingGranule?.(null);
            setPulsingId?.(newNotion.notion_id);

            // ✅ Track history
            if (modalContext.partTitle && modalContext.chapterTitle && modalContext.paraName) {
                const pTitle = modalContext.partTitle;
                const cTitle = modalContext.chapterTitle;
                const paName = modalContext.paraName;
                const nName = notionFormData.name;
                const nNum = notionFormData.number;
                addAction?.({
                    type: 'create',
                    description: `Créer notion "${nName}"`,
                    undo: async () => {
                        await structureService.deleteNotion(projectName, pTitle, cTitle, paName, nName);
                        await loadProject(true);
                    },
                    redo: async () => {
                        await structureService.createNotion(projectName, pTitle, cTitle, paName, {
                            notion_name: nName,
                            notion_content: '',
                            notion_number: nNum
                        });
                        await loadProject(true);
                    }
                });
            }

            setTimeout(() => setPulsingId?.(null), 3000);
        } catch (err: any) {
            setPendingGranule?.(null);
            toast.error("Impossible de créer la notion");
        } finally {
            setIsCreatingNotion(false);
        }
    };

    const handleDelete = (type: string, id: string, title: string) => {
        setDeleteModalConfig({
            isOpen: true,
            isDeleting: false,
            type,
            id,
            title,
            // Prévenir avant de supprimer : textes dont des mentions vont être rompues
            brokenMentions: mentionSources(structure, granuleIdsUnder(structure, type, id))
        });
    };

    const confirmDelete = async (currentStructure: any[]) => {
        if (!projectName || !deleteModalConfig.id) return;
        try {
            setDeleteModalConfig(prev => ({ ...prev, isDeleting: true }));
            const { type, id, title } = deleteModalConfig;

            // ✅ Backup data for undo : l'élément avec ses enfants et ses identifiants
            const backupData = findGranuleInStructure(currentStructure, type, id);

            // ✅ UUID-based delete — immunisé aux renommages
            await structureService.deleteGranuleById(projectName, id);

            toast.success("Supprimé avec succès");
            setDeleteModalConfig(prev => ({ ...prev, isOpen: false }));
            const reloaded = loadProject(true);

            // ✅ Track history for delete : avant la fin du rechargement, pour que Ctrl+Z
            // agisse dès que la suppression est annoncée
            if (backupData) {
                addAction?.({
                    type: 'delete',
                    description: `Supprimer ${type} "${title}"`,
                    // Restauration à l'identique (identifiants, enfants, position) :
                    // les mentions qui visaient l'élément redeviennent valides.
                    undo: async () => {
                        try {
                            await structureService.restoreGranuleById(projectName, type as GranuleType, backupData);
                        } catch (err) {
                            toast.error(err instanceof Error ? err.message : "Échec de l'annulation");
                            throw err;
                        }
                        // Relire en dernier : le rechargement de la suppression peut être encore en cours
                        await reloaded;
                        await loadProject(true);
                    },
                    redo: async () => {
                        await structureService.deleteGranuleById(projectName, id);
                        await loadProject(true);
                    }
                });
            }
            await reloaded;

        } catch (err: any) {
            toast.error("Échec de la suppression");
        } finally {
            setDeleteModalConfig(prev => ({ ...prev, isDeleting: false }));
        }
    };

    return {
        showPartModal, setShowPartModal,
        showChapterModal, setShowChapterModal,
        showParagraphModal, setShowParagraphModal,
        showNotionModal, setShowNotionModal,
        modalContext, setModalContext,
        partFormData, setPartFormData,
        chapterFormData, setChapterFormData,
        paragraphFormData, setParagraphFormData,
        notionFormData, setNotionFormData,
        isCreatingPart, isCreatingChapter, isCreatingParagraph, isCreatingNotion,
        deleteModalConfig, setDeleteModalConfig,
        handleCreatePart, handleCreateChapter, handleCreateParagraph, handleCreateNotion,
        confirmCreatePart, confirmCreateChapter, confirmCreateParagraph, confirmCreateNotion,
        handleDelete, confirmDelete
    };
};
