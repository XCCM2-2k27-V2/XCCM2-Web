import { NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import React, { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

/** Taille maximale d'une image insérée (encodée dans le document). */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Lit un fichier image en data URL. */
function readImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

/** Première image d'un presse-papiers ou d'un glisser-déposer. */
export function firstImageFile(files: FileList | File[] | null | undefined): File | null {
    if (!files) return null;
    return Array.from(files).find((f) => f.type.startsWith('image/')) ?? null;
}

/**
 * Zone de capture : on y colle (Ctrl+V), glisse ou choisit une image,
 * qui remplace la zone dans le document.
 */
export const CaptureZoneBlockView: React.FC<NodeViewProps> = ({ editor, node, getPos, deleteNode }) => {
    const inputRef = useRef<HTMLInputElement>(null);
    const [isOver, setIsOver] = useState(false);

    const insertImage = async (file: File | null) => {
        if (!file) {
            toast.error('Ce n’est pas une image.');
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            toast.error('Image trop lourde (5 Mo maximum).');
            return;
        }
        const src = await readImage(file);
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        if (typeof pos !== 'number') return;
        editor.chain().focus()
            .insertContentAt({ from: pos, to: pos + node.nodeSize }, { type: 'image', attrs: { src, alt: file.name } })
            .run();
    };

    return (
        <NodeViewWrapper className="capture-zone-block-wrapper my-6" contentEditable={false}>
            <div
                role="button"
                tabIndex={0}
                aria-label="Zone de capture : cliquez, collez ou glissez une image"
                onClick={() => editor.isEditable && inputRef.current?.click()}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); }
                }}
                onPaste={(e) => {
                    const file = firstImageFile(e.clipboardData?.files);
                    if (!file) return;
                    e.preventDefault();
                    e.stopPropagation();
                    insertImage(file);
                }}
                onDragOver={(e) => {
                    if (!e.dataTransfer?.types.includes('Files')) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setIsOver(true);
                }}
                onDragLeave={() => setIsOver(false)}
                onDrop={(e) => {
                    const file = firstImageFile(e.dataTransfer?.files);
                    setIsOver(false);
                    if (!file) return;
                    e.preventDefault();
                    e.stopPropagation();
                    insertImage(file);
                }}
                className={`relative group capture-zone-block rounded-xl border-2 border-dashed transition-all p-8 text-center cursor-pointer outline-none focus:ring-2 focus:ring-[#99334C]/40 ${isOver ? 'border-[#99334C] bg-[#fdf2f4]' : 'border-gray-200 bg-gray-50 hover:border-[#99334C] hover:bg-[#fdf2f4]'}`}
            >
                <button
                    onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); deleteNode(); }}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded bg-white/90 text-gray-400 hover:text-red-500 hover:bg-red-50 shadow-sm"
                    title="Supprimer la zone de capture"
                >
                    <Trash2 size={13} />
                </button>
                <div className="flex flex-col items-center gap-2 pointer-events-none select-none">
                    <Camera size={28} className={isOver ? 'text-[#99334C]' : 'text-gray-300'} />
                    <span className="text-sm font-semibold text-gray-400">Zone de capture</span>
                    <span className="text-xs text-gray-400">Cliquez pour choisir une image, collez-la (Ctrl+V) ou glissez-la ici</span>
                </div>
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    // Le clic programmé remonterait jusqu'à la zone et rouvrirait le sélecteur
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                        insertImage(firstImageFile(e.target.files));
                        e.target.value = '';
                    }}
                />
            </div>
        </NodeViewWrapper>
    );
};
