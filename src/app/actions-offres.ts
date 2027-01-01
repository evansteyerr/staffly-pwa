"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { today } from "@/lib/affichage";
import { openDatabase } from "@/lib/base";
import { getProduct } from "@/lib/config";
import { findDiscrimination } from "@/lib/discrimination";
import { confirmedEmail, newApplicationEmail, newMessageEmail, reviewEmail, toReviewEmail } from "@/lib/email-modeles";
import { establishmentSchema, jobSchema, parseForm, type FormState } from "@/lib/formulaires";
import { fingerprint } from "@/lib/jeton";
import { findTown, locateAddress } from "@/lib/lieu";
import { notify, notifyCandidates, sendAlerts } from "@/lib/notifier";
import { callAsUser, currentContext, currentUser, RuleError } from "@/lib/session";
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
  CONVERSATION_FERMEE: "Cette conversation est fermée.",
  ETABLISSEMENT_BLOQUE: "Tu as caché ton profil à cet établissement. Débloque-le dans tes alertes pour postuler.",
  MISSION_CONFIRMEE: "Ta venue est confirmée. Pour annuler, ouvre ta mission.",
  COMPTE_SUSPENDU: "Ce compte est suspendu.",
};

function explain(error: unknown, fallback: string) {
  if (error instanceof RuleError) return MESSAGES[error.message] ?? fallback;
  console.error(fallback, error);
  return fallback;
}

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
    const mail = await database.applicationMail(id, "applications");
    const url = `${config.SITE_URL}/etablissement/offres/${mail.jobId}`;
    const content = newApplicationEmail({ ...mail, url, editor: legal.LEGAL_NAME });
    return mail.members.map(({ id: profile, email: to }) => ({ to, profile, content, url }));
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

/** La personne retenue confirme : une offre urgente se ferme, et les autres ont leur réponse. */
export async function confirmComing(application: string): Promise<FormState> {
  let refused: string[];
  try {
    refused = await callAsUser<string[]>("confirm_application", { p_application: application });
  } catch (error) {
    return { status: "failed", message: explain(error, "Ta confirmation n’est pas partie. Réessaie dans une minute.") };
  }
  await notify(async ({ config, legal, database }) => {
    const mail = await database.applicationMail(application, "applications");
    const url = `${config.SITE_URL}/etablissement/offres/${mail.jobId}`;
    const content = confirmedEmail({ ...mail, url, editor: legal.LEGAL_NAME });
    return mail.members.map(({ id: profile, email: to }) => ({ to, profile, content, url }));
  });
  await notifyCandidates(refused);
  revalidatePath("/", "layout");
  return { status: "done" };
}

/** Renvoie true si c'est enregistré. */
export async function setFavorite(job: string, on: boolean): Promise<boolean> {
  try {
    await callAsUser("set_favorite", { p_job: job, p_on: on });
    return true;
  } catch (error) {
    if (!(error instanceof RuleError)) console.error("Favori non enregistré :", error);
    return false;
  }
}

// ------------------------------------------------------------------ Messages

export async function sendMessage(application: string, _previous: FormState, data: FormData): Promise<FormState> {
  const body = String(data.get("body") ?? "").trim();
  if (!body) return { status: "idle" };
  const values = { body };
  if (body.length > 2000) return { status: "failed", message: "Message trop long : 2 000 caractères au maximum.", values };
  let first: boolean;
  try {
    first = await callAsUser<boolean>("send_message", { p_application: application, p_body: body });
  } catch (error) {
    return { status: "failed", message: explain(error, "Le message n’est pas parti. Il faut réessayer dans une minute."), values };
  }
  if (first) {
    const fromCandidate = (await currentContext())?.role === "candidat";
    await notify(async ({ config, legal, database }) => {
      const mail = await database.applicationMail(application, "messages");
      const url = `${config.SITE_URL}/messages/${application}`;
      const content = newMessageEmail({
        from: fromCandidate ? mail.firstName : mail.establishment, skill: mail.skill, toCandidate: !fromCandidate,
        url, editor: legal.LEGAL_NAME,
      });
      const people = fromCandidate ? mail.members : mail.candidate ? [mail.candidate] : [];
      return people.map(({ id: profile, email: to }) => ({ to, profile, content, url }));
    });
  }
  revalidatePath(`/messages/${application}`);
  return { status: "done" };
}

