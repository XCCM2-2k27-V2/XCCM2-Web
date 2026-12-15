/**
 * Les toasts personnalisés doivent être annoncés par les lecteurs d'écran :
 * react-hot-toast n'ajoute aucun attribut ARIA à toast.custom.
 */
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Toast } from "react-hot-toast";
import { CustomToast } from "@/components/UI/CustomToast";
import ErrorToast from "@/components/UI/ErrorToast";

const t = { id: "1", visible: true, duration: 4000 } as unknown as Toast;

describe("annonce des toasts", () => {
    it("un toast d'information (ex. « supprimé / Annuler ») est un statut poli", () => {
        render(<CustomToast t={t} message="« Cours » a été supprimé" type="success" action={{ label: "Annuler", onClick: () => {} }} />);
        const toast = screen.getByRole("status");
        expect(toast).toHaveAttribute("aria-live", "polite");
        expect(toast).toHaveTextContent("a été supprimé");
        expect(screen.getByRole("button", { name: "Annuler" })).toBeInTheDocument();
    });

    it("un toast d'erreur est une alerte", () => {
        render(<CustomToast t={t} message="Échec" type="error" />);
        expect(screen.getByRole("alert")).toHaveTextContent("Échec");
    });

    it("le toast d'erreur d'API est une alerte", () => {
        render(<ErrorToast title="Suppression impossible" message="Projet non trouvé" type="unknown" />);
        expect(screen.getByRole("alert")).toHaveTextContent("Projet non trouvé");
    });
});
