"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { openDatabase } from "@/lib/base";
import { getLegal, getProduct } from "@/lib/config";
import { findDiscrimination } from "@/lib/discrimination";
import { sendEmail } from "@/lib/email";
import {
  newApplicationEmail, reviewEmail, statusEmail, toReviewEmail, type Email,
} from "@/lib/email-modeles";
import { establishmentSchema, jobSchema, parseForm, type FormState } from "@/lib/formulaires";
import { fingerprint } from "@/lib/jeton";
import { callAsUser, currentUser, RuleError } from "@/lib/session";
import { checkSiret } from "@/lib/siret";
import type { ApplicationStatus } from "@/lib/types";

const MESSAGES: Record<string, string> = {
  PROFIL_REQUIS: "Crée d’abord ton profil candidat.",
  OFFRE_FERMEE: "Cette offre n’est plus disponible.",
  DEJA_POSTULE: "Tu as déjà postulé à cette offre.",
  AUTRE_ROLE: "Ce compte est un compte candidat. Utilisez une autre adresse e-mail pour recruter.",
  SIRET_INVALIDE: "Ce SIRET n’existe pas : un chiffre est sans doute faux.",
  SIRET_DEJA_INSCRIT: "Cet établissement est déjà inscrit. Demandez l’accès à la personne qui gère le compte.",
  DEJA_UN_ETABLISSEMENT: "Votre compte a déjà un établissement.",
  ETABLISSEMENT_NON_VALIDE: "Votre établissement n’est pas encore validé. Enregistrez un brouillon en attendant.",
  DATE_PASSEE: "La date de début est déjà passée.",
  OFFRE_FIGEE: "Cette offre est déjà publiée, elle ne peut plus changer. Retirez-la et créez-en une autre.",
  STATUT_INTERDIT: "Cette candidature a déjà reçu une réponse.",
  COMPTE_SUSPENDU: "Ce compte est suspendu.",
};

function explain(error: unknown, fallback: string) {
  if (error instanceof RuleError) return MESSAGES[error.message] ?? fallback;
  console.error(fallback, error);
  return fallback;
}

type Mailer = {
  config: NonNullable<ReturnType<typeof getProduct>>;
  legal: NonNullable<ReturnType<typeof getLegal>>;
  database: ReturnType<typeof openDatabase>;
};

/** L'action est déjà enregistrée : un e-mail en panne est noté, il n'annule rien. */
async function notify(work: (mailer: Mailer) => Promise<{ to: string; content: Email }[]>) {
  const config = getProduct();
  const legal = getLegal();
  if (!config || !legal) return;
  try {
    const messages = await work({ config, legal, database: openDatabase(config) });
    const results = await Promise.allSettled(messages.map(({ to, content }) => sendEmail(config, to, content)));
    for (const result of results) {
      if (result.status === "rejected") console.error("E-mail non envoyé :", result.reason);
    }
  } catch (error) {
    console.error("Notification impossible :", error);
  }
}

const notifyCandidates = (applications: string[]) =>
  notify(async ({ config, legal, database }) => {
    const mails = await Promise.all(applications.map((id) => database.applicationMail(id)));
    return mails.flatMap((mail) => {
      const content = statusEmail({ ...mail, url: `${config.SITE_URL}/candidatures`, editor: legal.LEGAL_NAME });
      return content ? [{ to: mail.candidateEmail, content }] : [];
    });
  });

// ------------------------------------------------------------------ Candidat

export async function apply(job: string, _previous: FormState, data: FormData): Promise<FormState> {
  const message = String(data.get("message") ?? "").trim();
  if (message.length > 600) {
    return { status: "failed", message: "Ton message est trop long : 600 caractères au maximum.", values: { message } };
  }
  let id: string;
  try {
    id = await callAsUser<string>("apply_to_job", { p_job: job, p_message: message || null });
  } catch (error) {
    return { status: "failed", message: explain(error, "Ta candidature n’est pas partie. Réessaie dans une minute."), values: { message } };
  }
  await notify(async ({ config, legal, database }) => {
    const mail = await database.applicationMail(id);
    const url = `${config.SITE_URL}/etablissement/offres/${mail.jobId}`;
    return mail.memberEmails.map((to) => ({ to, content: newApplicationEmail({ ...mail, url, editor: legal.LEGAL_NAME }) }));
  });
  revalidatePath(`/offres/${job}`);
  return { status: "done" };
}

export async function withdraw(application: string): Promise<FormState> {
  try {
    await callAsUser("withdraw_application", { p_application: application });
  } catch (error) {
    return { status: "failed", message: explain(error, "Ta candidature n’est pas retirée. Réessaie dans une minute.") };
  }
  revalidatePath("/candidatures");
  return { status: "done" };
}

// ------------------------------------------------------------------ Établissement

