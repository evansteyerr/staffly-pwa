import AxeBuilder from "@axe-core/playwright";
import { createECDH, randomBytes } from "node:crypto";
import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import { decrypt } from "http_ece";
import sharp from "sharp";
import { openEnv } from "../scripts/env-local.mjs";

const FAUX = openEnv.SUPABASE_URL;
type Email = { to: { email: string }[]; subject: string; textContent: string; htmlContent: string };
const emails = async (to: string) =>
  ((await (await fetch(`${FAUX}/emails`)).json()) as Email[]).filter((message) => message.to[0].email === to);
const link = (message: Email) => message.textContent.match(/https?:\S+/)![0];
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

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
  await page.getByLabel("Ton code postal").fill("69003");
  await page.getByLabel("Ta ville").fill("lyon");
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

/** Clés du téléphone de Sophie, pour lire la notification chiffrée qu'il reçoit. */
const device = createECDH("prime256v1");
device.generateKeys();
const authSecret = randomBytes(16);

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
  await marie.getByLabel("Code postal").fill("59000");
  await marie.getByLabel("Ville").fill("lyon");
  await marie.getByLabel(/Quartier/).fill("Part-Dieu");
  await marie.getByLabel("Téléphone").fill("02 97 00 00 00");
  await marie.getByLabel("Votre prénom").fill("Marie");
  await marie.getByRole("button", { name: "Inscrire mon établissement" }).click();
  await expect(marie.getByText("Ce code postal n’est pas celui de cette ville")).toBeVisible();
  await shot(marie, "code-postal");
  await marie.getByLabel("Code postal").fill("69 003");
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
  await expect(marie.getByText("Trop tôt pour cette date")).toBeVisible(); // trop loin pour être urgent
  await shot(marie, "republier");
  await marie.getByLabel(/Urgent/).check();
  await publish.click();
  await expect(marie.getByText("Décochez « Urgent »")).toBeVisible();
  await marie.getByLabel(/Urgent/).uncheck();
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

test("disponibilités et alertes se règlent d'une touche", async () => {
  await sophie.goto("/profil");
  await sophie.getByRole("link", { name: "Mes disponibilités" }).click();
  await sophie.getByRole("button", { name: "Je suis dispo ce soir" }).click();
  await expect(sophie.getByRole("button", { name: "Tu es dispo ce soir" })).toBeVisible();
  // Un jour de la semaine qui n'est ni aujourd'hui ni demain, pour ne pas toucher deux fois la même case.
  const weekday = new Date(inDays(3)).toLocaleDateString("fr-FR", { weekday: "long", timeZone: "UTC" });
  const habits = ["Soir", "Midi"].map((shift) => sophie.getByRole("button", { name: new RegExp(`^${shift} ?, chaque ${weekday}`) }));
  for (const slot of habits) await slot.click();
  await sophie.getByRole("button", { name: /^Soir ?, demain/ }).click();
  await sophie.waitForLoadState("networkidle");
  await sophie.reload();
  for (const slot of [...habits, sophie.getByRole("button", { name: /^Soir ?, demain/ }), sophie.getByRole("button", { name: "Tu es dispo ce soir" })]) {
    await expect(slot).toHaveAttribute("aria-pressed", "true");
  }
  await sophie.evaluate(() => scrollTo(0, 0));
  await shot(sophie, "disponibilites");

  // Le service de Google est injoignable ici : on remplace l'inscription de l'appareil, rien d'autre.
  await sophie.context().grantPermissions(["geolocation", "notifications"]);
  await sophie.addInitScript(({ endpoint, p256dh, auth }) => {
    PushManager.prototype.subscribe = async () => ({ endpoint, keys: { p256dh, auth }, unsubscribe: async () => true }) as unknown as PushSubscription;
  }, { endpoint: `${FAUX}/push/sophie`, p256dh: device.getPublicKey("base64url"), auth: authSecret.toString("base64url") });
  await sophie.getByRole("link", { name: "Régler mes alertes" }).click();
  await sophie.waitForURL("**/alertes");
  await sophie.reload();
  await expect(sophie.getByLabel(/offres urgentes/)).not.toBeChecked(); // rien sans l'avoir demandé
  await sophie.getByLabel(/offres urgentes/).check();
  await sophie.getByLabel(/nouvelles offres/).check();
  await sophie.getByText("10 km", { exact: true }).click();
  await sophie.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sophie.getByText("C’est enregistré.")).toBeVisible();
  await expect(sophie.getByLabel(/offres urgentes/)).toBeChecked();
  await expect(sophie.getByLabel("10 km")).toBeChecked();
  await shot(sophie, "alertes");
  await sophie.getByRole("button", { name: "Activer les notifications" }).click();
  await expect(sophie.getByText("Notifications activées.")).toBeVisible();
  await shot(sophie, "alertes-appareil");
});

