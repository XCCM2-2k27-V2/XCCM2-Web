"use client";

import React from 'react';
import { NodeViewWrapper } from '@tiptap/react';

/**
 * Vue d'une image : rend un <figure> avec légende visible.
 * Le texte alternatif (alt) est conservé pour l'accessibilité et l'export.
 */
export const ImageBlockView = (props: any) => {
    const { node, selected } = props;
    const attrs = node?.attrs || {};
    const { src, alt, title, style, width, caption } = attrs;

    if (!src) return null;

    return (
        <NodeViewWrapper
            as="figure"
            className={`image-block ${selected ? 'is-selected' : ''}`}
            data-type="image"
        >
            <img
                src={src}
                alt={alt || ''}
                title={title || undefined}
                style={style || undefined}
                width={width || undefined}
                draggable={false}
            />
            {caption ? <figcaption>{caption}</figcaption> : null}
        </NodeViewWrapper>
    );
};
