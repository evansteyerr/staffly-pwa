import { z } from "zod";

const required = z.string().trim().min(1);

const serviceSchema = z.object({
  SITE_URL: z.url().transform((url) => url.replace(/\/+$/, "")),
  APP_SECRET: z.string().min(32),
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: required,
  BREVO_API_KEY: required,
  BREVO_API_URL: z.url().default("https://api.brevo.com"),
  EMAIL_FROM: z.email(),
});

/** Informations légales de l'éditeur. Hors du code, car ce dépôt est public. */
const legalSchema = z.object({
  LEGAL_NAME: required,
  LEGAL_STATUS: required,
  LEGAL_ADDRESS: required,
  LEGAL_EMAIL: z.email(),
  LEGAL_PHONE: required,
  LEGAL_DIRECTOR: required,
});

export type ServiceConfig = z.infer<typeof serviceSchema>;
export type LegalConfig = z.infer<typeof legalSchema>;

export function getLegal(): LegalConfig | null {
  const result = legalSchema.safeParse(process.env);
  return result.success ? result.data : null;
}

/** Version de test sur Vercel sans SITE_URL : on prend l'adresse de la branche. Jamais pour le site public. */
function rawSiteUrl() {
  const { SITE_URL, VERCEL_ENV, VERCEL_BRANCH_URL } = process.env;
  if (SITE_URL) return SITE_URL;
  return VERCEL_ENV === "preview" && VERCEL_BRANCH_URL ? `https://${VERCEL_BRANCH_URL}` : undefined;
}

/**
 * Null tant qu'il manque un réglage ou une information légale : le formulaire reste
 * alors fermé. On ne collecte aucune donnée sans pouvoir dire qui la collecte.
 */
export function getConfig(): ServiceConfig | null {
  const result = serviceSchema.safeParse({ ...process.env, SITE_URL: rawSiteUrl() });
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    console.warn(`Inscriptions fermées, réglages manquants ou invalides : ${names}`);
    return null;
  }
  if (!getLegal()) {
    console.warn("Inscriptions fermées : informations légales (LEGAL_*) incomplètes.");
    return null;
  }
  return result.data;
}

const productSchema = z.object({ SUPABASE_PUBLISHABLE_KEY: required, OFFRES_OUVERTES: z.literal("oui") });

/** Null tant que OFFRES_OUVERTES n'est pas « oui » : seules les pré-inscriptions existent. */
export function getProduct(): (ServiceConfig & z.infer<typeof productSchema>) | null {
  const product = productSchema.safeParse(process.env);
  if (!product.success) return null;
  const config = getConfig();
  return config && { ...config, ...product.data };
}

/** Clés des notifications (npx web-push generate-vapid-keys). Null : seuls les e-mails partent. */
export function getPush() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

/** Cookie de session : illisible par les scripts, envoyé seulement à notre site. */
export const cookieOptions = (url: string) =>
  ({ path: "/", sameSite: "lax", httpOnly: true, secure: url.startsWith("https:") }) as const;

export function siteUrl() {
  return (rawSiteUrl() ?? "http://localhost:3000").replace(/\/+$/, "");
}
