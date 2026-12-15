import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FloatingToolbar, AI_ACTIONS, AI_DISABLED_NON_TEXT } from "@/components/Editor/FloatingToolbar";
import { AIPreview } from "@/components/Editor/AIPreview";

const baseToolbar = {
    isVisible: true,
    position: { top: 100, left: 100 },
    onFormat: vi.fn(),
    activeFormats: { bold: false, italic: false, underline: false, strikethrough: false },
};

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Actions IA" }));

describe("FloatingToolbar — actions IA", () => {
    it("range les actions dans un menu fermé par défaut, ouvert par le bouton ⋯", () => {
        render(<FloatingToolbar {...baseToolbar} onAIAction={vi.fn()} />);
        const trigger = screen.getByRole("button", { name: "Actions IA" });
        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("menuitem")).toBeNull();

        openMenu();
        expect(trigger).toHaveAttribute("aria-expanded", "true");
        expect(screen.getAllByRole("menuitem").map((b) => b.textContent)).toEqual([
            "Simplifier", "Reformuler", "Développer", "Résumer", "Corriger", "Traduire (EN)", "Exemple",
        ]);
        expect(AI_ACTIONS).toHaveLength(7);

        openMenu();
        expect(screen.queryByRole("menu")).toBeNull();
    });

    it("n'affiche pas le bouton ⋯ quand l'IA n'est pas disponible", () => {
        render(<FloatingToolbar {...baseToolbar} />);
        expect(screen.queryByRole("button", { name: "Actions IA" })).toBeNull();
    });

    it("appelle onAIAction avec le style de l'action, puis ferme le menu", () => {
        const onAIAction = vi.fn();
        render(<FloatingToolbar {...baseToolbar} onAIAction={onAIAction} />);
        openMenu();
        fireEvent.click(screen.getByRole("menuitem", { name: "Corriger" }));
        expect(onAIAction).toHaveBeenCalledWith("correct");
        expect(screen.queryByRole("menu")).toBeNull();
    });

    it("se ferme avec Échap ou un clic ailleurs, et garde la sélection de l'éditeur", () => {
        render(<FloatingToolbar {...baseToolbar} onAIAction={vi.fn()} />);
        openMenu();
        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByRole("menu")).toBeNull();

        openMenu();
        // fireEvent renvoie false quand preventDefault a été appelé : la sélection n'est pas perdue
        expect(fireEvent.mouseDown(screen.getByRole("menuitem", { name: "Résumer" }))).toBe(false);
        expect(screen.getByRole("menu")).toBeInTheDocument();
        fireEvent.mouseDown(document.body);
        expect(screen.queryByRole("menu")).toBeNull();
    });

    it("se parcourt au clavier", () => {
        render(<FloatingToolbar {...baseToolbar} onAIAction={vi.fn()} />);
        openMenu();
        const items = screen.getAllByRole("menuitem");
        expect(items[0]).toHaveFocus();
        fireEvent.keyDown(items[0], { key: "ArrowDown" });
        expect(items[1]).toHaveFocus();
        fireEvent.keyDown(items[1], { key: "Home" });
        fireEvent.keyDown(items[0], { key: "ArrowUp" });
        expect(items[6]).toHaveFocus();
    });

    it("bloque le bouton pendant que l'IA travaille", () => {
        render(<FloatingToolbar {...baseToolbar} onAIAction={vi.fn()} aiBusy />);
        expect(screen.getByRole("button", { name: "Actions IA" })).toBeDisabled();
    });

    it("désactive les actions IA sur une sélection non textuelle et explique pourquoi", () => {
        const onAIAction = vi.fn();
        render(<FloatingToolbar {...baseToolbar} onAIAction={onAIAction} aiDisabledReason={AI_DISABLED_NON_TEXT} />);
        openMenu();
        expect(screen.getByText(AI_DISABLED_NON_TEXT)).toBeInTheDocument();
        const btn = screen.getByRole("menuitem", { name: "Simplifier" });
        expect(btn).toBeDisabled();
        fireEvent.click(btn);
        expect(onAIAction).not.toHaveBeenCalled();
    });
});

describe("AIPreview", () => {
    it("accepte, refuse ou demande une autre proposition", () => {
        const onAccept = vi.fn();
        const onReject = vi.fn();
        const onRetry = vi.fn();
        render(
            <AIPreview original="le chat dort" proposed="le chien dort" onAccept={onAccept} onReject={onReject} onRetry={onRetry} />
        );
        fireEvent.click(screen.getByRole("button", { name: /Une autre proposition/ }));
        expect(onRetry).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole("button", { name: /Accepter/ }));
        expect(onAccept).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole("button", { name: /Refuser/ }));
        expect(onReject).toHaveBeenCalledTimes(1);
    });

    it("bloque Accepter pendant qu'une nouvelle proposition est demandée", () => {
        render(<AIPreview original="a" proposed="b" onAccept={vi.fn()} onReject={vi.fn()} onRetry={vi.fn()} retrying />);
        expect(screen.getByRole("button", { name: /Accepter/ })).toBeDisabled();
        expect(screen.getByRole("button", { name: /Une autre proposition/ })).toBeDisabled();
    });

    it("n'affiche pas « Une autre proposition » sans onRetry", () => {
        render(<AIPreview original="a" proposed="b" onAccept={vi.fn()} onReject={vi.fn()} />);
        expect(screen.queryByRole("button", { name: /Une autre proposition/ })).toBeNull();
    });
});
