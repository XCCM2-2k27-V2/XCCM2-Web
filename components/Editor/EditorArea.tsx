"use client";

import { AlignLeft, AlignCenter, AlignRight, Trash2, X, Command, Table2, Plus, Minus, Rows3, Columns3, Merge, SplitSquareHorizontal, Heading } from 'lucide-react';
import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { SlashMenu } from './SlashMenu';
import { FloatingToolbar, AI_DISABLED_NON_TEXT, type AIStyle } from './FloatingToolbar';
import { isPlainTextSelection } from '@/lib/editorContentUtils';
import { TextSelection } from '@tiptap/pm/state';
import { AIPreview } from './AIPreview';
import { chatbotService } from '@/services/chatbotService';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import TiptapEditor, { type ContentChangeMeta } from './TiptapEditor';
import { uploadMediaFile, type MediaKind } from '@/services/mediaService';
import { SocraticHighlight } from '@/extensions/SocraticExtension';
import { isSelectedRowHeader } from '@/extensions/TableSemantics';
import { AlertCircle, RefreshCcw } from 'lucide-react';

interface EditorAreaProps {
  content: string;
  textFormat: {
    font: string;
    fontSize: string;
    color?: string;
  };
  onChange: (content: string, meta?: ContentChangeMeta) => void;
  onEditorReady?: (editor: any) => void;
  onDrop: (content: any, targetType?: string, targetId?: string, targetParentId?: string | null) => void;
  editorRef: React.RefObject<HTMLDivElement | null>;
  placeholder?: string;
  isImporting?: boolean;
  readOnly?: boolean;
  // Nouvelles props pour les commandes structurelles
  onAddPart?: () => void;
  onAddChapter?: () => void;
  onAddParagraph?: () => void;
  onAddNotion?: () => void;
  onRefNotion?: () => void;
  onOpenChat?: () => void;
  onSave?: () => void;
  collaboration?: {
    provider: any;
    documentId: string;
    username: string;
    colors: string[];
    userColor: string;
    yDoc?: any;
  };
  socraticFeedback?: SocraticHighlight[];
  onSocraticHighlightClick?: (id: string, event: Event) => void;
  currentContext?: any; // ✅ Added to detect type
  saveError?: string | null;
  onRetrySave?: () => void;
}

