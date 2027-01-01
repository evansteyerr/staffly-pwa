"use server";

import { revalidatePath } from "next/cache";
import { openDatabase } from "@/lib/base";
import { getProduct } from "@/lib/config";
import { invitationEmail } from "@/lib/email-modeles";
import { parseForm, settingsSchema, type FormState } from "@/lib/formulaires";
import { readToken } from "@/lib/jeton";
import { notify } from "@/lib/notifier";
import { isPushAddress } from "@/lib/push";
import { callAsUser, currentContext, RuleError } from "@/lib/session";
import type { LinkState } from "./actions";

const RETRY = "Ce n’est pas enregistré. Il faut réessayer dans une minute.";
const MESSAGES: Record<string, string> = {
  DEJA_INVITE: "Cette personne a déjà reçu cette invitation.",
  A_DEJA_POSTULE: "Cette personne a déjà postulé à cette offre.",
  MISSION_PREVUE: "Une mission est prévue chez eux. Annule-la d’abord dans Mes missions, pour qu’ils soient prévenus.",
  OFFRE_FERMEE: "Cette offre n’est plus en ligne.",
};

async function run(name: string, args: Record<string, unknown>, done?: string): Promise<FormState> {
  try {
    await callAsUser(name, args);
  } catch (error) {
    if (!(error instanceof RuleError)) console.error(`${name} impossible :`, error);
    return { status: "failed", message: (error instanceof RuleError && MESSAGES[error.message]) || RETRY };
  }
  revalidatePath("/", "layout");
  return { status: "done", message: done };
}

// ------------------------------------------------------------------ Disponibilités

/** Renvoient true si c'est enregistré. */
export async function setWeekSlot(weekday: number, shift: "midi" | "soir", on: boolean) {
  return (await run("set_week_slot", { p_weekday: weekday, p_shift: shift, p_free: on })).status === "done";
}
export async function setDaySlot(day: string, shift: "midi" | "soir", on: boolean) {
  return (await run("set_day_slot", { p_day: day, p_shift: shift, p_free: on })).status === "done";
}

// ------------------------------------------------------------------ Réglages

export async function saveSettings(_previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(settingsSchema, data);
  if (!form.ok) return { status: "failed", message: RETRY };
  const { offers, urgent, night, applications, messages, radius } = form.value;
  return run("save_notification_settings", {
    p_offers: offers, p_urgent: urgent, p_night: night, p_applications: applications, p_messages: messages, p_radius: radius,
  }, "C’est enregistré.");
}

/** Adresse donnée par le navigateur après l'accord de la personne. */
export async function savePush(subscription: { endpoint?: string; keys?: Record<string, string> }) {
  const { endpoint, keys } = subscription;
  if (!isPushAddress(endpoint) || !keys?.p256dh || !keys.auth) return false;
  return (await run("save_push", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth })).status === "done";
}

export const blockEstablishment = async (id: string, on: boolean) =>
  run("block_establishment", { p_establishment: id, p_on: on });
export const leavePool = async (id: string) => run("leave_pool", { p_establishment: id });

/** Lien des e-mails d'alerte : pas besoin de se connecter. */
export async function stopAlerts(token: string): Promise<LinkState> {
  const config = getProduct();
  if (!config) return { status: "failed" };
  const id = readToken(config.APP_SECRET, "alertes", token);
  if (!id) return { status: "expired" };
  try {
    await openDatabase(config).stopAlerts(id);
    return { status: "done" };
  } catch (error) {
    console.error("Arrêt des alertes impossible :", error);
    return { status: "failed" };
  }
}

// ------------------------------------------------------------------ Vivier

export const keepTalent = async (application: string) => run("save_talent", { p_application: application });
export const removeTalent = async (talent: string) => run("remove_talent", { p_talent: talent });

export async function saveNote(talent: string, _previous: FormState, data: FormData): Promise<FormState> {
  const note = String(data.get(`note-${talent}`) ?? "").trim();
  if (note.length > 500) return { status: "failed", message: "Note trop longue : 500 caractères au maximum." };
  return run("update_talent", { p_talent: talent, p_note: note }, "Note enregistrée.");
}

export async function inviteTalent(talent: string, job: string): Promise<FormState> {
  const result = await run("invite_talent", { p_talent: talent, p_job: job });
  if (result.status === "done" && (await currentContext())?.establishment) {
    await notify(async ({ config, legal, database }) => {
      const person = await database.invitationMail(talent, job);
      if (!person) return [];
      const url = `${config.SITE_URL}/offres/${job}`;
      return [{ to: person.email, profile: person.id, url, content: invitationEmail({ ...person, url, editor: legal.LEGAL_NAME }) }];
    });
  }
  return result;
}
