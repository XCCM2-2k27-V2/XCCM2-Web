"use client";

import React, { useState } from 'react';
import { NodeViewWrapper } from '@tiptap/react';
import { X, Globe, Pencil, Check, Link2 } from 'lucide-react';
import { resolveEmbedUrl, EMBED_PROVIDER_LABELS } from '../embedProviders';

/**
 * Vue du bloc « contenu externe ».
 * Tant qu'aucune URL valide n'est fournie, un formulaire de saisie est affiché.
 */
export const EmbedBlockView = (props: any) => {
    const { node, selected, updateAttributes, deleteNode } = props;
    const attrs = node?.attrs || {};

    const [editing, setEditing] = useState(!attrs.embedUrl);
    const [url, setUrl] = useState(attrs.url || '');
    const [error, setError] = useState<string | null>(null);

    const submit = () => {
        const resolution = resolveEmbedUrl(url);
        if (!resolution.ok) {
            setError(resolution.error);
            return;
        }

        setError(null);
        updateAttributes({
            url: url.trim(),
            provider: resolution.value.provider,
            embedUrl: resolution.value.embedUrl,
            aspectRatio: resolution.value.aspectRatio,
            title: resolution.value.title,
        });
        setEditing(false);
    };

    const startEditing = () => {
        setUrl(attrs.url || '');
        setError(null);
        setEditing(true);
    };

    return (
        <NodeViewWrapper
            as="figure"
            className={`embed-block ${selected ? 'is-selected' : ''}`}
            data-type="embed-block"
            contentEditable={false}
        >
            <div className="embed-block-header">
                <span className="embed-block-label">
                    <Globe size={14} />
                    {attrs.provider ? `Contenu externe · ${EMBED_PROVIDER_LABELS[attrs.provider as keyof typeof EMBED_PROVIDER_LABELS] || attrs.provider}` : 'Contenu externe'}
                </span>
                <div className="embed-block-actions">
                    {attrs.embedUrl && !editing && (
                        <button type="button" onClick={startEditing} title="Changer le lien">
                            <Pencil size={14} />
                        </button>
                    )}
                    <button type="button" onClick={deleteNode} title="Supprimer le contenu externe">
                        <X size={14} />
                    </button>
                </div>
            </div>

            {editing ? (
                <div className="embed-block-form">
                    <div className="embed-block-input-row">
                        <Link2 size={14} className="shrink-0 text-gray-400" />
                        <input
                            type="url"
                            value={url}
                            autoFocus
                            placeholder="https://www.youtube.com/watch?v=… (YouTube, Vimeo, Dailymotion, Loom, Google Slides)"
                            className="embed-block-input"
                            onChange={(event) => setUrl(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    submit();
                                }
                                if (event.key === 'Escape') {
                                    if (attrs.embedUrl) setEditing(false);
                                }
                            }}
                        />
                        <button type="button" className="embed-block-submit" onClick={submit} title="Intégrer">
                            <Check size={14} />
                        </button>
                    </div>
                    {error && <p className="embed-block-error">{error}</p>}
                </div>
            ) : (
                <div className="embed-frame" style={{ aspectRatio: attrs.aspectRatio || '16 / 9' }}>
                    <iframe
                        src={attrs.embedUrl}
                        title={attrs.title || 'Contenu externe'}
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                    />
                </div>
            )}

            <input
                type="text"
                className="embed-block-caption"
                defaultValue={attrs.caption || ''}
                placeholder="Légende du contenu externe (optionnelle)"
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
