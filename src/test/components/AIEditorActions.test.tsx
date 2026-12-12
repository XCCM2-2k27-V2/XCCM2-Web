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

describe("FloatingToolbar — actions IA", () => {
    it("propose reformuler, simplifier, développer, corriger, traduire et exemple", () => {
        render(<FloatingToolbar {...baseToolbar} onAIAction={vi.fn()} />);
        for (const label of ["Reformuler", "Simplifier", "Développer", "Corriger", "Traduire (EN)", "Exemple"]) {
            expect(screen.getByRole("button", { name: new RegExp(label.replace(/[()]/g, "\\$&")) })).toBeInTheDocument();
        }
        expect(AI_ACTIONS.map(([style]) => style)).toEqual(
            expect.arrayContaining(["correct", "english", "example"])
        );
    });

    it("appelle onAIAction avec le style de l'action", () => {
        const onAIAction = vi.fn();
        render(<FloatingToolbar {...baseToolbar} onAIAction={onAIAction} />);
        fireEvent.click(screen.getByRole("button", { name: /Corriger/ }));
        expect(onAIAction).toHaveBeenCalledWith("correct");
    });

    it("désactive les actions IA sur une sélection non textuelle et explique pourquoi", () => {
        const onAIAction = vi.fn();
        render(<FloatingToolbar {...baseToolbar} onAIAction={onAIAction} aiDisabledReason={AI_DISABLED_NON_TEXT} />);
        const btn = screen.getByRole("button", { name: /Simplifier/ });
        expect(btn).toBeDisabled();
        expect(btn).toHaveAttribute("title", AI_DISABLED_NON_TEXT);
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
