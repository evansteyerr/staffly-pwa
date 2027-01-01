"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cancelledEmail } from "@/lib/email-modeles";
import { parseForm, type FormState } from "@/lib/formulaires";
import { reasonText } from "@/lib/missions";
import { notify } from "@/lib/notifier";
import { callAsUser, currentContext, RuleError } from "@/lib/session";

const MESSAGES: Record<string, string> = {
  PAS_AUJOURDHUI: "Cette mission n’est pas aujourd’hui.",
  DEJA_POINTE: "C’est déjà pointé pour ce service.",
  PAS_COMMENCE: "Aucun service en cours. Écris tes heures à la main.",
  TROP_TARD: "C’est trop tard pour effacer. Préviens l’établissement par message.",
  ARRIVEE_REQUISE: "Écris ton heure d’arrivée.",
  HEURE_FUTURE: "Cette heure n’est pas encore passée.",
  TROP_LONG: "Plus de 16 heures : vérifie les deux heures.",
  PAUSE_TROP_LONGUE: "La pause est plus longue que le service.",
  CHEVAUCHEMENT: "Ces heures se mélangent avec un autre service déjà noté.",
  JOUR_INTERDIT: "Ce jour ne fait pas partie de la mission, ou date de plus de 14 jours.",
  DEJA_COMMENCEE: "Le travail a déjà commencé : la mission ne s’annule plus.",
  INTERDIT: "Cette mission a changé entre-temps. Recharge la page.",
};

async function run(name: string, args: Record<string, unknown>): Promise<FormState> {
  try {
    await callAsUser(name, args);
  } catch (error) {
    if (!(error instanceof RuleError)) console.error(`${name} impossible :`, error);
    return { status: "failed", message: (error instanceof RuleError && MESSAGES[error.message]) || "Ce n’est pas enregistré. Il faut réessayer dans une minute." };
  }
  revalidatePath("/", "layout");
  return { status: "done" };
}

const pause = z.string("Choisis la durée de ta pause.").regex(/^\d{1,3}$/, "Choisis la durée de ta pause.").transform(Number);
const time = (message: string) => z.string(message).regex(/^([01]\d|2[0-3]):[0-5]\d$/, message);

export const startWork = async (mission: string) => run("start_work", { p_application: mission });
export const undoClocking = async (mission: string) => run("undo_clocking", { p_application: mission });

export async function endWork(mission: string, _previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(z.object({ pause }), data);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  return { ...(await run("end_work", { p_application: mission, p_break: form.value.pause })), values: form.values };
}

/** `started` : l'arrivée est déjà pointée, seul le départ manque. */
export async function writeHours(mission: string, day: string, started: boolean, _previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(z.object({
    start: started ? z.undefined() : time("Écris ton heure d’arrivée."), end: time("Écris ton heure de départ."), pause,
  }), data);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  const { start, end, pause: minutes } = form.value;
  return {
    ...(await run("write_hours", { p_application: mission, p_day: day, p_start: start ?? null, p_end: end, p_break: minutes })),
    values: form.values,
  };
}

export async function cancelMission(mission: string, _previous: FormState, data: FormData): Promise<FormState> {
  const reason = data.get("reason");
  if (typeof reason !== "string") return { status: "invalid", errors: { reason: "Il faut choisir une raison." } };
  const state = await run("cancel_mission", { p_application: mission, p_reason: reason });
  if (state.status !== "done") return state;
  const byCandidate = (await currentContext())?.role === "candidat";
  await notify(async ({ config, legal, database }) => {
    const mail = await database.applicationMail(mission, "mission");
    const url = `${config.SITE_URL}${byCandidate ? `/etablissement/offres/${mail.jobId}` : `/missions/${mission}`}`;
    const content = cancelledEmail({ ...mail, reason: reasonText(reason), byCandidate, url, editor: legal.LEGAL_NAME });
    const people = byCandidate ? mail.members : mail.candidate ? [mail.candidate] : [];
    return people.map(({ id: profile, email: to }) => ({ to, profile, content, url }));
  });
  return state;
}
