import { NodeViewWrapper, NodeViewProps } from '@tiptap/react';
import React, { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Play, RotateCcw, Code, ChevronRight, Trash2 } from 'lucide-react';
import { previewDocument, runCode, type RunnableLanguage } from '../codeRunner';

export const CodeRunnerBlockView: React.FC<NodeViewProps> = (props) => {
    const { node, updateAttributes, deleteNode } = props;
    const { code, language, output } = node.attrs as { code: string; language: RunnableLanguage; output: string };
    const [isRunning, setIsRunning] = useState(false);
    const [failed, setFailed] = useState(false);
    /** Aperçu HTML / CSS affiché après « Exécuter » (non enregistré dans le cours). */
    const [preview, setPreview] = useState<string | null>(null);

    const handleRun = async () => {
        setIsRunning(true);
        try {
            const result = await runCode(language, code || '');
            setFailed(!result.ok);
            updateAttributes({ output: result.output });
            setPreview(result.ok && (language === 'html' || language === 'css') ? previewDocument(language, code) : null);
        } finally {
            setIsRunning(false);
        }
    };

    const handleReset = () => {
        updateAttributes({ output: '' });
        setPreview(null);
        setFailed(false);
    };

    return (
        <NodeViewWrapper className="code-runner-block-wrapper my-8">
            <div className="rounded-xl overflow-hidden border border-gray-200 shadow-sm bg-[#1e1e1e]">
                {/* En-tête */}
                <div className="flex justify-between items-center px-4 py-2 bg-[#2d2d2d] border-b border-[#3d3d3d]">
                    <div className="flex items-center gap-2">
                        <Code size={14} className="text-[#99334C]" />
                        <select
                            value={language}
                            onChange={(e) => { updateAttributes({ language: e.target.value, output: '' }); setPreview(null); }}
                            className="bg-transparent text-[10px] font-bold text-gray-300 uppercase outline-none cursor-pointer"
                            aria-label="Langage"
                        >
                            <option value="javascript">JavaScript</option>
                            <option value="python">Python</option>
                            <option value="html">HTML</option>
                            <option value="css">CSS</option>
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); deleteNode(); }}
                            className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                            title="Supprimer le bloc"
                        >
                            <Trash2 size={13} />
                        </button>
                        <button
                            onClick={handleReset}
                            className="p-1 text-gray-400 hover:text-white transition-colors"
                            title="Effacer la sortie"
                        >
                            <RotateCcw size={14} />
                        </button>
                        <button
                            onClick={handleRun}
                            disabled={isRunning}
                            title={language === 'html' || language === 'css' ? 'Afficher l’aperçu' : 'Exécuter le code'}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded text-[10px] font-bold uppercase transition-all ${isRunning ? 'bg-gray-600 text-gray-400' : 'bg-[#99334C] text-white hover:bg-[#b33d5a]'
                                }`}
                        >
                            {isRunning ? '...' : <><Play size={12} /> {language === 'html' || language === 'css' ? 'Aperçu' : 'Exécuter'}</>}
                        </button>
                    </div>
                </div>

                {/* Code */}
                <div className="p-0">
                    <textarea
                        value={code}
                        onChange={(e) => updateAttributes({ code: e.target.value })}
                        onKeyDown={(e) => {
                            // Ctrl+Entrée : exécuter sans quitter le clavier
                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); handleRun(); }
                        }}
                        className="w-full bg-[#1e1e1e] text-gray-300 font-mono text-sm p-4 outline-none resize-none min-h-[120px]"
                        spellCheck={false}
                        placeholder="// Tapez votre code ici... (Ctrl+Entrée pour exécuter)"
                    />
                </div>

                {/* Sortie */}
                <AnimatePresence>
                    {output && (
                        <div className="bg-[#121212] border-t border-[#3d3d3d] p-3 font-mono text-[11px]">
                            <div className="flex items-center gap-1.5 text-gray-500 mb-1 border-b border-gray-800 pb-1">
                                <ChevronRight size={12} /> <span>Console</span>
                            </div>
                            <pre data-testid="code-output" className={`whitespace-pre-wrap ${failed ? 'text-red-400' : 'text-green-400'}`}>{output}</pre>
                        </div>
                    )}
                </AnimatePresence>

                {/* Aperçu HTML / CSS : iframe sans scripts ni accès à la page */}
                {preview !== null && (
                    <iframe
                        title="Aperçu du code"
                        sandbox=""
                        srcDoc={preview}
                        className="w-full h-64 bg-white border-t border-[#3d3d3d]"
                    />
                )}
            </div>
        </NodeViewWrapper>
    );
};
