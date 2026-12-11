/** Commandes de mise en forme de la barre d'outils, appliquées à l'éditeur TipTap. */
export function applyFormatCommand(editor: any, cmd: string) {
  if (!editor) return;
  const chain = editor.chain().focus();

  if (cmd.startsWith('color:')) {
    chain.setColor(cmd.split(':')[1]).run();
    return;
  }
  // Police et taille : appliquées à la sélection (focus() la restaure après le clic sur la liste)
  if (cmd.startsWith('font:')) {
    chain.setFontFamily(cmd.slice('font:'.length)).run();
    return;
  }
  if (cmd.startsWith('size:')) {
    chain.setFontSize(cmd.slice('size:'.length)).run();
    return;
  }

  switch (cmd) {
    case 'bold': chain.toggleBold().run(); break;
    case 'italic': chain.toggleItalic().run(); break;
    case 'underline': chain.toggleUnderline().run(); break;
    case 'strikethrough': chain.toggleStrike().run(); break;
    case 'justifyLeft': chain.setTextAlign('left').run(); break;
    case 'justifyCenter': chain.setTextAlign('center').run(); break;
    case 'justifyRight': chain.setTextAlign('right').run(); break;
    case 'justifyFull': chain.setTextAlign('justify').run(); break;
    case 'indent': chain.indent().run(); break;
    case 'outdent': chain.outdent().run(); break;
    case 'insertUnorderedList': chain.toggleBulletList().run(); break;
    case 'insertOrderedList': chain.toggleOrderedList().run(); break;
    case 'undo': chain.undo().run(); break;
    case 'redo': chain.redo().run(); break;
    default: console.warn('Unknown command:', cmd);
  }
}

/** L'éditeur peut-il annuler / rétablir une frappe ? (false si la commande n'existe pas) */
export function editorCan(editor: any, action: 'undo' | 'redo'): boolean {
  if (!editor || editor.isDestroyed) return false;
  try {
    return !!editor.can()[action]?.();
  } catch {
    return false;
  }
}

/** Ouvre le sélecteur de fichiers et insère l'image choisie (encodée en base64). */
export function pickAndInsertImage(editor: any) {
  if (!editor) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (!event.target?.result) return;
      const img = `<img src="${event.target.result}" style="max-width: 100%; height: auto; display: block; margin: 20px auto; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" />`;
      editor.chain().focus().insertContent(img).run();
    };
    reader.readAsDataURL(file);
  };
  input.click();
}

/** Texte d'invite de l'éditeur selon le granule ouvert. */
export function editorPlaceholder(contextType: string | undefined, hasStructure: boolean): string {
  if (!contextType) return 'Sélectionnez ou créez une notion pour commencer...';
  if (!hasStructure) return 'Créez votre première partie avec le bouton + dans la barre latérale';
  switch (contextType) {
    case 'notion': return 'Commencez à écrire... Tapez / pour des commandes rapides';
    case 'chapter': return "Rédigez l'introduction de ce chapitre...";
    case 'paragraph': return "Rédigez l'introduction de ce paragraphe...";
    case 'part': return "Rédigez l'introduction de cette partie...";
    default: return 'Sélectionnez un élément pour éditer';
  }
}
