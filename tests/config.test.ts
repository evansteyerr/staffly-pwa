import { afterEach, expect, test, vi } from "vitest";
import { siteUrl } from "@/lib/config";

afterEach(() => vi.unstubAllEnvs());

const env = (values: Record<string, string>) => {
  for (const name of ["SITE_URL", "VERCEL_ENV", "VERCEL_BRANCH_URL"]) vi.stubEnv(name, values[name]);
};

test("la version de test prend l'adresse de sa branche", () => {
  env({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "staffly-git-essai.vercel.app" });
  expect(siteUrl()).toBe("https://staffly-git-essai.vercel.app");
});

test("SITE_URL l'emporte, et le site public ne devine jamais son adresse", () => {
  env({ SITE_URL: "https://exemple.fr/", VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "staffly-git-essai.vercel.app" });
  expect(siteUrl()).toBe("https://exemple.fr");
  env({ VERCEL_ENV: "production", VERCEL_BRANCH_URL: "staffly-git-main.vercel.app" });
  expect(siteUrl()).toBe("http://localhost:3000");
});