const EditorArea: React.FC<EditorAreaProps> = ({
  content,
  textFormat,
  onChange,
  onDrop,
  editorRef,
  placeholder = "Sélectionnez une notion pour commencer à éditer...",
  isImporting = false,
  readOnly = false,
  onAddPart,
  onAddChapter,
  onAddParagraph,
  onAddNotion,
  onRefNotion,
  onOpenChat,
  onSave,
  onEditorReady,
  collaboration,
  socraticFeedback = [],
  onSocraticHighlightClick,
  currentContext,
  saveError,
  onRetrySave,
}) => {
  const isInitialLoad = useRef(true);
  const [internalPlaceholder, setInternalPlaceholder] = useState(placeholder);

  // États pour la gestion des images
  const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState({ top: 0, left: 0 });
  const [imageAlt, setImageAlt] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const selectedImagePos = useRef<number>(-1);

  // États pour la barre contextuelle des tableaux
  const [isInTable, setIsInTable] = useState(false);
  const [isTableToolbarHidden, setIsTableToolbarHidden] = useState(false);
  const [tableToolbarPosition, setTableToolbarPosition] = useState({ top: 0, left: 0 });

  // --- États Slash Menu (/) ---
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [slashMenuPosition, setSlashMenuPosition] = useState({ top: 0, left: 0 });
  const [slashFilter, setSlashFilter] = useState("");
  const slashTriggerIndex = useRef<number>(-1);

  // --- États Floating Toolbar ---
  const [showFloatingToolbar, setShowFloatingToolbar] = useState(false);
  const [floatingToolbarPosition, setFloatingToolbarPosition] = useState({ top: 0, left: 0 });
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false
  });

  // Instance de l'éditeur Tiptap pour les commandes externes
  const [tiptapInstance, setTiptapInstance] = useState<any>(null);
  // --- Reformulation IA sur la sélection ---
  const [aiPreview, setAiPreview] = useState<null | {
    from: number; to: number; original: string; proposed: string; style: AIStyle;
  }>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const canUseAI = !readOnly && currentContext?.type === 'notion';
  // Incrémenté après chaque commande de tableau : force le recalcul de l'état
  // des boutons (en-tête actif, fusion/scission possibles) sans attendre un
  // déplacement du curseur.
  const [tableToolbarVersion, setTableToolbarVersion] = useState(0);

  useEffect(() => {
    setInternalPlaceholder(placeholder);
  }, [placeholder]);

  const requestAI = async (style: AIStyle, from: number, to: number, original: string) => {
    setAiBusy(true);
    try {
      const { rephrased_content } = await chatbotService.rephraseNotion(
        currentContext.projectName,
        currentContext.partTitle,
        currentContext.chapterTitle,
        currentContext.paraName,
        currentContext.notionName,
        style,
        original
      );
      setAiPreview({ from, to, original, proposed: (rephrased_content || '').trim(), style });
    } catch (e: any) {
      toast.error(e?.message || "La reformulation a échoué");
    } finally {
      setAiBusy(false);
    }
  };

  const handleAIAction = async (style: AIStyle) => {
    if (!tiptapInstance || !canUseAI || aiBusy) return;
    // Le remplacement se fait en texte brut : formules, images, quiz seraient effacés
    if (!isPlainTextSelection(tiptapInstance.state)) {
      toast.error(AI_DISABLED_NON_TEXT);
      return;
    }
    const { from, to } = tiptapInstance.state.selection;
    const original = tiptapInstance.state.doc.textBetween(from, to, ' ');
    if (!original.trim()) return;
    await requestAI(style, from, to, original);
  };

  // « Une autre proposition » : même sélection, même action
  const retryAI = () => {
    if (!aiPreview || aiBusy) return;
    const { style, from, to, original } = aiPreview;
    void requestAI(style, from, to, original);
  };

  const acceptAI = () => {
    if (!aiPreview || !tiptapInstance) return;
    const { from, to, original, proposed } = aiPreview;
    // en collaboratif, le texte peut avoir bougé pendant l'appel : on revérifie,
    // y compris qu'aucune formule, image ou quiz n'a été inséré dans la plage entre-temps
    const sel = TextSelection.create(tiptapInstance.state.doc, from, to);
    if (
      tiptapInstance.state.doc.textBetween(from, to, ' ') !== original ||
      !isPlainTextSelection({ doc: tiptapInstance.state.doc, selection: sel })
    ) {
      toast.error("Le texte a changé pendant la reformulation : remplacement annulé.");
      setAiPreview(null);
      return;
    }
    // nœud texte : la réponse du modèle n'est jamais interprétée comme du HTML
    tiptapInstance.chain().focus().insertContentAt({ from, to }, { type: 'text', text: proposed }).run();
    handleTiptapUpdate(tiptapInstance.getHTML());
    setAiPreview(null);
  };
  // La barre tableau se réinitialise quand on quitte le tableau : elle
  // réapparaît à la prochaine entrée, même si l'utilisateur l'avait fermée.
  useEffect(() => {
    if (!isInTable) setIsTableToolbarHidden(false);
  }, [isInTable]);

  // Tiptap gère sa propre synchronisation via onUpdate, 
  // on n'a plus besoin du useEffect qui injecte innerHTML

  // Tiptap gère désormais la sélection via handleSelectionUpdate

  // Gestionnaire de copier-coller pour les images
  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        e.preventDefault();
        const blob = items[i].getAsFile();
        if (!blob) continue;

        const reader = new FileReader();
        reader.onload = (event) => {
          if (event.target?.result) {
            const img = `<img src="${event.target.result}" style="max-width: 100%; height: auto; display: block; margin: 0 auto;" />`;
            tiptapInstance?.chain().focus().insertContent(img).run();
            handleTiptapUpdate(tiptapInstance?.getHTML() || '');
          }
        };
        reader.readAsDataURL(blob);
        return; // On arrête après avoir traité une image
      }
    }
  };

  // Tiptap gère désormais la sélection et le focus

  // Mise à jour de la taille de l'image sélectionnée
  const updateImageSize = (size: string) => {
    if (selectedImage && tiptapInstance) {
      // On passe par Tiptap pour la mise à jour des attributs, ce qui déclenchera handleSelectionUpdate
      const currentStyle = selectedImage.getAttribute('style') || '';
      // On remplace ou ajoute width
      let newStyle = currentStyle.replace(/width:[^;]+;?/, '').trim();
      newStyle += ` width: ${size}; height: auto;`;

      tiptapInstance.chain().focus().updateAttributes('image', { style: newStyle }).run();
      handleTiptapUpdate(tiptapInstance.getHTML());
    }
  };

  // Mise à jour de l'alignement de l'image
  const updateImageAlign = (align: 'left' | 'center' | 'right') => {
    if (selectedImage && tiptapInstance) {
      const currentStyle = selectedImage.getAttribute('style') || '';
      let newStyle = currentStyle
        .replace(/display:[^;]+;?/, '')
        .replace(/margin:[^;]+;?/, '')
        .replace(/float:[^;]+;?/, '')
        .trim();

      if (align === 'center') {
        newStyle += ' display: block; margin: 0 auto; float: none;';
      } else if (align === 'left') {
        newStyle += ' display: block; float: left; margin: 0 1rem 1rem 0;';
      } else if (align === 'right') {
        newStyle += ' display: block; float: right; margin: 0 0 1rem 1rem;';
      }

      tiptapInstance.chain().focus().updateAttributes('image', { style: newStyle }).run();
      handleTiptapUpdate(tiptapInstance.getHTML());
    }
  };

  // Met à jour un attribut de l'image sélectionnée (alt, légende)
  const updateImageAttribute = (key: 'alt' | 'caption', value: string) => {
    if (!tiptapInstance) return;
    const pos = selectedImagePos.current;
    const node = pos >= 0 ? tiptapInstance.state.doc.nodeAt(pos) : null;
    if (!node || node.type.name !== 'image') return;

    const nextValue = value.trim() ? value : null;
    if ((node.attrs[key] || null) === nextValue) return;

    tiptapInstance.view.dispatch(
      tiptapInstance.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        [key]: nextValue,
      })
    );
    handleTiptapUpdate(tiptapInstance.getHTML());
  };

  // Suppression de l'image
  const deleteSelectedImage = () => {
    if (selectedImage) {
      // Supprimer via Tiptap si possible
      if (tiptapInstance) {
        tiptapInstance.commands.deleteSelection();
      } else {
        selectedImage.remove();
      }
      setSelectedImage(null);
      handleTiptapUpdate(tiptapInstance?.getHTML() || '');
    }
  };

  // Tiptap gère désormais les changements via handleTiptapUpdate

  // Exécute une commande de tableau puis synchronise le contenu
  const applyTableCommand = (command: string) => {
    if (!tiptapInstance) return;
    const chain = (tiptapInstance as any).chain().focus();
    if (typeof chain[command] !== 'function') return;
    chain[command]().run();
    setTableToolbarVersion((version) => version + 1);
    handleTiptapUpdate(tiptapInstance.getHTML());
  };

  const selectedRowIsHeader = useMemo(
    () => (tiptapInstance ? isSelectedRowHeader(tiptapInstance.state) : false),
    [tiptapInstance, tableToolbarVersion]
  );
  const canMergeCells = useMemo(
    () => (tiptapInstance ? tiptapInstance.can().mergeCells() : false),
    [tiptapInstance, tableToolbarVersion]
  );
  const canSplitCell = useMemo(
    () => (tiptapInstance ? tiptapInstance.can().splitCell() : false),
    [tiptapInstance, tableToolbarVersion]
  );

  const handleSlashSelect = (command: any) => {
    if (!tiptapInstance) return;

    // Supprimer le texte '/' et le filtre via Tiptap
    const { selection } = tiptapInstance.state;
    tiptapInstance.chain()
      .focus()
      .deleteRange({ from: slashTriggerIndex.current, to: selection.from })
      .run();

    // Attendre un tick pour s'assurer que le contenu est mis à jour
    setTimeout(() => {
      // Exécuter l'action
      if (command.id === 'image') {
        onInsertImage();
      } else if (command.id === 'video') {
        onInsertMedia('video');
      } else if (command.id === 'audio') {
        onInsertMedia('audio');
      } else if (command.id === 'part' && onAddPart) {
        onAddPart();
      } else if (command.id === 'chapter' && onAddChapter) {
        onAddChapter();
      } else if (command.id === 'paragraph' && onAddParagraph) {
        onAddParagraph();
      } else if (command.id === 'notion' && onAddNotion) {
        onAddNotion();
      } else if (command.id === 'refnotion' && onRefNotion) {
        onRefNotion();
      } else if (command.id === 'chat' || command.id === 'ai') {
        onOpenChat?.();
      } else if (command.id === 'save' && onSave) {
        onSave();
      } else if (command.id === 'embed') {
        (tiptapInstance as any).chain().focus().setEmbedBlock({}).run();
      } else if (command.id === 'table') {
        (tiptapInstance as any).chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      } else if (command.id === 'note') {
        (tiptapInstance as any).chain().focus().setNoteBlock('note').run();
      } else if (command.id.startsWith('note-')) {
        (tiptapInstance as any).chain().focus().setNoteBlock(command.id.replace('note-', '')).run();
      } else if (command.id === 'capture') {
        (tiptapInstance as any).chain().focus().setCaptureZoneBlock().run();
      } else if (command.id === 'math') {
        (tiptapInstance as any).chain().focus().setMathBlock().run();
      } else if (command.id === 'quiz') {
        (tiptapInstance as any).chain().focus().setQuizBlock().run();
      } else if (command.id === 'hint') {
        (tiptapInstance as any).chain().focus().setDiscoveryHint().run();
      } else if (command.id === 'code') {
        (tiptapInstance as any).chain().focus().setCoderunnerBlock().run();
      } else if (command.id === 'diagram') {
        (tiptapInstance as any).chain().focus().setDiagramBlock().run();
      } else if (command.id === 'h1') {
        tiptapInstance.chain().focus().toggleHeading({ level: 1 }).run();
      } else if (command.id === 'h2') {
        tiptapInstance.chain().focus().toggleHeading({ level: 2 }).run();
      } else if (command.id === 'ul') {
        tiptapInstance.chain().focus().toggleBulletList().run();
      } else if (command.id === 'ol') {
        tiptapInstance.chain().focus().toggleOrderedList().run();
      } else {
        command.action?.();
      }

      setShowSlashMenu(false);
      tiptapInstance?.commands.focus();
    }, 10);

    setShowSlashMenu(false);
    tiptapInstance?.commands.focus();
    handleTiptapUpdate(tiptapInstance?.getHTML() || '');
  };

  const onInsertImage = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          if (event.target?.result && tiptapInstance) {
            const insertPos = tiptapInstance.state.selection.from;
            tiptapInstance
              .chain()
              .focus()
              .setImage({ src: event.target.result as string, alt: '' })
              .run();

            // Sélectionne l'image insérée pour ouvrir la barre (alt + légende)
            try {
              tiptapInstance.commands.setNodeSelection(insertPos);
            } catch {
              /* position indisponible : l'utilisateur pourra recliquer sur l'image */
            }

            handleTiptapUpdate(tiptapInstance.getHTML());
          }
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  // Insertion d'une vidéo ou d'un audio : upload puis bloc média
  const onInsertMedia = (kind: MediaKind) => {
    if (!tiptapInstance) return;

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = kind === 'video' ? 'video/mp4,video/webm,video/ogg,video/quicktime' : 'audio/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const loadingId = toast.loading(kind === 'video' ? 'Envoi de la vidéo…' : "Envoi de l'audio…");
      try {
        const url = await uploadMediaFile(file, kind);
        (tiptapInstance as any).chain().focus().setMediaBlock({ src: url, mediaType: kind }).run();
        handleTiptapUpdate(tiptapInstance.getHTML());
        toast.success(kind === 'video' ? 'Vidéo ajoutée' : 'Audio ajouté');
      } catch (error: any) {
        toast.error(error?.message || "Impossible d'ajouter le média");
      } finally {
        toast.dismiss(loadingId);
      }
    };
    input.click();
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (e.dataTransfer.types.includes('application/x-toc-item')) {
      e.dataTransfer.dropEffect = 'none';
      return;
    }

    e.currentTarget.classList.add('ring-2', 'ring-[#99334C]', 'bg-gray-50');
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('ring-2', 'ring-[#99334C]', 'bg-gray-50');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('ring-2', 'ring-[#99334C]', 'bg-gray-50');

    // ✅ Bloquer explicitement les éléments de la TOC
    if (e.dataTransfer.types.includes('application/x-toc-item')) {
      toast.error("Action impossible : Les éléments de la structure (TOC) ne peuvent pas être déposés dans l'éditeur.", {
        icon: '🚫',
        duration: 3000
      });
      return;
    }

    const granuleData = e.dataTransfer.getData('granule');
    if (granuleData) {
      try {
        const granule = JSON.parse(granuleData);

        if (['part', 'chapter', 'paragraph', 'notion'].includes(granule.type)) {
          // Utiliser le contexte actuel comme cible si on drop dans l'éditeur
          const targetType = currentContext?.type;
          const targetId = currentContext?.notion?.notion_id || currentContext?.paraId || currentContext?.chapterId || currentContext?.part?.part_id;
          const targetParentId = currentContext?.paraId || currentContext?.chapterId || currentContext?.part?.part_id;

          onDrop(granule, targetType, targetId, targetParentId);
          return;
        }

        const contentToAdd = granule.content || granule.granule_content || '';

        if (tiptapInstance) {
          tiptapInstance.commands.focus();
          tiptapInstance.commands.insertContent(contentToAdd);
          handleTiptapUpdate(tiptapInstance.getHTML());
          return;
        }

        onDrop(contentToAdd);

      } catch (err) {
        console.error("Erreur lors du drop:", err);
      }
    }
  };

  // Nouvelle gestion Tiptap
  const handleTiptapUpdate = (html: string, meta?: ContentChangeMeta) => {
    onChange(html, meta);
    // Changement venu d'un autre auteur : pas de menu « / » à ouvrir ici
    if (meta?.isRemote) return;

    if (tiptapInstance) {
      const { selection } = tiptapInstance.state;
      const { $from } = selection;
      const textBefore = $from.parent.textContent.slice(0, $from.parentOffset);

      // Détection du '/'
      if (textBefore.endsWith('/')) {
        const coords = tiptapInstance.view.coordsAtPos($from.pos);
        setSlashMenuPosition({ top: coords.top, left: coords.left });
        setShowSlashMenu(true);
        setSlashFilter("");
        slashTriggerIndex.current = $from.pos - 1;
      } else if (showSlashMenu) {
        // Mise à jour du filtre
        const filterText = textBefore.slice(textBefore.lastIndexOf('/') + 1);
        if (filterText.includes(" ")) {
          setShowSlashMenu(false);
        } else {
          setSlashFilter(filterText);
        }
      }
    }
  };

  const handleSelectionUpdate = (editor: any) => {
    setTiptapInstance(editor);
    onEditorReady?.(editor);

    const { selection } = editor.state;

    // Barre contextuelle des tableaux : visible tant que le curseur est dans un tableau
    const inTable = editor.isActive('table');
    setIsInTable(inTable);
    if (inTable) {
      const tableCoords = editor.view.coordsAtPos(selection.from);
      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
      const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
      const toolbarWidth = 400;
      const toolbarHeight = 44;
      const above = tableCoords.top - toolbarHeight - 8;
      const below = tableCoords.bottom + 8;
      const top = above >= 8
        ? above
        : Math.min(Math.max(8, below), Math.max(8, viewportHeight - toolbarHeight - 8));
      const left = Math.max(8, Math.min(tableCoords.left, viewportWidth - toolbarWidth - 8));
      setTableToolbarPosition({ top, left });
    }

    // Détection de sélection d'image (NodeSelection)
    if (selection.node && selection.node.type.name === 'image') {
      const { view } = editor;
      const coords = view.coordsAtPos(selection.from);

      // Essayer de récupérer le nœud DOM pour avoir la largeur exacte pour le centrage
      const domNode = view.nodeDOM(selection.from);
      const rect = domNode instanceof HTMLElement ? domNode.getBoundingClientRect() : null;

      selectedImagePos.current = selection.from;
      setImageAlt(selection.node.attrs.alt || '');
      setImageCaption(selection.node.attrs.caption || '');
      setSelectedImage(domNode instanceof HTMLElement ? (domNode.querySelector('img') || domNode as any) : null);

      setToolbarPosition({
        top: Math.max(8, coords.top - 96),
        left: rect ? rect.left + (rect.width / 2) - 170 : coords.left - 170
      });
    } else {
      selectedImagePos.current = -1;
      setSelectedImage(null);
    }

    if (readOnly || showSlashMenu || selection.empty || (selection.node && selection.node.type.name === 'image')) {
      setShowFloatingToolbar(false);
      return;
    }

    // Calculer position via Tiptap coordsAtPos (plus stable que le DOM direct)
    const { view } = editor;
    const fromCoords = view.coordsAtPos(selection.from);
    const toCoords = view.coordsAtPos(selection.to);

    setFloatingToolbarPosition({
      top: fromCoords.top,
      left: (fromCoords.left + toCoords.left) / 2
    });
    setShowFloatingToolbar(true);

    // États des formats via Tiptap
    setActiveFormats({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      strikethrough: editor.isActive('strike')
    });
  };

  // Gestionnaire pour s'assurer qu'on peut cliquer et focuser facilement
  const handleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;

    // Si on clique sur le fond gris ou à côté du papier blanc
    // On focuse la fin du document, mais seulement si on ne clique pas sur un élément interactif
    const isInteractive = target.closest('button, a, input, [role="button"]');

    if (editorRef.current && !editorRef.current.contains(target) && !isInteractive) {
      // Un petit setTimeout aide souvent à assurer que le focus est bien pris après les évènements de clic par défaut
      setTimeout(() => {
        if (tiptapInstance) {
          tiptapInstance.commands.focus('end');
        }
      }, 0);
    }
  };

  return (
    <div
      className="flex-1 bg-gray-50 dark:bg-gray-950 p-8 overflow-y-auto cursor-text transition-colors duration-300"
      onClick={handleClick}
    >
      <div
        className="max-w-4xl mx-auto bg-white dark:bg-gray-900 shadow-sm transition-all min-h-[800px] dark:border dark:border-gray-800"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <AnimatePresence>
          {saveError && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-red-50 border-b border-red-100 px-6 py-3 flex items-center justify-between sticky top-0 z-20"
            >
              <div className="flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-red-500" />
                <p className="text-sm font-medium text-red-700">{saveError}</p>
              </div>
              <button
                onClick={onRetrySave}
                className="flex items-center gap-2 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-bold transition-colors shadow-sm"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                Réessayer
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="w-full h-full p-10" style={{ viewTransitionName: 'editor-content' }}>

            <TiptapEditor
              key={`${currentContext?.notion?.notion_id || currentContext?.paraId || currentContext?.chapterId || currentContext?.part?.part_id || 'static'}-${collaboration?.documentId || ''}`}
              content={content}
              onChange={handleTiptapUpdate}
              placeholder={internalPlaceholder}
              readOnly={readOnly}
              textFormat={textFormat}
              collaboration={collaboration}
              onSelectionChange={handleSelectionUpdate}
              onReady={(editor) => {
                setTiptapInstance(editor);
                onEditorReady?.(editor);
              }}
              socraticFeedback={socraticFeedback}
              onSocraticHighlightClick={onSocraticHighlightClick}
              className="prose prose-lg max-w-none text-black dark:text-gray-100"
            />
        </div>

        {/* Floating Toolbar Selection */}
        <FloatingToolbar
          isVisible={showFloatingToolbar}
          position={floatingToolbarPosition}
          onFormat={(cmd) => {
            if (!tiptapInstance) return;

            const chain = tiptapInstance.chain().focus();

            switch (cmd) {
              case 'bold': chain.toggleBold().run(); break;
              case 'italic': chain.toggleItalic().run(); break;
              case 'underline': chain.toggleUnderline().run(); break;
              case 'strikethrough': chain.toggleStrike().run(); break;
              default:
                if (cmd.startsWith('foreColor:')) {
                  chain.setColor(cmd.split(':')[1]).run();
                } else if (cmd.startsWith('hiliteColor:')) {
                  chain.toggleHighlight({ color: cmd.split(':')[1] }).run();
                }
                break;
            }

            handleTiptapUpdate(tiptapInstance.getHTML());
          }}
          activeFormats={activeFormats}
          onAIAction={canUseAI ? handleAIAction : undefined}
          aiBusy={aiBusy}
          aiDisabledReason={
            canUseAI && tiptapInstance && !isPlainTextSelection(tiptapInstance.state)
              ? AI_DISABLED_NON_TEXT
              : undefined
          }
        />

        {aiPreview && (
          <AIPreview
            original={aiPreview.original}
            proposed={aiPreview.proposed}
            onAccept={acceptAI}
            onReject={() => setAiPreview(null)}
            onRetry={retryAI}
            retrying={aiBusy}
          />
        )}

        {/* Barre contextuelle Tableau : compacte, fermable, avec état actif */}
        {isInTable && !readOnly && !isTableToolbarHidden && (
          <div
            role="toolbar"
            aria-label="Outils du tableau"
            className="fixed bg-white dark:bg-gray-900 shadow-xl border border-gray-200 dark:border-gray-700 rounded-lg p-1 flex items-center gap-0.5 z-50 animate-in fade-in zoom-in-95 duration-200 w-[400px]"
            style={{
              top: tableToolbarPosition.top,
              left: tableToolbarPosition.left,
            }}
            onMouseDown={(e) => e.preventDefault()}
          >
            <span className="px-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 inline-flex items-center gap-1">
              <Table2 size={14} aria-hidden="true" />
              Tableau
            </span>
            <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => applyTableCommand('addRowAfter')}
              className="relative p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-700 dark:text-gray-200"
              title="Ajouter une ligne en dessous"
              aria-label="Ajouter une ligne en dessous"
            >
              <Rows3 size={16} aria-hidden="true" />
              <Plus size={10} className="absolute bottom-0.5 right-0.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyTableCommand('addColumnAfter')}
              className="relative p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-700 dark:text-gray-200"
              title="Ajouter une colonne à droite"
              aria-label="Ajouter une colonne à droite"
            >
              <Columns3 size={16} aria-hidden="true" />
              <Plus size={10} className="absolute bottom-0.5 right-0.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyTableCommand('deleteRow')}
              className="relative p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-700 dark:text-gray-200 disabled:opacity-30 disabled:pointer-events-none"
              title="Supprimer la ligne"
              aria-label="Supprimer la ligne"
            >
              <Rows3 size={16} aria-hidden="true" />
              <Minus size={10} className="absolute bottom-0.5 right-0.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyTableCommand('deleteColumn')}
              className="relative p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-700 dark:text-gray-200 disabled:opacity-30 disabled:pointer-events-none"
              title="Supprimer la colonne"
              aria-label="Supprimer la colonne"
            >
              <Columns3 size={16} aria-hidden="true" />
              <Minus size={10} className="absolute bottom-0.5 right-0.5" aria-hidden="true" />
            </button>
            <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => applyTableCommand('mergeCells')}
              disabled={!canMergeCells}
              className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-700 dark:text-gray-200 disabled:opacity-30 disabled:pointer-events-none"
              title="Fusionner les cellules sélectionnées"
              aria-label="Fusionner les cellules sélectionnées"
            >
              <Merge size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyTableCommand('splitCell')}
              disabled={!canSplitCell}
              className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-700 dark:text-gray-200 disabled:opacity-30 disabled:pointer-events-none"
              title="Scinder la cellule"
              aria-label="Scinder la cellule"
            >
              <SplitSquareHorizontal size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => applyTableCommand('toggleHeaderRow')}
              aria-pressed={selectedRowIsHeader}
              className={`p-1.5 rounded ${selectedRowIsHeader
                ? 'bg-[#99334C]/10 text-[#99334C] dark:text-[#ff4d7d]'
                : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'}`}
              title="Activer ou désactiver l'en-tête de la ligne sélectionnée"
              aria-label="Activer ou désactiver l'en-tête de la ligne sélectionnée"
            >
              <Heading size={16} aria-hidden="true" />
            </button>
            <span className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => applyTableCommand('deleteTable')}
              className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 rounded"
              title="Supprimer le tableau"
              aria-label="Supprimer le tableau"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsTableToolbarHidden(true)}
              className="ml-auto p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded text-gray-500 dark:text-gray-400"
              title="Masquer les outils du tableau"
              aria-label="Masquer les outils du tableau"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Réouverture discrète de la barre tableau après fermeture */}
        {isInTable && !readOnly && isTableToolbarHidden && (
          <button
            type="button"
            onClick={() => setIsTableToolbarHidden(false)}
            className="fixed z-50 inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white dark:bg-gray-900 shadow-lg border border-gray-200 dark:border-gray-700 rounded-full text-[11px] font-medium text-gray-700 dark:text-gray-200 hover:border-[#99334C] hover:text-[#99334C]"
            style={{ top: tableToolbarPosition.top, left: tableToolbarPosition.left }}
            title="Afficher les outils du tableau"
            aria-label="Afficher les outils du tableau"
          >
            <Table2 size={14} aria-hidden="true" />
            Outils du tableau
          </button>
        )}

        {/* Slash Menu (/) */}
        <AnimatePresence>
          {showSlashMenu && (
            <SlashMenu
              position={slashMenuPosition}
              filter={slashFilter}
              onClose={() => setShowSlashMenu(false)}
              onSelect={handleSlashSelect}
            />
          )}
        </AnimatePresence>

        {/* Toolbar Image */}
        {selectedImage && (
          <div
            className="fixed bg-white dark:bg-gray-900 shadow-xl border border-gray-200 dark:border-gray-700 rounded-lg p-2 flex flex-col gap-2 z-50 animate-in fade-in zoom-in-95 duration-200 w-[340px]"
            style={{
              top: toolbarPosition.top,
              left: toolbarPosition.left,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex gap-2 items-center">
              <div className="flex items-center gap-1 border-r border-gray-200 pr-2">
                <button onClick={() => updateImageSize('25%')} className="p-1.5 hover:bg-gray-100 rounded text-xs font-medium text-gray-700" title="Petit">25%</button>
                <button onClick={() => updateImageSize('50%')} className="p-1.5 hover:bg-gray-100 rounded text-xs font-medium text-gray-700" title="Moyen">50%</button>
                <button onClick={() => updateImageSize('75%')} className="p-1.5 hover:bg-gray-100 rounded text-xs font-medium text-gray-700" title="Grand">75%</button>
                <button onClick={() => updateImageSize('100%')} className="p-1.5 hover:bg-gray-100 rounded text-xs font-medium text-gray-700" title="Plein">100%</button>
              </div>

              <div className="flex items-center gap-1 border-r border-gray-200 pr-2">
                <button onClick={() => updateImageAlign('left')} className="p-1.5 text-gray-700 hover:bg-gray-100 rounded" title="Aligner à gauche"><AlignLeft size={16} /></button>
                <button onClick={() => updateImageAlign('center')} className="p-1.5 text-gray-700 hover:bg-gray-100 rounded" title="Centrer"><AlignCenter size={16} /></button>
                <button onClick={() => updateImageAlign('right')} className="p-1.5 text-gray-700 hover:bg-gray-100 rounded" title="Aligner à droite"><AlignRight size={16} /></button>
              </div>

              <button onClick={deleteSelectedImage} className="p-1.5 hover:bg-red-50 text-red-600 rounded" title="Supprimer">
                <Trash2 size={16} />
              </button>
              <button onClick={() => setSelectedImage(null)} className="p-1.5 hover:bg-gray-100 text-gray-400 rounded" title="Fermer">
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400" htmlFor="image-alt">
                Texte alternatif (accessibilité)
              </label>
              <input
                id="image-alt"
                type="text"
                value={imageAlt}
                placeholder="Décrivez l'image pour les lecteurs d'écran"
                className="w-full text-xs bg-white text-gray-900 placeholder:text-gray-500 border border-gray-300 rounded px-2 py-1 caret-[#99334C] focus:outline-none focus:border-[#99334C] focus:ring-2 focus:ring-[#99334C]/15 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-400 dark:border-gray-600"
                onChange={(e) => setImageAlt(e.target.value)}
                onBlur={(e) => updateImageAttribute('alt', e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
              {!imageAlt.trim() && (
                <span className="text-[10px] text-amber-600">Une description est recommandée pour l'accessibilité.</span>
              )}
              <label className="text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mt-1" htmlFor="image-caption">
                Légende (optionnelle)
              </label>
              <input
                id="image-caption"
                type="text"
                value={imageCaption}
                placeholder="Ex. : Schéma du cycle de l'eau"
                className="w-full text-xs bg-white text-gray-900 placeholder:text-gray-500 border border-gray-300 rounded px-2 py-1 caret-[#99334C] focus:outline-none focus:border-[#99334C] focus:ring-2 focus:ring-[#99334C]/15 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-400 dark:border-gray-600"
                onChange={(e) => setImageCaption(e.target.value)}
                onBlur={(e) => updateImageAttribute('caption', e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
            </div>
          </div>
        )}
      </div>


      <style jsx global>{`
        [contenteditable]:empty:before {
          content: attr(data-placeholder);
          color: #9CA3AF;
          pointer-events: none;
          display: block; /* Important pour l'affichage */
        }
        /* Style pour la sélection */
        ::selection {
            background-color: #99334C33; /* Rouge transparent */
            color: inherit;
        }
        /* Fix pour l'affichage des listes dans le contenteditable */
        [contenteditable] ul {
            list-style-type: disc !important;
            padding-left: 1.5rem !important;
            margin-bottom: 1rem !important;
        }
        [contenteditable] ol {
            list-style-type: decimal !important;
            padding-left: 1.5rem !important;
            margin-bottom: 1rem !important;
        }
        [contenteditable] li {
            display: list-item !important;
            margin-bottom: 0.25rem !important;
        }
      `}</style>
    </div >
  );
};

export default EditorArea;