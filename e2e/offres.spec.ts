import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { openEnv } from "../scripts/env-local.mjs";

const FAUX = openEnv.SUPABASE_URL;
type Email = { to: { email: string }[]; subject: string; textContent: string };
const emails = async (to: string) =>
  ((await (await fetch(`${FAUX}/emails`)).json()) as Email[]).filter((message) => message.to[0].email === to);
const link = (message: Email) => message.textContent.match(/https?:\S+/)![0];
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** Chaque personne a son propre téléphone. */
async function phone(browser: Browser) {
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "fr-FR", baseURL: openEnv.SITE_URL, geolocation: { latitude: 45.7601, longitude: 4.8303 }, permissions: ["geolocation"] });
  const page = await context.newPage();
  page.on("pageerror", (error) => { throw error; });
  return page;
}
async function connect(page: Page, email: string) {
  if (!new URL(page.url(), openEnv.SITE_URL).pathname.startsWith("/connexion")) await page.goto("/connexion");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir mon lien" }).click();
  await expect(page.getByText("L’e-mail est parti")).toBeVisible();
  const url = link((await emails(email)).at(-1)!);
  await page.goto(url);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL((target) => target.pathname !== "/entrer");
  return url;
}
async function createProfile(page: Page, name: string) {
  await page.getByLabel("Ton prénom").fill(name);
  await page.getByLabel("Ta ville").fill("Lyon");
  await page.getByText("Serveur ou serveuse").click();
  await page.getByText("3 à 5 ans").click();
  await page.getByLabel(/Ton téléphone/).fill("06 00 00 00 00");
  await page.getByLabel("J’ai 18 ans ou plus.").check();
  await page.getByRole("button", { name: "Créer mon profil" }).click();
}
/** Débordements et défauts d'accessibilité, relevés sur tous les écrans et jugés à la fin. */
const defects: string[] = [];
async function check(page: Page) {
  await expect(page).toHaveTitle(/./); // absent un instant pendant un rafraîchissement
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) defects.push(`${page.url()} déborde de ${wide} px`);
  const { violations } = await new AxeBuilder({ page }).analyze();
  defects.push(...violations.map(({ id, nodes }) => `${page.url()} ${id} ${nodes[0].html}`));
}
/** Sur demande (CAPTURES=dossier), garde une image de chaque écran pour la relire. */
async function shot(page: Page, name: string) {
  await check(page);
  if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/${name}.png` });
}

test.describe.configure({ mode: "serial" });
let marie: Page, sophie: Page, admin: Page;
test.beforeAll(async ({ browser }) => {
  [marie, sophie, admin] = await Promise.all([phone(browser), phone(browser), phone(browser)]);
});

test("un établissement s'inscrit et prépare un brouillon", async () => {
  await marie.goto("/recruter");
  await shot(marie, "recruter");
  await marie.getByRole("link", { name: "Inscrire mon établissement" }).click();
  await shot(marie, "connexion");
  const used = await connect(marie, "marie@exemple.fr");
  await shot(marie, "inscription");
  await marie.getByLabel("Nom de l’établissement").fill("Brasserie d’exemple");
  await marie.getByLabel("SIRET").fill("732 829 320 00075");
  await marie.getByLabel("Adresse").fill("1 rue du Marché");
  await marie.getByLabel("Ville").fill("Lyon");
  await marie.getByLabel(/Quartier/).fill("Part-Dieu");
  await marie.getByLabel("Téléphone").fill("02 97 00 00 00");
  await marie.getByLabel("Votre prénom").fill("Marie");
  await marie.getByRole("button", { name: "Inscrire mon établissement" }).click();
  await expect(marie.getByText("un chiffre est sans doute faux")).toBeVisible();
  await expect(marie.getByLabel("Nom de l’établissement")).toHaveValue("Brasserie d’exemple");
  await marie.getByLabel("SIRET").fill("732 829 320 00074");
  await marie.getByRole("button", { name: "Inscrire mon établissement" }).click();
  await expect(marie.getByText("Nous vérifions votre établissement")).toBeVisible();

  await marie.getByRole("link", { name: "Publier", exact: true }).click();
  await marie.getByText("Serveur ou serveuse").click();
  await marie.getByText("Extra", { exact: true }).click();
  await shot(marie, "publier-1");
  await marie.getByRole("button", { name: "Continuer" }).click();
  await marie.getByLabel("Début").fill(inDays(1));
  await marie.getByText("Soir", { exact: true }).click();
  await marie.getByLabel(/Heures précises/).fill("18 h à 23 h 30");
  await marie.getByLabel("Heures payées par service").fill("5,5");
  await marie.getByLabel(/Urgent/).check();
  await shot(marie, "publier-2");
  await marie.getByRole("button", { name: "Continuer" }).click();
  await marie.getByLabel("Salaire brut, en euros").fill("12");
  await shot(marie, "publier-3");
  await marie.getByRole("button", { name: "Continuer" }).click();
  await marie.getByLabel("Repas fourni").check();
  await expect(marie.getByRole("button", { name: "Publier l’offre" })).toHaveCount(0);
  await marie.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(marie.getByText("Votre brouillon est enregistré.")).toBeVisible();

  // Un lien déjà utilisé ne connecte personne d'autre.
  await sophie.goto(used);
  await sophie.getByRole("button", { name: "Me connecter" }).click();
  await expect(sophie.getByText("Ce lien a déjà servi")).toBeVisible();
});

test("l'admin valide l'établissement, les autres ne voient pas la page", async () => {
  expect((await marie.goto("/admin"))!.status()).toBe(404);
  await connect(admin, "admin@exemple.fr");
  await admin.getByRole("link", { name: "Je cherche un job" }).click();
  await createProfile(admin, "Admin");
  await admin.waitForURL("**/offres");
  await shot(admin, "offres-vide");
  await fetch(`${FAUX}/test/admin?email=admin@exemple.fr`);
  await admin.goto("/admin");
  await expect(admin.getByText("Trouvé dans l’annuaire officiel")).toBeVisible();
  await shot(admin, "admin");
  await admin.getByRole("button", { name: "Valider" }).click();
  await expect(admin.getByText("Établissements à valider (0)")).toBeVisible();
  expect((await emails("marie@exemple.fr")).at(-1)!.subject).toContain("est validé");
});

test("une photo, puis une offre : SMIC et mots interdits sont contrôlés", async () => {
  await marie.goto("/compte");
  const image = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#8a9a92" } }).jpeg().toBuffer();
  await marie.locator("input[type=file]").setInputFiles({ name: "salle.jpg", mimeType: "image/jpeg", buffer: process.env.PHOTO ? await sharp(process.env.PHOTO).jpeg().toBuffer() : image });
  await expect(marie.getByText("Changer la photo")).toBeVisible();
  await expect(marie.getByAltText("Photo : Brasserie d’exemple")).toBeVisible();
  await shot(marie, "compte");

  await marie.goto("/etablissement");
  await marie.getByRole("link", { name: /Serveur ou serveuse/ }).click();
  const next = marie.getByRole("button", { name: "Continuer" });
  for (let step = 0; step < 3; step++) await next.click();
  await marie.getByLabel(/Description/).fill("On cherche une jeune femme souriante.");
  await marie.getByRole("button", { name: "Publier l’offre" }).click();
  await expect(marie.getByText("Ce texte peut être discriminatoire")).toBeVisible();
  await shot(marie, "publier-4");
  await marie.getByLabel(/Description/).fill("Service en salle, 45 couverts. Carte courte, équipe de quatre.");
  await marie.getByRole("button", { name: "Publier l’offre" }).click();
  await expect(marie.getByText("C’est sous le SMIC. Le minimum est de 12,51 €")).toBeVisible();
  await marie.getByLabel("Salaire brut, en euros").fill("13,50");
  await expect(marie.getByText("environ 74 € brut pour un service")).toBeVisible();
  await next.click();
  await marie.getByRole("button", { name: "Publier l’offre" }).click();
  await expect(marie.getByText("Votre offre est en ligne.")).toBeVisible();
  await shot(marie, "annonces");
});

test("un candidat cherche, filtre, garde, postule", async () => {
  await sophie.goto("/");
  await expect(sophie.getByRole("heading", { name: "1 offre" })).toBeVisible();
  await expect(sophie.getByText("Urgent")).toBeVisible();
  await expect(sophie.getByText("Environ 74 € brut le service")).toBeVisible();
  // La photo remplit son cadre dès le premier chargement, sans JavaScript.
  const photo = sophie.getByAltText("Photo : Brasserie d’exemple");
  expect(await photo.evaluate((image) => image.clientHeight - image.parentElement!.clientHeight)).toBe(0);
  await sophie.getByLabel("Métier", { exact: true }).fill("serveuse");
  await sophie.getByLabel("Lieu").fill("Lyon");
  await sophie.getByRole("button", { name: "Chercher" }).click();
  await expect(sophie.getByText(/Lyon, à moins de 1 km/)).toBeVisible();
  await sophie.getByRole("link", { name: "Cuisine" }).click();
  await expect(sophie.getByRole("heading", { name: "Aucune offre" })).toBeVisible();
  await sophie.getByRole("link", { name: /Cuisine/ }).click();
  await sophie.getByRole("link", { name: "Repas fourni" }).click();
  await expect(sophie.getByRole("heading", { name: "1 offre" })).toBeVisible();
  await shot(sophie, "offres-recherche");
  await sophie.getByLabel("Lieu").fill("Lille");
  await sophie.getByRole("button", { name: "Chercher" }).click();
  await expect(sophie.getByRole("heading", { name: "Aucune offre" })).toBeVisible();
  await sophie.getByRole("button", { name: "Autour de moi" }).click();
  await expect(sophie).toHaveURL(/autour=45\.76%2C4\.83/);
  await expect(sophie.getByRole("heading", { name: "1 offre" })).toBeVisible();

  await sophie.getByRole("link", { name: "Serveur ou serveuse" }).click();
  await expect(sophie.getByText("Tu vois l’adresse exacte après avoir postulé.")).toBeVisible();
  // Aucune candidature encore : pas de délai de réponse inventé.
  await expect(sophie.getByText(/Répond le plus souvent/)).toHaveCount(0);
  expect(await sophie.content()).not.toContain("1 rue du Marché");
  await sophie.getByRole("link", { name: "Postuler" }).click();
  await sophie.waitForURL(/connexion/);
  await connect(sophie, "sophie@exemple.fr");
  await createProfile(sophie, "Sophie");
  // Après l'inscription, elle retombe sur l'offre qu'elle voulait.
  await expect(sophie.getByRole("button", { name: "Postuler" })).toBeVisible();
  const heart = sophie.getByRole("button", { name: /Garder l’offre/ });
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await sophie.waitForLoadState("networkidle");
  await shot(sophie, "offre");
  await sophie.getByRole("button", { name: "Postuler" }).click();
  await sophie.getByLabel(/Un mot pour/).fill("Disponible dès demain.");
  await shot(sophie, "postuler");
  await sophie.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(sophie.getByText("Candidature : envoyée")).toBeVisible();
  expect((await emails("marie@exemple.fr")).at(-1)!.subject).toContain("Sophie postule");

  await sophie.goto("/favoris");
  await expect(sophie.getByText("Brasserie d’exemple")).toBeVisible();
  await sophie.goto("/candidatures");
  await expect(sophie.getByText("1 rue du Marché")).toBeVisible();
});

test("la carte montre l'offre", async () => {
  await sophie.goto("/carte");
  await sophie.getByTitle("Serveur ou serveuse, Brasserie d’exemple").click();
  await expect(sophie.getByRole("link", { name: "Serveur ou serveuse" })).toBeVisible();
  await sophie.waitForTimeout(1500); // fonds de carte
  await shot(sophie, "carte");
});

test("l'établissement contacte, ils s'écrivent, il retient et ferme l'offre", async () => {
  await marie.goto(link((await emails("marie@exemple.fr")).at(-1)!));
  await expect(marie.getByRole("heading", { name: "Sophie" })).toBeVisible();
  await expect(marie.getByText("sophie@exemple.fr")).toHaveCount(0);
  await shot(marie, "candidats");
  await marie.getByRole("button", { name: "Contacter" }).click();
  await expect(marie.getByText("sophie@exemple.fr")).toBeVisible();
  await shot(marie, "candidats-contact");
  await marie.getByRole("link", { name: "Écrire un message" }).click();
  await marie.getByRole("textbox", { name: "Message" }).fill("Bonjour Sophie, possible de passer demain à 15 h ?");
  await marie.getByRole("button", { name: "Envoyer" }).click();
  await expect(marie.getByRole("main").getByText("Bonjour Sophie")).toBeVisible();
  await expect(marie.getByRole("textbox", { name: "Message" })).toHaveValue("");

  await sophie.goto("/messages");
  await expect(sophie.getByText("1 à lire :")).toBeVisible();
  await shot(sophie, "messages");
  await sophie.getByRole("link", { name: /Brasserie d’exemple/ }).click();
  await sophie.getByRole("textbox", { name: "Message" }).fill("Oui, à demain.");
  await sophie.getByRole("button", { name: "Envoyer" }).click();
  await expect(sophie.getByText("Oui, à demain.")).toBeVisible();
  await shot(sophie, "conversation");

  await marie.goBack();
  await marie.reload();
  await marie.getByRole("button", { name: "Retenir" }).click();
  await marie.getByRole("button", { name: "Oui, retenir" }).click();
  await expect(marie.getByRole("heading", { name: "Retenues (1)" })).toBeVisible();
  expect((await emails("sophie@exemple.fr")).at(-1)!.subject).toContain("a retenu ta candidature");
  await marie.getByRole("button", { name: "Poste pourvu" }).click();
  await marie.getByRole("button", { name: "Oui, poste pourvu" }).click();
  await expect(marie.getByText("Pourvue", { exact: true })).toBeVisible();
  await sophie.goto("/offres");
  await expect(sophie.getByRole("heading", { name: "Aucune offre" })).toBeVisible();
  await sophie.goto("/candidatures");
  await expect(sophie.getByText("demande ton contrat écrit")).toBeVisible();
  await shot(sophie, "candidatures");
  await sophie.goto("/profil");
  await shot(sophie, "profil");
});

test("une ancienne offre se republie en changeant seulement la date", async () => {
  await marie.goto("/etablissement");
  await shot(marie, "anciennes");
  await marie.getByRole("link", { name: /Republier/ }).click();
  await expect(marie.getByLabel("Début")).toHaveValue("");
  await expect(marie.getByLabel("Soir")).toBeChecked();
  const publish = marie.getByRole("button", { name: "Publier sans rien changer d’autre" });
  await publish.click();
  await expect(marie.getByText("Choisissez une date de début.")).toBeVisible();
  await marie.getByLabel("Début").fill(inDays(6));
  await expect(marie.getByLabel(/Urgent/)).toBeHidden(); // trop loin pour être urgent
  await shot(marie, "republier");
  await publish.click();
  await expect(marie.getByText("Votre offre est en ligne.")).toBeVisible();
  await expect(marie.getByText("Pourvue", { exact: true })).toBeVisible();
  await expect(marie.getByText("En ligne", { exact: true })).toBeVisible();
  await sophie.goto("/offres");
  await expect(sophie.getByRole("heading", { name: "1 offre" })).toBeVisible();
  await expect(sophie.getByText("Urgent")).toHaveCount(0);
  // Deux touches suffisent à quelqu'un qui a déjà un profil : Postuler, puis Envoyer.
  await sophie.getByRole("link", { name: "Serveur ou serveuse" }).click();
  await sophie.getByRole("button", { name: "Postuler" }).click();
  await sophie.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(sophie.getByText("Candidature : envoyée")).toBeVisible();
  await shot(sophie, "postule");
});

test("export, déconnexion et suppression du compte", async () => {
  await sophie.goto("/compte");
  const [download] = await Promise.all([sophie.waitForEvent("download"), sophie.getByRole("link", { name: "Télécharger" }).click()]);
  expect(download.suggestedFilename()).toBe("mes-donnees.json");
  await sophie.getByLabel("Je veux supprimer ce compte pour toujours.").check();
  await sophie.getByRole("button", { name: "Supprimer le compte" }).click();
  await sophie.waitForURL("**/offres");
  await sophie.goto("/candidatures");
  await expect(sophie).toHaveURL(/connexion/);

  await marie.goto("/compte");
  await marie.getByLabel("Je veux supprimer ce compte pour toujours.").check();
  await marie.getByRole("button", { name: "Supprimer le compte" }).click();
  await marie.waitForURL("**/offres");
  expect(await (await fetch(`${FAUX}/test/photos`)).json()).toEqual([]);
  expect((await marie.request.get("/compte/export")).status()).toBe(401);
});

test("aucun écran ne déborde ni ne pose de problème d'accessibilité", () => {
  expect(defects).toEqual([]);
});
