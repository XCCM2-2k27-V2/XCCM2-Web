import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, renderHook, act } from "@testing-library/react";

vi.mock("@/hooks/useCourseAgent", () => ({
    useCourseAgent: () => ({
        isRunning: false,
        stop: vi.fn(),
        runFullAgent: vi.fn(),
        startAbortController: () => new AbortController(),
    }),
}));
vi.mock("@/services/authService", () => ({ authService: { getAuthToken: () => "tok" } }));
vi.mock("@/services/courseAgentExecutor", () => ({ executeAIAction: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { ChatMessageItem } from "@/components/Editor/Panels/ai/ChatMessageItem";
import { ChatInput } from "@/components/Editor/Panels/ai/ChatInput";
import { useAIPanelChat } from "@/components/Editor/Panels/ai/useAIPanelChat";

const itemProps = {
    panelMode: "chat" as const,
    isPending: false,
    isAgentLive: false,
    copied: false,
    onCopy: vi.fn(),
    onExecuteAction: vi.fn(),
};

describe("ChatMessageItem", () => {
    it("affiche les sources d'une réponse", () => {
        render(
            <ChatMessageItem
                {...itemProps}
                msg={{ id: "a", role: "assistant", content: "Réponse", sources: [{ notionName: "Pile", paraName: "Structures" }] }}
            />
        );
        expect(screen.getByText(/Sources : Pile \(Structures\)/)).toBeInTheDocument();
    });

    it("signale un refus et un sujet absent du cours", () => {
        const { rerender } = render(
            <ChatMessageItem {...itemProps} msg={{ id: "a", role: "assistant", content: "Non", refused: true }} />
        );
        expect(screen.getByText(/Demande refusée/)).toBeInTheDocument();
        rerender(<ChatMessageItem {...itemProps} msg={{ id: "a", role: "assistant", content: "Oui", notInCourse: true }} />);
        expect(screen.getByText(/pas encore dans le cours/)).toBeInTheDocument();
    });

    it("exécute une action proposée", () => {
        const onExecuteAction = vi.fn();
        render(
            <ChatMessageItem
                {...itemProps}
                onExecuteAction={onExecuteAction}
                msg={{ id: "a", role: "assistant", content: "Voici", actions: [{ type: "write_content" } as any] }}
            />
        );
        fireEvent.click(screen.getByRole("button", { name: /Écrire le contenu/ }));
        expect(onExecuteAction).toHaveBeenCalledWith(0);
    });
});

describe("ChatInput", () => {
    it("envoie le texte et propose d'arrêter pendant la génération", () => {
        const onSubmit = vi.fn();
        const onStop = vi.fn();
        const { rerender } = render(
            <ChatInput value="Bonjour" onChange={vi.fn()} onSubmit={onSubmit} onStop={onStop} busy={false} isAuthorMode panelMode="chat" />
        );
        fireEvent.click(screen.getByTitle("Envoyer"));
        expect(onSubmit).toHaveBeenCalled();
        rerender(<ChatInput value="" onChange={vi.fn()} onSubmit={onSubmit} onStop={onStop} busy isAuthorMode panelMode="chat" />);
        fireEvent.click(screen.getByTitle("Arrêter la génération"));
        expect(onStop).toHaveBeenCalled();
    });
});

describe("useAIPanelChat", () => {
    const options = {
        currentContext: { projectName: "Algo", partTitle: "P", chapterTitle: "C", paraName: "Para", notionName: "Pile" },
        editorContent: "<p>Une pile</p>",
        resolvedProjectName: "Algo",
        isAuthorMode: true,
        panelMode: "chat" as const,
    };

    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("envoie la question à l'assistant éditeur avec le projet et lit sources et avertissement", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(
                JSON.stringify({ text: "Proposition", actions: [], sources: [{ notionName: "Pile", paraName: "Para" }], notInCourse: true }),
                { status: 200, headers: { "Content-Type": "application/json" } }
            )
        );
        const { result } = renderHook(() => useAIPanelChat(options));
        await act(async () => {
            await result.current.sendChatMessage("Explique les graphes");
        });

        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toMatch(/\/api\/ai\/editor$/);
        expect(JSON.parse(init.body as string).context.projectName).toBe("Algo");

        const last = result.current.messages[result.current.messages.length - 1];
        expect(last.content).toBe("Proposition");
        expect(last.sources).toEqual([{ notionName: "Pile", paraName: "Para" }]);
        expect(last.notInCourse).toBe(true);
    });

    it("affiche l'erreur du serveur (ex. 403 accès refusé)", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(JSON.stringify({ error: "Accès au projet refusé" }), { status: 403 })
        );
        const { result } = renderHook(() => useAIPanelChat(options));
        await act(async () => {
            await result.current.sendChatMessage("Bonjour");
        });
        const last = result.current.messages[result.current.messages.length - 1];
        expect(last.content).toMatch(/Accès au projet refusé/);
    });

    it("marque la réponse comme refus quand l'éditeur refuse une demande hors cadre", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(JSON.stringify({ text: "Je suis limité aux questions liées au cours.", actions: [], refused: true }), {
                status: 200, headers: { "Content-Type": "application/json" },
            })
        );
        const { result } = renderHook(() => useAIPanelChat(options));
        await act(async () => {
            await result.current.sendChatMessage("Qui a gagné la Coupe du monde ?");
        });
        const last = result.current.messages[result.current.messages.length - 1];
        expect(last.refused).toBe(true);
        expect(last.notInCourse).toBe(false);
    });
});
