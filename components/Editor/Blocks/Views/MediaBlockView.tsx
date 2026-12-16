"use client";

import React from 'react';
import { NodeViewWrapper } from '@tiptap/react';
import { X, Video, AudioLines } from 'lucide-react';

/**
 * Vue du bloc média : lecteur vidéo ou audio + légende éditable.
 */
export const MediaBlockView = (props: any) => {
    const { node, selected, updateAttributes, deleteNode } = props;
    const attrs = node?.attrs || {};
    const isAudio = attrs.mediaType === 'audio';

    if (!attrs.src) return null;

    return (
        <NodeViewWrapper
            as="figure"
            className={`media-block media-block--${isAudio ? 'audio' : 'video'} ${selected ? 'is-selected' : ''}`}
            data-type="media-block"
            contentEditable={false}
        >
            <div className="media-block-header">
                <span className="media-block-label">
                    {isAudio ? <AudioLines size={14} /> : <Video size={14} />}
                    {isAudio ? 'Audio' : 'Vidéo'}
                </span>
                <button
                    type="button"
                    onClick={deleteNode}
                    className="media-block-delete"
                    title="Supprimer le média"
                >
                    <X size={14} />
                </button>
            </div>

            {isAudio ? (
                <audio src={attrs.src} controls preload="metadata" className="media-block-audio" />
            ) : (
                <video
                    src={attrs.src}
                    poster={attrs.poster || undefined}
                    controls
                    preload="metadata"
                    className="media-block-video"
                />
            )}

            <input
                type="text"
                className="media-block-caption"
                defaultValue={attrs.caption || ''}
                placeholder="Légende du média (optionnelle)"
                onBlur={(event) => updateAttributes({ caption: event.target.value.trim() || null })}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        (event.target as HTMLInputElement).blur();
                    }
                }}
            />
        </NodeViewWrapper>
    );
};
