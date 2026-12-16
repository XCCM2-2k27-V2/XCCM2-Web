import { describe, it, expect } from "vitest";
import { render as rtlRender } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import fr from "@/messages/fr.json";
import { MarketplaceViewer } from "@/components/Marketplace/MarketplaceViewer";

const render = (ui: React.ReactElement) =>
    rtlRender(<NextIntlClientProvider locale="fr" messages={fr}>{ui}</NextIntlClientProvider>);

const PAYLOAD = '<p>Cours</p><img src="x" onerror="window.__xss = true"><script>window.__xss = true</script>';

describe("MarketplaceViewer — contenu publié par un autre utilisateur", () => {
    it("n'injecte ni script ni attribut d'événement quand le contenu est du HTML", () => {
        const { container } = render(<MarketplaceViewer content={PAYLOAD} type="item" />);
        expect(container.innerHTML).toContain("Cours");
        expect(container.querySelector("script")).toBeNull();
        expect(container.querySelector("[onerror]")).toBeNull();
    });

    it("assainit le contenu d'une notion structurée", () => {
        const { container } = render(
            <MarketplaceViewer content={{ notion_name: "N", notion_content: PAYLOAD }} type="notion" />
        );
        expect(container.querySelector("script")).toBeNull();
        expect(container.querySelector("[onerror]")).toBeNull();
    });
});
