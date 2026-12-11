"use client";

import React, { useState } from "react";
import { Upload, FileJson, Layers, CheckCircle2, AlertCircle, Link2 } from "lucide-react";

export interface XcsmGranule {
  id?: string;
  xcsm_id?: string;
  externalId?: string;
  external_id?: string;
  title?: string;
  part_title?: string;
  chapter_title?: string;
  para_name?: string;
  notion_name?: string;
  intro?: string;
  content?: string;
  children?: XcsmGranule[];
}

export interface ImportPanelProps {
  projectName?: string;
  granules?: XcsmGranule[];
  onDragStart?: (e: React.DragEvent, granule: XcsmGranule) => void;
  onImportFile?: (file: File) => void;
  onImportSuccess?: (result: unknown) => void;
}

function normalizeGranulesToParts(items: XcsmGranule[]) {
  return items.map((item, idx) => {
    const extId = item.xcsm_id || item.externalId || item.external_id || item.id;
    const partTitle = (item.title || item.part_title || `Partie XCSM ${idx + 1}`).trim();

    const chapters = (item.children || []).map((chap, cIdx) => {
      const chapExtId = chap.xcsm_id || chap.externalId || chap.external_id || chap.id;
      const chapTitle = (chap.title || chap.chapter_title || `Chapitre ${cIdx + 1}`).trim();

      const paragraphs = (chap.children || []).map((para, pIdx) => {
        const paraExtId = para.xcsm_id || para.externalId || para.external_id || para.id;
        const paraTitle = (para.title || para.para_name || `Paragraphe ${pIdx + 1}`).trim();

        const notions = (para.children || []).map((notion, nIdx) => {
          const notionExtId =
            notion.xcsm_id || notion.externalId || notion.external_id || notion.id;
          const notionTitle = (notion.title || notion.notion_name || `Notion ${nIdx + 1}`).trim();

          return {
            title: notionTitle,
            content: notion.content || `<p>${notionTitle}</p>`,
            ...(notionExtId
              ? { xcsm_id: notionExtId, externalId: notionExtId, external_id: notionExtId }
              : {}),
          };
        });

        return {
          title: paraTitle,
          intro: para.intro || "",
          notions,
          ...(paraExtId
            ? { xcsm_id: paraExtId, externalId: paraExtId, external_id: paraExtId }
            : {}),
        };
      });

      return {
        title: chapTitle,
        intro: chap.intro || "",
        paragraphs,
        ...(chapExtId
          ? { xcsm_id: chapExtId, externalId: chapExtId, external_id: chapExtId }
          : {}),
      };
    });

    return {
      title: partTitle,
      intro: item.intro || "",
      chapters,
      ...(extId ? { xcsm_id: extId, externalId: extId, external_id: extId } : {}),
    };
  });
}

