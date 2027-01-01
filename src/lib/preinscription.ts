import { z } from "zod";
import { NOM } from "./marque";

/** À changer dès que le texte de consentement change : on garde la preuve de ce qui a été accepté. */
export const CONSENT_VERSION = "2027-01-01";

export const ROLES = ["candidat", "etablissement"] as const;
export type Role = (typeof ROLES)[number];

export const TRADES = [
  { value: "salle", label: "Salle" },
  { value: "cuisine", label: "Cuisine" },
  { value: "bar", label: "Bar" },
  { value: "hotel", label: "Hôtel" },
] as const;

const email = (message: string) =>
  z.string().trim().toLowerCase().max(254, message).pipe(z.email(message));
const city = (message: string) => z.string().trim().min(2, message).max(80, message);
const checked = (message: string) => z.literal("on", message);

// Tutoiement pour les candidats, vouvoiement pour les établissements (SPEC partie 10).
const candidat = z.object({
  role: z.literal("candidat"),
  email: email("Vérifie ton e-mail. Il ressemble à prenom@exemple.fr."),
  city: city("Écris le nom de ta ville."),
  trade: z.enum(["salle", "cuisine", "bar", "hotel"], "Choisis un métier."),
  adult: checked(`${NOM} est réservé aux 18 ans et plus. Coche la case si c’est ton cas.`),
  consent: checked("Coche la case pour qu’on puisse t’écrire à l’ouverture."),
});

const etablissement = z.object({
  role: z.literal("etablissement"),
  email: email("Vérifiez votre e-mail. Il ressemble à contact@exemple.fr."),
  city: city("Écrivez le nom de votre ville."),
  establishmentName: z
    .string()
    .trim()
    .min(2, "Écrivez le nom de votre établissement.")
    .max(120, "Ce nom est trop long : 120 caractères au maximum."),
  consent: checked("Cochez la case pour que nous puissions vous écrire à l’ouverture."),
});

const schema = z.discriminatedUnion("role", [candidat, etablissement]);
export type Preinscription = z.infer<typeof schema>;

export type FieldErrors = Partial<
  Record<"email" | "city" | "trade" | "establishmentName" | "adult" | "consent", string>
>;

export function parsePreinscription(
  data: FormData,
): { ok: true; value: Preinscription } | { ok: false; errors: FieldErrors } {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  const result = schema.safeParse({
    role: text("role"),
    email: text("email"),
    city: text("city"),
    trade: text("trade"),
    establishmentName: text("establishmentName"),
    adult: text("adult"),
    consent: text("consent"),
  });
  if (result.success) return { ok: true, value: result.data };

  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof FieldErrors;
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}

/** Origine de la visite (affiche, flyer…). Tout ce qui est inattendu est ignoré. */
export function cleanSource(value: unknown): string | null {
  return typeof value === "string" && /^[a-z0-9-]{1,40}$/.test(value) ? value : null;
}