test("une urgence part tout de suite, par e-mail et sur le téléphone", async () => {
  await marie.goto("/etablissement");
  await marie.getByRole("link", { name: /Republier/ }).first().click();
  await marie.getByLabel("Début").fill(inDays(1));
  await marie.getByLabel(/Urgent/).check();
  await marie.getByRole("button", { name: "Publier sans rien changer d’autre" }).click();
  await expect(marie.getByText("Votre offre est en ligne.")).toBeVisible();
  const alert = (await emails("sophie@exemple.fr")).at(-1)!;
  expect(alert.subject).toMatch(/^Urgent, .*13,50/);
  expect(alert.textContent).toContain("Proposé parce que c’est ton métier, tu es libre ce jour-là");
  if (process.env.CAPTURES) {
    const preview = await sophie.context().newPage(); // page vide : sans la protection du site, comme une messagerie
    await preview.setContent(alert.htmlContent);
    await preview.screenshot({ path: `${process.env.CAPTURES}/email-urgence.png` });
    await preview.close();
  }
  expect(await emails("admin@exemple.fr")).toHaveLength(1); // son lien de connexion, aucune alerte

  // Le vrai message chiffré, lu avec la clé du téléphone, puis donné au vrai service worker.
  const pushes = (await (await fetch(`${FAUX}/push/liste`)).json()) as { urgency: string; body: string }[];
  expect(pushes).toHaveLength(1);
  expect(pushes[0].urgency).toBe("high");
  const data = decrypt(Buffer.from(pushes[0].body, "base64"), { version: "aes128gcm", privateKey: device, authSecret }).toString();
  expect(JSON.parse(data)).toEqual({ title: alert.subject, url: link(alert) });
  const devtools = await sophie.context().newCDPSession(sophie);
  const registration = new Promise<string>((found) => devtools.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
    if (registrations[0]) found(registrations[0].registrationId);
  }));
  await devtools.send("ServiceWorker.enable");
  await devtools.send("ServiceWorker.deliverPushMessage", { origin: openEnv.SITE_URL, registrationId: await registration, data });
  await expect.poll(() => sophie.evaluate(async () =>
    (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title }) => title))).toEqual([alert.subject]);

  // Le résumé du matin ne répète pas ce qui est déjà parti.
  const cron = (key: string) => sophie.request.get("/api/cron/alertes", { headers: { authorization: `Bearer ${key}` } });
  expect((await cron("faux")).status()).toBe(401);
  expect(await (await cron(openEnv.CRON_SECRET)).json()).toEqual({ sent: 0, reminders: 0 });
});

test("vivier : garder, noter, inviter", async () => {
  await marie.getByRole("link", { name: /Serveur ou serveuse[^]*Pourvue/ }).first().click();
  await marie.getByRole("button", { name: "Garder dans mon vivier" }).click();
  await marie.getByRole("link", { name: "votre vivier" }).click();
  await marie.getByLabel("Votre note").fill("Très à l’aise en terrasse.");
  await marie.getByRole("button", { name: "Enregistrer la note" }).click();
  await expect(marie.getByText("Note enregistrée.")).toBeVisible();
  await expect(marie.getByLabel("Votre note")).toHaveValue("Très à l’aise en terrasse.");
  await shot(marie, "vivier");
  await marie.getByRole("button", { name: /Serveur ou serveuse/ }).click();
  await expect(marie.getByText("invitation envoyée")).toBeVisible();
  expect((await emails("sophie@exemple.fr")).at(-1)!.subject).toContain("pense à toi");
  await sophie.goto("/alertes");
  await expect(sophie.getByRole("heading", { name: "Ils gardent ton profil" })).toBeVisible();
  await shot(sophie, "alertes-vivier");
});

