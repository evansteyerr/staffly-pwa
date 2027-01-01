import { defineConfig, devices } from "@playwright/test";
import { localEnv, openEnv } from "./scripts/env-local.mjs";

export default defineConfig({
  testDir: "e2e",
  // Un fichier à la fois par site : chacun a sa base et ses faux services.
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: localEnv.SITE_URL, actionTimeout: 8_000, trace: "retain-on-failure" },
  // Le même site, fermé (pré-inscription) puis ouvert (offres).
  projects: [
    { name: "ferme", testMatch: "preinscription.spec.ts", use: { ...devices["Pixel 7"] } },
    // « chromium » : le vrai navigateur sans fenêtre. La version allégée refuse toute notification.
    { name: "ouvert", testMatch: "offres.spec.ts", use: { ...devices["Pixel 7"], channel: "chromium", baseURL: openEnv.SITE_URL } },
  ],
  webServer: [
    { command: "node scripts/faux-services.mjs", url: "http://localhost:4010/emails" },
    { command: "node scripts/faux-services.mjs", url: "http://localhost:4011/emails", env: { FAUX_PORT: "4011" } },
    { command: "npx next start -p 3100", url: localEnv.SITE_URL, env: localEnv },
    { command: "npx next start -p 3200", url: openEnv.SITE_URL, env: openEnv },
  ],
});
