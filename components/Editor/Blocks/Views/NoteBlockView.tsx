"use client";

import React from 'react';
import { NodeViewWrapper, NodeViewContent } from '@tiptap/react';
import { X } from 'lucide-react';
import {
    NOTE_VARIANTS,
    SELECTABLE_NOTE_VARIANTS,
    getNoteVariant,
    type NoteVariant,
} from '../noteVariants';

export const NoteBlockView = (props: any) => {
    const deleteNode = () => {
        props.deleteNode();
    };

    const variant = (props.node?.attrs?.variant || 'note') as NoteVariant;
    const config = getNoteVariant(variant);

    // La variante « note » (héritage) n'est proposée que si le bloc l'utilise déjà.
    const options: NoteVariant[] = SELECTABLE_NOTE_VARIANTS.includes(variant)
        ? SELECTABLE_NOTE_VARIANTS
        : ['note', ...SELECTABLE_NOTE_VARIANTS];

    return (
        <NodeViewWrapper className={`note-block relative group ${config.className}`}>
            <div className="note-header flex items-center justify-between" contentEditable={false}>
                <div className="flex items-center gap-2">
                    <span className="note-icon">{config.icon}</span>
                    <span className="note-title">{config.title}</span>
                </div>
                <div className="flex items-center gap-1">
                    <select
                        value={variant}
                        onChange={(event) => props.updateAttributes({ variant: event.target.value })}
                        onMouseDown={(event) => event.stopPropagation()}
                        className="text-[11px] font-medium bg-white/70 border border-current/20 rounded px-1.5 py-0.5 cursor-pointer focus:outline-none"
                        title="Changer le type d'encadré"
                    >
                        {options.map((option) => (
                            <option key={option} value={option}>
                                {NOTE_VARIANTS[option].label}
                            </option>
                        ))}
                    </select>
                    <button
                        onClick={deleteNode}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-black/5 rounded-md transition-all duration-200"
                        title="Supprimer l'encadré"
                    >
                        <X size={14} />
                    </button>
                </div>
            </div>
            <NodeViewContent className="note-content" />
        </NodeViewWrapper>
    );
};
