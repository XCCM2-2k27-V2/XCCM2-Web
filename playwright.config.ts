import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    reporter: "html",
    use: {
        // Adresse du front. 3000 par défaut, comme dans lancer-web.sh :
        // 3001 est le port de l'API, les tests y visaient donc le serveur au lieu de l'interface.
        // Pour une autre adresse : PLAYWRIGHT_BASE_URL=http://localhost:3002 npm run test:e2e
        baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
        trace: "on-first-retry",
    },
    projects: [
        { name: "chromium", use: { ...devices["Desktop Chrome"] } },
        { name: "mobile-chrome", use: { ...devices["Pixel 5"] } },
        { name: "tablet", use: { ...devices["iPad (gen 7)"] } },
    ],
});