const ImportPanel: React.FC<ImportPanelProps> = ({
  projectName,
  granules = [],
  onDragStart,
  onImportFile,
  onImportSuccess,
}) => {
  const [xcsmPayloadText, setXcsmPayloadText] = useState("");
  const [xcsmSourceId, setXcsmSourceId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (onImportFile) {
      onImportFile(file);
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setXcsmPayloadText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleXcsmBulkImport = async () => {
    setStatusMessage(null);

    if (!projectName) {
      setStatusMessage({
        type: "error",
        text: "Aucun projet sélectionné pour l'import XCSM.",
      });
      return;
    }

    let parsedParts: unknown[] = [];

    if (xcsmPayloadText.trim()) {
      try {
        const parsed = JSON.parse(xcsmPayloadText);
        if (Array.isArray(parsed)) {
          parsedParts = normalizeGranulesToParts(parsed);
        } else if (Array.isArray(parsed?.parts)) {
          parsedParts = parsed.parts;
        } else if (Array.isArray(parsed?.granules)) {
          parsedParts = normalizeGranulesToParts(parsed.granules);
        } else {
          setStatusMessage({
            type: "error",
            text: "Le JSON XCSM doit contenir un tableau 'parts', 'granules' ou une liste d'éléments.",
          });
          return;
        }
      } catch {
        setStatusMessage({
          type: "error",
          text: "JSON XCSM invalide : vérifie la syntaxe avant l'import.",
        });
        return;
      }
    } else if (granules.length > 0) {
      parsedParts = normalizeGranulesToParts(granules);
    } else {
      setStatusMessage({
        type: "error",
        text: "Fournis un JSON XCSM ou un fichier à importer.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanExtId = xcsmSourceId.trim() || undefined;
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/structure/bulk`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-auth-source": "xcsm",
          },
          body: JSON.stringify({
            source: "xcsm",
            ...(cleanExtId
              ? { xcsm_id: cleanExtId, externalId: cleanExtId, external_id: cleanExtId }
              : {}),
            parts: parsedParts,
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        setStatusMessage({
          type: "error",
          text: data?.message || "Échec de l'import XCSM.",
        });
        return;
      }

      setStatusMessage({
        type: "success",
        text: data?.message || "Structure XCSM importée avec succès.",
      });
      onImportSuccess?.(data);
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Erreur réseau pendant l'import XCSM.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center justify-between border-b border-gray-200 pb-2">
        <div className="flex items-center gap-2 font-semibold text-gray-900">
          <Layers className="w-4 h-4 text-[#99334C]" />
          <span>Import XCSM</span>
        </div>
        <span className="text-xs px-2 py-0.5 rounded bg-[#99334C]/10 text-[#99334C] font-medium">
          Module 10
        </span>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">
          Identifiant externe XCSM (optionnel)
        </label>
        <div className="flex items-center gap-1.5">
          <Link2 className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            type="text"
            value={xcsmSourceId}
            onChange={(e) => setXcsmSourceId(e.target.value)}
            placeholder="ex: xcsm-course-2026-01"
            className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-[#99334C]"
          />
        </div>
      </div>

      <div>
        <label className="flex items-center justify-center gap-2 w-full px-3 py-2 border border-dashed border-gray-300 rounded-md cursor-pointer hover:border-[#99334C] hover:bg-gray-50 transition-colors text-xs text-gray-700">
          <Upload className="w-4 h-4 text-[#99334C]" />
          <span>Charger un fichier JSON XCSM</span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      </div>

      <div>
        <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700 mb-1">
          <FileJson className="w-3.5 h-3.5 text-gray-500" />
          <span>Payload / Structure JSON XCSM</span>
        </label>
        <textarea
          rows={6}
          value={xcsmPayloadText}
          onChange={(e) => setXcsmPayloadText(e.target.value)}
          placeholder='{"source":"xcsm","xcsm_id":"ext-101","parts":[{"title":"Partie 1","xcsm_id":"p-1","chapters":[]}]}'
          className="w-full p-2 text-xs font-mono border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-[#99334C]"
        />
      </div>

      {granules.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-gray-700">
            Granules XCSM disponibles ({granules.length})
          </p>
          <div className="max-h-36 overflow-y-auto space-y-1">
            {granules.map((granule, index) => {
              const extId =
                granule.xcsm_id || granule.externalId || granule.external_id || granule.id;
              return (
                <div
                  key={extId || index}
                  draggable={Boolean(onDragStart)}
                  onDragStart={(e) => onDragStart?.(e, granule)}
                  className="p-2 rounded border border-gray-200 bg-gray-50 hover:border-[#99334C] cursor-grab active:cursor-grabbing text-xs"
                >
                  <div className="font-medium text-gray-900">
                    {granule.title || granule.part_title || `Granule ${index + 1}`}
                  </div>
                  {extId && (
                    <div className="text-[11px] text-gray-500 font-mono">ID: {extId}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          className={`flex items-start gap-2 p-2.5 rounded-md text-xs ${
            statusMessage.type === "success"
              ? "bg-green-50 text-green-800 border border-green-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-green-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <button
        type="button"
        onClick={handleXcsmBulkImport}
        disabled={isSubmitting}
        className="w-full py-2 px-3 rounded-md bg-[#99334C] hover:bg-[#7d283d] disabled:opacity-50 text-white font-medium text-xs transition-colors"
      >
        {isSubmitting ? "Import XCSM en cours..." : "Importer vers le projet"}
      </button>
    </div>
  );
};

export default ImportPanel;