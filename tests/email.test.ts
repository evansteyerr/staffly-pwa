import { afterEach, expect, test, vi } from "vitest";
import type { ServiceConfig } from "@/lib/config";
import { sendEmail } from "@/lib/email";

afterEach(() => vi.unstubAllGlobals());

test("un refus de Brevo donne sa raison, sans adresse e-mail", async () => {
  vi.stubGlobal("fetch", async () => new Response('{"code":"invalid_parameter","message":"sender moi@exemple.fr not valid"}', { status: 400 }));
  const config = { BREVO_API_URL: "https://api.brevo.com", BREVO_API_KEY: "cle-test", EMAIL_FROM: "moi@exemple.fr" } as ServiceConfig;
  const error = await sendEmail(config, "toi@exemple.fr", { subject: "s", html: "h", text: "t" }).catch((e: Error) => e);
  expect(String(error)).toContain("400");
  expect(String(error)).toContain("sender [e-mail] not valid");
  expect(String(error)).not.toMatch(/@|cle-test/);
});