test("urgence : elle postule, il choisit, elle confirme, l'offre se ferme", async () => {
  await sophie.goto("/candidatures");
  await expect(sophie.getByRole("heading", { name: "Ils t’invitent à postuler" })).toBeVisible();
  await shot(sophie, "invitation");
  await sophie.getByRole("link", { name: "Serveur ou serveuse" }).first().click();
  await sophie.getByRole("button", { name: "Postuler" }).click();
  await sophie.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(sophie.getByText("Candidature : envoyée")).toBeVisible();

  await marie.goto(link((await emails("marie@exemple.fr")).at(-1)!));
  await expect(marie.getByText("Libre ce jour-là")).toBeVisible();
  await shot(marie, "candidat-libre");
  await marie.getByRole("button", { name: "Retenir" }).click();
  await marie.getByRole("button", { name: "Oui, retenir" }).click();
  await expect(marie.getByRole("heading", { name: "Retenues (1)" })).toBeVisible();
  expect((await emails("sophie@exemple.fr")).at(-1)!.textContent).toContain("confirme ta venue");
  await sophie.goto("/candidatures");
  await shot(sophie, "confirmer-venue");
  await sophie.getByRole("button", { name: "Je confirme ma venue" }).first().click();
  await expect(sophie.getByText("Tu as confirmé ta venue.")).toBeVisible();
  expect((await emails("marie@exemple.fr")).at(-1)!.subject).toContain("Sophie confirme");
  await marie.reload();
  await expect(marie.getByText("A confirmé sa venue")).toBeVisible();
  await expect(marie.getByText("Pourvue", { exact: true })).toBeVisible();
  await shot(marie, "venue-confirmee");
});

test("mission : elle annule, l'établissement est prévenu", async () => {
  await sophie.getByRole("link", { name: "Voir ma mission" }).click();
  await expect(sophie.getByRole("heading", { name: /^Demain, 18/ })).toBeVisible();
  await expect(sophie.getByRole("button", { name: "J’arrive" })).toHaveCount(0);
  await shot(sophie, "mission-demain");
  const morning = async () => (await sophie.request.get("/api/cron/alertes", { headers: { authorization: `Bearer ${openEnv.CRON_SECRET}` } })).json();
  expect(await morning()).toMatchObject({ reminders: 1 });
  expect((await emails("sophie@exemple.fr")).at(-1)!.subject).toContain("Demain : Serveur ou serveuse");
  expect(await morning()).toMatchObject({ reminders: 0 });
  await sophie.getByRole("button", { name: "Je ne peux plus venir" }).click();
  await sophie.getByRole("button", { name: "Confirmer l’annulation" }).click();
  await expect(sophie.getByText("Il faut choisir une raison.")).toBeVisible();
  await sophie.getByText("J’ai un empêchement").click();
  await shot(sophie, "mission-annuler");
  await sophie.getByRole("button", { name: "Confirmer l’annulation" }).click();
  await expect(sophie.getByText("Mission annulée par toi.")).toBeVisible();
  const mail = (await emails("marie@exemple.fr")).at(-1)!;
  expect(mail.subject).toContain("Sophie ne vient plus");
  expect(mail.textContent).toContain("un empêchement");
  await marie.reload();
  await expect(marie.getByText("Ne peut plus venir.")).toBeVisible();
  await shot(marie, "mission-annulee");
  await marie.getByRole("button", { name: "Contester l’annulation" }).click();
  await marie.getByRole("button", { name: "Envoyer" }).click();
  await expect(marie.getByText("Il faut écrire une phrase.")).toBeVisible();
  await marie.getByLabel("Pourquoi n’êtes-vous pas d’accord ?").fill("Le contrat était signé.");
  await shot(marie, "contester");
  await marie.getByRole("button", { name: "Envoyer" }).click();
  await expect(marie.getByText("Votre réponse :")).toBeVisible();
  expect((await emails("sophie@exemple.fr")).at(-1)!.subject).toContain("conteste ton annulation");
  await sophie.reload();
  await expect(sophie.getByText("« Le contrat était signé. »")).toBeVisible();
});

