import { z } from "zod";
import { scheduleConflict } from "./horaires";
import { CONTRATS, EXPERIENCES, SERVICES, keys, METIERS } from "./metiers";
import { firstNameCase } from "./noms";

export type FormState = {
  status: "idle" | "invalid" | "failed" | "done";
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string | string[]>;
};

const skillId = (message: string) =>
  z.enum(METIERS.map((metier) => metier.id) as [string, ...string[]], message);
const text = (min: number, max: number, message: string) => z.string().trim().min(min, message).max(max, message);
const optional = (max: number) =>
  z.string().trim().max(max, `${max} caractères au maximum.`).transform((value) => value || null);
const postcode = (message: string) =>
  z.string().transform((value) => value.replace(/\s/g, "")).pipe(z.string().regex(/^[0-9]{5}$/, message));
const checkbox = z.string().optional().transform((value) => value === "on");
const phone = (message: string) =>
  z.string().transform((value) => value.replace(/[\s.()-]/g, "")).pipe(z.string().regex(/^\+?[0-9]{9,15}$/, message));
/** Accepte « 13,50 » comme « 13.50 ». */
const number = (message: string) =>
  z.string().transform((value) => value.replace(/\s/g, "").replace(",", "."))
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, message)).transform(Number);
const date = (message: string) => z.iso.date(message);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Cette adresse semble incomplète. Exemple : prenom@exemple.fr.")),
});

export const profileSchema = z.object({
  firstName: text(1, 60, "Écris ton prénom.").transform(firstNameCase),
  city: text(2, 80, "Écris le nom de ta ville."),
  postcode: postcode("Un code postal compte 5 chiffres."),
  skills: z.array(skillId("Choisis un métier de la liste.")).min(1, "Choisis au moins un métier."),
  experience: z.enum(keys(EXPERIENCES), "Choisis ton expérience."),
  phone: z.union([z.literal("").transform(() => null), phone("Vérifie ton numéro. Exemple : 06 12 34 56 78.")]),
  about: optional(600),
  adult: z.literal("on", "Réservé aux 18 ans et plus. Coche la case si c’est ton cas."),
});

export const establishmentSchema = z.object({
  firstName: text(1, 60, "Écrivez votre prénom.").transform(firstNameCase),
  name: text(2, 120, "Écrivez le nom de votre établissement."),
  siret: z.string().transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[0-9]{14}$/, "Un SIRET compte 14 chiffres. Il figure sur votre Kbis ou vos factures.")),
  address: text(5, 200, "Écrivez l’adresse de l’établissement."),
  city: text(2, 80, "Écrivez le nom de votre ville."),
  postcode: postcode("Un code postal compte 5 chiffres."),
  district: optional(80),
  phone: phone("Vérifiez le numéro. Exemple : 02 97 00 00 00."),
  cuisine: optional(80),
});

export const jobSchema = z
  .object({
    skill: skillId("Choisissez un poste."),
    contract: z.enum(keys(CONTRATS), "Choisissez un contrat."),
    startsOn: date("Choisissez une date de début."),
    endsOn: z.union([z.literal("").transform(() => null), date("Vérifiez la date de fin.")]),
    shift: z.enum(keys(SERVICES), "Choisissez un service."),
    schedule: optional(200),
    serviceHours: z.union([z.literal("").transform(() => null), number("Écrivez un nombre d’heures. Exemple : 5,5.")]),
    urgent: checkbox,
    weeklyHours: z.union([z.literal("").transform(() => null), number("Écrivez un nombre d’heures. Exemple : 39.")]),
    payAmount: number("Écrivez le salaire en chiffres. Exemple : 13,50."),
    payUnit: z.enum(["heure", "mois"], "Choisissez : par heure ou par mois."),
    meal: checkbox,
    tips: checkbox,
    housing: checkbox,
    dress: optional(200),
    contactName: text(1, 80, "Indiquez la personne à contacter."),
    description: optional(2000),
  })
  .superRefine((job, context) => {
    const add = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
    if (job.endsOn && job.endsOn < job.startsOn) add("endsOn", "La fin doit être après le début.");
    if (job.shift === "autre" && !job.schedule) add("schedule", "Précisez les horaires. Exemple : 6 h à 10 h.");
    if (job.contract === "extra" && (job.serviceHours === null || job.serviceHours < 0.5 || job.serviceHours > 12)) {
      add("serviceHours", "Indiquez les heures payées, entre 0,5 et 12. Exemple : 5,5.");
    }
    const conflict = scheduleConflict(job);
    if (conflict) add(conflict.field, conflict.message);
    if (job.payUnit === "mois" && job.weeklyHours === null) {
      add("weeklyHours", "Pour un salaire au mois, indiquez les heures par semaine.");
    }
    if (job.weeklyHours !== null && (job.weeklyHours < 1 || job.weeklyHours > 48)) {
      add("weeklyHours", "Entre 1 et 48 heures par semaine.");
    }
  });
/** Une case absente vaut « non ». */
export const settingsSchema = z.object({
  offers: checkbox, urgent: checkbox, night: checkbox, applications: checkbox, messages: checkbox,
  radius: z.enum(["5", "10", "20", "50"]).default("20").transform(Number),
});
export type JobInput = z.infer<typeof jobSchema>;

/** Lit un formulaire : ce qui a été saisi, puis soit la valeur vérifiée, soit les erreurs. */
export function parseForm<T extends z.ZodType>(schema: T, data: FormData, lists: string[] = []) {
  const values: Record<string, string | string[]> = {};
  for (const name of new Set(data.keys())) {
    if (name.startsWith("$")) continue; // champs internes de React
    const all = data.getAll(name).filter((value) => typeof value === "string").map((value) => value.slice(0, 3000));
    values[name] = lists.includes(name) ? all : (all[0] ?? "");
  }
  for (const name of lists) values[name] ??= [];
  const result = schema.safeParse(values);
  if (result.success) return { ok: true as const, value: result.data as z.infer<T>, values };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { ok: false as const, errors, values };
}

/** Page où revenir après connexion. Seules nos propres pages sont acceptées. */
export function safeNext(value: unknown): string | null {
  return typeof value === "string" && /^\/(offres\/[0-9a-f-]{36}|etablissement|candidatures|messages|messages\/[0-9a-f-]{36}|missions|missions\/[0-9a-f-]{36}|profil|admin|alertes|disponibilites|etablissement\/vivier)$/.test(value)
    ? value
    : null;
}
