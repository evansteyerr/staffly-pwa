import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const FAUX = "http://localhost:4010";
type Email = { to: { email: string }[]; textContent: string };
type Ligne = { email: string; confirmed_at: string | null; source: string | null; role: string };

const json = async <T,>(path: string) => (await (await fetch(FAUX + path)).json()) as T;
const emailsPour = async (email: string) =>
  (await json<Email[]>("/emails")).filter((message) => message.to[0].email === email);
const ligne = async (email: string) =>
  (await json<Ligne[]>("/test/inscriptions")).find((row) => row.email === email);
const lien = (message: Email, kind: string) =>
  message.textContent.match(new RegExp(`https?://\\S+/${kind}/\\S+`))![0];

async function remplir(page: Page, email: string) {
  await page.getByLabel("Ton e-mail").fill(email);
  await page.getByLabel("Ta ville").fill("Vannes");
  await page.getByText("Salle", { exact: true }).click();
  await page.getByLabel("J’ai 18 ans ou plus.").check();
  await page.getByLabel(/J’accepte de recevoir/).check();
}
const envoyer = (page: Page) => page.getByRole("button", { name: "Me prévenir" }).click();

test("un candidat s'inscrit depuis une affiche, confirme, puis s'efface", async ({ page }) => {
  const email = "yanis@exemple.fr";
  await page.goto("/?source=affiche-port");
  await remplir(page, email);
  await envoyer(page);
  await expect(page.getByText("Regarde ta boîte mail")).toBeVisible();
  expect(await ligne(email)).toMatchObject({ confirmed_at: null, source: "affiche-port" });

  const [message] = await emailsPour(email);
  await page.goto(lien(message, "confirmer"));
  // Ouvrir le lien ne suffit pas : les robots des messageries l'ouvrent aussi.
  expect((await ligne(email))!.confirmed_at).toBeNull();
  await page.getByRole("button", { name: "Je confirme" }).click();
  await expect(page.getByRole("heading", { name: "C’est confirmé" })).toBeVisible();
  expect((await ligne(email))!.confirmed_at).not.toBeNull();

  // Une deuxième inscription ne révèle rien et n'envoie pas de nouvel e-mail.
  await page.goto("/");
  await remplir(page, email);
  await envoyer(page);
  await expect(page.getByText("Regarde ta boîte mail")).toBeVisible();
  expect(await emailsPour(email)).toHaveLength(1);

  await page.goto(lien(message, "desinscription"));
  await page.getByRole("button", { name: "Supprimer mon inscription" }).click();
  await expect(page.getByRole("heading", { name: "C’est effacé" })).toBeVisible();
  expect(await ligne(email)).toBeUndefined();
});

test("un établissement s'inscrit et est vouvoyé", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Je recrute" }).click();
  await page.getByLabel("Nom de l’établissement").fill("Chez Marie");
  await page.getByLabel("Votre e-mail").fill("marie@exemple.fr");
  await page.getByLabel("Votre ville").fill("Vannes");
  await page.getByLabel(/J’accepte de recevoir/).check();
  await envoyer(page);
  await expect(page.getByText("Regardez votre boîte mail")).toBeVisible();
  expect(await ligne("marie@exemple.fr")).toMatchObject({ role: "etablissement" });
});

test("un formulaire incomplet dit quoi corriger et garde les réponses", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Ton e-mail").fill("pas-un-email");
  await page.getByLabel("Ta ville").fill("Auray");
  await envoyer(page);
  await expect(page.getByText("Vérifie ton e-mail.")).toBeVisible();
  await expect(page.getByText("Choisis un métier.")).toBeVisible();
  await expect(page.getByLabel("Ton e-mail")).toBeFocused();
  await expect(page.getByLabel("Ton e-mail")).toHaveValue("pas-un-email");
  await expect(page.getByLabel("Ta ville")).toHaveValue("Auray");
  await expect(page.getByLabel(/J’accepte/)).not.toBeChecked();
});

test("si l'e-mail ne part pas, on le dit, et réessayer marche", async ({ page }) => {
  await page.goto("/");
  await remplir(page, "panne@exemple.fr");
  await fetch(`${FAUX}/test/panne?active=1`);
  try {
    await envoyer(page);
    await expect(page.getByText("On n’a pas pu t’envoyer l’e-mail.")).toBeVisible();
  } finally {
    await fetch(`${FAUX}/test/panne?active=0`);
  }
  await expect(page.getByLabel("J’ai 18 ans ou plus.")).toBeChecked();
  await envoyer(page);
  await expect(page.getByText("Regarde ta boîte mail")).toBeVisible();
});

test("la même adresse est bloquée après 3 envois dans l'heure", async ({ page }) => {
  for (let essai = 1; essai <= 4; essai++) {
    await page.goto("/");
    await remplir(page, "insistant@exemple.fr");
    await envoyer(page);
    await expect(
      page.getByText(essai <= 3 ? "Regarde ta boîte mail" : "Trop d’essais d’affilée"),
    ).toBeVisible();
  }
  expect(await emailsPour("insistant@exemple.fr")).toHaveLength(3);
});

test("un robot qui remplit le champ caché n'est pas enregistré", async ({ page }) => {
  await page.goto("/");
  await remplir(page, "robot@exemple.fr");
  await page.locator("[name=site_web]").evaluate((input: HTMLInputElement) => (input.value = "x"));
  await envoyer(page);
  await expect(page.getByText("Regarde ta boîte mail")).toBeVisible();
  expect(await ligne("robot@exemple.fr")).toBeUndefined();
});

test("un faux lien de confirmation est refusé", async ({ page }) => {
  await page.goto("/confirmer/nimporte-quoi");
  await page.getByRole("button", { name: "Je confirme" }).click();
  await expect(page.getByRole("heading", { name: "Ce lien ne marche plus" })).toBeVisible();
});

test("la purge nocturne exige son mot de passe", async ({ request }) => {
  expect((await request.get("/api/cron/purge")).status()).toBe(401);
  const authorized = await request.get("/api/cron/purge", {
    headers: { authorization: "Bearer cron-local" },
  });
  expect(authorized.status()).toBe(200);
});

test("le formulaire marche même sans JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: "http://localhost:3100" });
  const page = await context.newPage();
  await page.goto("/");
  await remplir(page, "sansjs@exemple.fr");
  await envoyer(page);
  await expect(page.getByText("Regarde ta boîte mail")).toBeVisible();
  await context.close();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`pages accessibles, sans débordement ni erreur, thème ${colorScheme}`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    page.on("pageerror", (error) => problems.push(error.message));
    await page.emulateMedia({ colorScheme });
    for (const path of ["/", "/recruter", "/confidentialite", "/mentions-legales", "/cookies", "/affiche", "/confirmer/x"]) {
      const response = await page.goto(path);
      expect(response!.headers()["content-security-policy"]).toContain("'nonce-");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((item) => `${path} ${item.id}: ${item.nodes[0].html}`)).toEqual([]);
    }
    expect(problems).toEqual([]);
  });
}

test("l'appli est installable : manifeste et icônes répondent", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.headers()["content-type"]).toBe("image/png");
  }
  expect((await request.get("/sitemap.xml")).status()).toBe(200);
});