test("mission : elle pointe, l'établissement voit ses heures", async () => {
  await marie.goto("/etablissement");
  await marie.getByRole("link", { name: /Republier/ }).first().click();
  await marie.getByLabel("Début").fill(inDays(0));
  await marie.getByRole("button", { name: "Publier sans rien changer d’autre" }).click();
  await expect(marie.getByText("Votre offre est en ligne.")).toBeVisible();
  await sophie.goto("/offres");
  await sophie.getByRole("link", { name: "Serveur ou serveuse" }).first().click();
  await sophie.getByRole("button", { name: "Postuler" }).click();
  await sophie.getByRole("button", { name: "Envoyer ma candidature" }).click();
  await expect(sophie.getByText("Candidature : envoyée")).toBeVisible();
  await marie.goto(link((await emails("marie@exemple.fr")).at(-1)!));
  await marie.getByRole("button", { name: "Retenir" }).click();
  await marie.getByRole("button", { name: "Oui, retenir" }).click();
  await expect(marie.getByText("N’a pas encore confirmé sa venue")).toBeVisible();
  await sophie.goto("/candidatures");
  await sophie.getByRole("button", { name: "Je confirme ma venue" }).first().click();
  await expect(sophie.getByRole("link", { name: "Voir ma mission" })).toHaveCount(2); // avec celle qu'elle a annulée
  expect((await emails("marie@exemple.fr")).at(-1)!.textContent).toContain("reste en ligne");

  // Le lendemain, rien de pointé : l'établissement signale une absence, elle répond, il revient dessus.
  await fetch(`${FAUX}/test/decaler?jours=-1`);
  await marie.reload();
  await marie.getByRole("button", { name: /Signaler une absence/ }).click();
  await shot(marie, "absence-signaler");
  await marie.getByRole("button", { name: /^Oui, signaler/ }).click();
  await expect(marie.getByText(/Absence signalée/)).toBeVisible();
  const absence = (await emails("sophie@exemple.fr")).at(-1)!;
  expect(absence.subject).toContain("signale ton absence");
  await sophie.goto(link(absence));
  await shot(sophie, "absence");
  await sophie.getByRole("button", { name: "Je ne suis pas d’accord" }).click();
  await sophie.getByLabel("Que s’est-il passé ?").fill("J’ai travaillé, j’ai oublié de pointer.");
  await sophie.getByRole("button", { name: "Envoyer" }).click();
  await expect(sophie.getByText("Ta réponse :")).toBeVisible();
  await marie.reload();
  await expect(marie.getByText(/j’ai oublié de pointer/)).toBeVisible();
  await shot(marie, "absence-reponse");
  await marie.getByRole("button", { name: "Cette personne est bien venue" }).click();
  await expect(marie.getByText(/Absence signalée/)).toHaveCount(0);
  await fetch(`${FAUX}/test/decaler?jours=1`);

  await sophie.goto("/profil");
  await sophie.getByRole("link", { name: "Mes missions" }).click();
  await shot(sophie, "missions");
  await sophie.getByRole("link", { name: /C’est aujourd’hui/ }).click();
  await shot(sophie, "mission-jour");
  await sophie.getByRole("button", { name: "J’arrive" }).click();
  await expect(sophie.getByText(/En service depuis/)).toBeVisible();
  await shot(sophie, "mission-en-cours");
  await marie.reload();
  await expect(marie.getByText(/En service depuis/)).toBeVisible();
  await shot(marie, "mission-en-service");

  await sophie.getByRole("button", { name: "J’ai fini" }).click();
  await expect(sophie.getByLabel("Aucune")).toBeChecked(); // l'offre paie tout le service
  await sophie.getByText("30 min", { exact: true }).click();
  await shot(sophie, "mission-pause");
  await sophie.getByRole("button", { name: "Confirmer mon départ" }).click();
  await expect(sophie.getByText("La pause est plus longue que le service.")).toBeVisible();
  await sophie.getByText("Aucune", { exact: true }).click();
  await sophie.getByRole("button", { name: "Confirmer mon départ" }).click();
  await expect(sophie.getByRole("heading", { name: "Tes heures" })).toBeVisible();
  await sophie.getByRole("button", { name: /Touché par erreur/ }).click();
  await expect(sophie.getByRole("button", { name: "J’arrive" })).toBeVisible();

  await sophie.getByRole("button", { name: /Écrire mes heures/ }).click();
  await sophie.getByLabel("Arrivée").fill("00:00");
  await sophie.getByLabel("Départ").fill("00:01");
  await sophie.getByText("Aucune", { exact: true }).click();
  await shot(sophie, "mission-oubli");
  await sophie.getByRole("button", { name: "Enregistrer mes heures" }).click();
  await expect(sophie.getByText(/écrit après coup/)).toBeVisible();
  await expect(sophie.getByRole("button", { name: "J’arrive" })).toHaveCount(0);
  await shot(sophie, "mission-finie");
  await marie.reload();
  await expect(marie.getByText(/écrit après coup/)).toBeVisible();
  await shot(marie, "mission-heures");
});