export async function readMessages(application: string) {
  try {
    await callAsUser("read_messages", { p_application: application });
  } catch (error) {
    console.error("Messages non marqués lus :", error);
  }
}

// ------------------------------------------------------------------ Établissement

export async function savePhoto(_previous: FormState, data: FormData): Promise<FormState> {
  const file = data.get("photo");
  const failed: FormState = { status: "failed", message: "La photo n’est pas enregistrée. Réessayez dans une minute." };
  if (!(file instanceof File) || file.size === 0) return { status: "failed", message: "Choisissez une photo." };
  const establishment = (await currentContext())?.establishment;
  const config = getProduct();
  if (!establishment || !config) return failed;
  let image: Buffer;
  try {
    // Ré-encodée ici : on retire la position GPS et tout ce qui n'est pas l'image.
    image = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 })
      .rotate().resize(1200, 800, { fit: "cover", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
  } catch {
    return { status: "failed", message: "Ce fichier n’est pas une photo lisible. Essayez en JPEG ou PNG." };
  }
  const database = openDatabase(config);
  const path = `${establishment.id}/${crypto.randomUUID()}.jpg`;
  try {
    await database.savePhoto(path, image);
    const old = await callAsUser<string | null>("set_photo", { p_photo: path });
    if (old) await database.removePhoto(old).catch((error) => console.error("Ancienne photo non effacée :", error));
  } catch (error) {
    console.error("Photo non enregistrée :", error);
    return failed;
  }
  revalidatePath("/", "layout");
  return { status: "done", message: "Photo enregistrée." };
}

export async function createEstablishment(_previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(establishmentSchema, data);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  const fallback = "Votre établissement n’est pas enregistré. Réessayez dans une minute.";
  const input = form.value;
  const config = getProduct();
  const user = await currentUser();
  if (!config || !user) return { status: "failed", message: "Votre session a expiré. Reconnectez-vous.", values: form.values };
  const town = await findTown(input.city, input.postcode);
  if (!town) {
    return { status: "invalid", errors: { postcode: "Ce code postal n’est pas celui de cette ville. Vérifiez les deux, sans CEDEX." }, values: form.values };
  }
  let id: string;
  try {
    const database = openDatabase(config);
    if (!(await database.isAllowed(fingerprint(config.APP_SECRET, "etablissement", user), 10, 3600))) {
      return { status: "failed", message: "Trop d’essais. Réessayez dans une heure.", values: form.values };
    }
    id = await callAsUser<string>("create_establishment", {
      p_first_name: input.firstName, p_name: input.name, p_siret: input.siret, p_city: town.city, p_postcode: input.postcode,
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
    const [check, point] = await Promise.all([
      checkSiret(input.siret),
      locateAddress(input.address, town.place),
    ]);
    await database.saveEstablishmentCheck(id, check);
    if (point) await database.setSitePosition(id, point);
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
  if (data.get("contract") !== "extra") data.set("serviceHours", ""); // champ alors masqué
  const form = parseForm(jobSchema, data);
  if (!form.ok) return { status: "invalid", errors: form.errors };
  const job = form.value;
  if (job.urgent && job.startsOn > today(2)) {
    return { status: "invalid", errors: { urgent: "Décochez « Urgent » ou choisissez un début d’ici après-demain." } };
  }
  const warning = findDiscrimination(job.description, job.schedule, job.dress);
  if (publish && warning.length > 0 && data.get("relu") !== "on") return { status: "invalid", warning };

  const id = data.get("id");
  let saved: string;
  try {
    saved = await callAsUser<string>("save_job", {
      p_id: typeof id === "string" && id ? id : null,
      p_skill: job.skill, p_contract: job.contract, p_starts_on: job.startsOn, p_ends_on: job.endsOn,
      p_shift: job.shift, p_schedule: job.schedule, p_service_hours: job.serviceHours, p_urgent: job.urgent, p_weekly_hours: job.weeklyHours, p_pay_amount: job.payAmount,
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
  if (publish && job.urgent) {
    // L'offre est en ligne : une alerte en panne ne doit pas faire croire le contraire.
    await sendAlerts(saved, 100).catch((error) => console.error("Alertes urgentes impossibles :", error));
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