export async function createEstablishment(_previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(establishmentSchema, data);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  const fallback = "Votre établissement n’est pas enregistré. Réessayez dans une minute.";
  const input = form.value;
  const config = getProduct();
  const user = await currentUser();
  if (!config || !user) return { status: "failed", message: "Votre session a expiré. Reconnectez-vous.", values: form.values };
  let id: string;
  try {
    const database = openDatabase(config);
    if (!(await database.isAllowed(fingerprint(config.APP_SECRET, "etablissement", user), 10, 3600))) {
      return { status: "failed", message: "Trop d’essais. Réessayez dans une heure.", values: form.values };
    }
    id = await callAsUser<string>("create_establishment", {
      p_first_name: input.firstName, p_name: input.name, p_siret: input.siret, p_city: input.city,
      p_address: input.address, p_phone: input.phone, p_cuisine: input.cuisine, p_district: input.district,
    });
  } catch (error) {
    const message = explain(error, fallback);
    if (error instanceof RuleError && error.message.startsWith("SIRET")) {
      return { status: "invalid", errors: { siret: message }, values: form.values };
    }
    return { status: "failed", message, values: form.values };
  }
  await notify(async ({ legal, database }) => {
    await database.saveEstablishmentCheck(id, await checkSiret(input.siret));
    return [{
      to: legal.LEGAL_EMAIL,
      content: toReviewEmail({ name: input.name, url: `${config.SITE_URL}/admin`, editor: legal.LEGAL_NAME }),
    }];
  });
  redirect("/etablissement");
}

export type JobState = FormState & { warning?: { reason: string; term: string }[] };

export async function saveJob(_previous: JobState, data: FormData): Promise<JobState> {
  const publish = data.get("intention") === "publier";
  const form = parseForm(jobSchema, data);
  if (!form.ok) return { status: "invalid", errors: form.errors };
  const job = form.value;
  const warning = findDiscrimination(job.description, job.schedule, job.dress);
  if (publish && warning.length > 0 && data.get("relu") !== "on") return { status: "invalid", warning };

  const id = data.get("id");
  try {
    await callAsUser("save_job", {
      p_id: typeof id === "string" && id ? id : null,
      p_skill: job.skill, p_contract: job.contract, p_starts_on: job.startsOn, p_ends_on: job.endsOn,
      p_schedule: job.schedule, p_weekly_hours: job.weeklyHours, p_pay_amount: job.payAmount,
      p_pay_unit: job.payUnit, p_meal: job.meal, p_tips: job.tips, p_housing: job.housing,
      p_dress: job.dress, p_contact_name: job.contactName, p_description: job.description,
      p_flagged_terms: warning.map((item) => item.term), p_publish: publish,
    });
  } catch (error) {
    if (error instanceof RuleError && error.message === "SALAIRE_TROP_BAS") {
      const minimum = await callAsUser<number>("minimum_pay", {
        p_unit: job.payUnit, p_weekly_hours: job.weeklyHours, p_on: job.startsOn,
      });
      const amount = Number(minimum).toLocaleString("fr-FR", { minimumFractionDigits: 2 });
      return {
        status: "invalid",
        errors: {
          payAmount: `C’est sous le SMIC. Le minimum est de ${amount} € brut ${job.payUnit === "heure" ? "de l’heure" : `par mois pour ${String(job.weeklyHours).replace(".", ",")} h par semaine`}.`,
        },
      };
    }
    const message = explain(error, "Votre offre n’est pas enregistrée. Réessayez dans une minute.");
    if (error instanceof RuleError && error.message === "DATE_PASSEE") return { status: "invalid", errors: { startsOn: message } };
    return { status: "failed", message };
  }
  redirect(`/etablissement?offre=${publish ? "publiee" : "brouillon"}`);
}

export async function closeJob(job: string, status: "pourvue" | "retiree"): Promise<FormState> {
  let refused: string[];
  try {
    refused = await callAsUser<string[]>("close_job", { p_job: job, p_status: status });
  } catch (error) {
    return { status: "failed", message: explain(error, "L’offre n’est pas fermée. Réessayez dans une minute.") };
  }
  await notifyCandidates(refused);
  revalidatePath("/", "layout");
  return { status: "done" };
}

export async function moveApplication(application: string, status: ApplicationStatus): Promise<FormState> {
  try {
    await callAsUser("move_application", { p_application: application, p_status: status });
  } catch (error) {
    return { status: "failed", message: explain(error, "Le changement n’est pas enregistré. Réessayez dans une minute.") };
  }
  await notifyCandidates([application]);
  revalidatePath("/etablissement", "layout");
  return { status: "done" };
}

/** Appelée par le navigateur quand la liste s'affiche vraiment, pas lors d'un préchargement. */
export async function markSeen(applications: string[]) {
  for (const id of applications.slice(0, 200)) {
    try {
      await callAsUser("move_application", { p_application: id, p_status: "vue" });
    } catch (error) {
      if (!(error instanceof RuleError)) console.error("Candidature non marquée vue :", error);
    }
  }
}

// ------------------------------------------------------------------ Admin

export async function reviewEstablishment(id: string, approve: boolean): Promise<FormState> {
  try {
    await callAsUser("review_establishment", { p_establishment: id, p_approve: approve });
  } catch (error) {
    return { status: "failed", message: explain(error, "La décision n’est pas enregistrée. Réessayez dans une minute.") };
  }
  await notify(async ({ config, legal, database }) => {
    const { name, memberEmails } = await database.establishmentMail(id);
    const content = reviewEmail({
      name, approved: approve, url: `${config.SITE_URL}/etablissement`, contact: legal.LEGAL_EMAIL, editor: legal.LEGAL_NAME,
    });
    return memberEmails.map((to) => ({ to, content }));
  });
  revalidatePath("/admin");
  return { status: "done" };
}