test("heures : il corrige, elle dit non, l'admin lit, il garde le pointage", async () => {
  await marie.goto("/etablissement");
  await shot(marie, "offres-a-valider");
  await marie.getByRole("link", { name: /1 service à valider/ }).click();
  await marie.getByRole("button", { name: "Corriger", exact: true }).click();
  await expect(marie.getByLabel("Arrivée")).toHaveValue("00:00");
  await marie.getByLabel("Pourquoi ?").fill("Départ plus tard");
  await marie.getByRole("button", { name: "Envoyer la correction" }).click();
  await expect(marie.getByText("Ce sont les mêmes heures. Il suffit de valider.")).toBeVisible();
  await marie.getByLabel("Départ").fill("00:02");
  await shot(marie, "heures-corriger");
  await marie.getByRole("button", { name: "Envoyer la correction" }).click();
  await expect(marie.getByText("Correction à accepter")).toBeVisible();
  const mail = (await emails("sophie@exemple.fr")).at(-1)!;
  expect(mail.subject).toContain("a corrigé tes heures");
  await sophie.goto(link(mail));
  await shot(sophie, "heures-corrigees");
  await sophie.getByRole("button", { name: "Pas d’accord" }).click();
  await sophie.getByLabel("Qu’est-ce qui ne va pas ?").fill("Je suis partie avant.");
  await shot(sophie, "heures-desaccord");
  await sophie.getByRole("button", { name: "Envoyer" }).click();
  await expect(sophie.getByText("Désaccord", { exact: true })).toBeVisible();
  expect((await emails("marie@exemple.fr")).at(-1)!.subject).toContain("n’est pas d’accord avec vos heures");

  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { name: "Désaccords (2)" })).toBeVisible();
  await expect(admin.getByText("« Je suis partie avant. »")).toBeVisible();
  await shot(admin, "admin-desaccords");

  await marie.reload();
  await expect(marie.getByText("« Je suis partie avant. »")).toBeVisible();
  await shot(marie, "heures-reponse");
  await marie.getByRole("button", { name: "Garder le pointage" }).click();
  await expect(marie.getByText("Heures validées")).toBeVisible();
  await sophie.reload();
  await expect(sophie.getByText("Heures validées")).toBeVisible();
  await expect(sophie.getByRole("button", { name: "Pas d’accord" })).toHaveCount(0);
  await shot(sophie, "heures-validees");
});

test("cacher son profil, et arrêter les alertes sans se connecter", async () => {
  const offer = link((await emails("sophie@exemple.fr")).find(({ subject }) => subject.startsWith("Urgent"))!);
  await sophie.goto(offer);
  await sophie.getByRole("button", { name: "Cacher mon profil à cet établissement" }).click();
  await sophie.getByRole("button", { name: /^Oui/ }).click();
  await expect(sophie.getByText("Ton profil est caché à cet établissement.")).toBeVisible();
  await shot(sophie, "offre-bloquee");
  await marie.reload();
  await expect(marie.getByRole("heading", { name: "Sophie" })).toHaveCount(0);
  await marie.goto("/etablissement/vivier");
  await expect(marie.getByText("Personne pour l’instant.")).toBeVisible();
  await sophie.goto("/alertes");
  await shot(sophie, "alertes-blocage");
  await sophie.getByRole("button", { name: "Débloquer" }).click();
  await expect(sophie.getByRole("button", { name: "Débloquer" })).toHaveCount(0);

  const mail = (await emails("sophie@exemple.fr")).find(({ subject }) => subject.startsWith("Urgent"))!;
  await admin.goto(mail.textContent.match(/https?:\S+arreter\S+/)![0]); // n'importe quel téléphone
  await admin.getByRole("button", { name: "Arrêter les alertes" }).click();
  await expect(admin.getByText("C’est arrêté")).toBeVisible();
  await shot(admin, "alertes-arretees");
  await sophie.reload();
  await expect(sophie.getByLabel(/offres urgentes/)).not.toBeChecked();
});

test("export, déconnexion et suppression du compte", async () => {
  await sophie.goto("/compte");
  const [download] = await Promise.all([sophie.waitForEvent("download"), sophie.getByRole("link", { name: "Télécharger" }).click()]);
  expect(download.suggestedFilename()).toBe("mes-donnees.json");
  await fetch(`${FAUX}/test/decaler?jours=1`);
  await sophie.reload();
  await expect(sophie.getByText(/Une mission est prévue/)).toBeVisible();
  await sophie.getByLabel("Je veux supprimer ce compte pour toujours.").check();
  await sophie.getByRole("button", { name: "Supprimer le compte" }).click();
  await sophie.waitForURL("**/offres");
  await sophie.goto("/candidatures");
  await expect(sophie).toHaveURL(/connexion/);
  const left = (await emails("marie@exemple.fr")).at(-1)!;
  expect(left.subject).toContain("Sophie ne vient plus");
  expect(left.textContent).toContain("compte supprimé");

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
