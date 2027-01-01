import { defineConfig, devices } from "@playwright/test";
import { localEnv } from "./scripts/env-local.mjs";

export default defineConfig({
  testDir: "e2e",
  // Les tests partagent la même base : un seul à la fois.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: localEnv.SITE_URL, trace: "retain-on-failure" },
  projects: [{ name: "telephone", use: { ...devices["Pixel 7"] } }],
  webServer: [
    { command: "node scripts/faux-services.mjs", url: "http://localhost:4010/emails" },
    { command: "npx next start -p 3100", url: localEnv.SITE_URL, env: localEnv },
  ],
});
