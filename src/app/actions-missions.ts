"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { missionEmail } from "@/lib/email-modeles";
import { parseForm, type FormState } from "@/lib/formulaires";
import { reasonText } from "@/lib/missions";
import { cancelledMessages, notify, notifyMission } from "@/lib/notifier";
import { callAsUser, currentContext, RuleError } from "@/lib/session";

const MESSAGES: Record<string, string> = {
  PAS_AUJOURDHUI: "Cette mission n’est pas aujourd’hui.",
  DEJA_POINTE: "C’est déjà pointé pour ce service.",
  PAS_COMMENCE: "Aucun service en cours. Écris tes heures à la main.",
  TROP_TARD: "C’est trop tard pour effacer. Préviens l’établissement par message.",
  ARRIVEE_REQUISE: "Écris ton heure d’arrivée.",
  HEURE_FUTURE: "Cette heure n’est pas encore passée.",
  TROP_LONG: "Plus de 16 heures : une des deux heures est fausse.",
  PAUSE_TROP_LONGUE: "La pause est plus longue que le service.",
  CHEVAUCHEMENT: "Ces heures se mélangent avec un autre service déjà noté.",
  JOUR_INTERDIT: "Ce jour ne fait pas partie de la mission, ou date de plus de 14 jours.",
  DEJA_COMMENCEE: "Le travail a déjà commencé : la mission ne s’annule plus.",
  PAS_FINI: "Le service n’est pas fini.",
  DEJA_VALIDE: "Ces heures sont déjà validées.",
  DEJA_CORRIGE: "L’établissement a déjà proposé des heures pour ce service. Réponds-lui juste au-dessus.",
  RIEN_A_CORRIGER: "Ce sont les mêmes heures. Il suffit de valider.",
  DEJA_SIGNALE: "C’est déjà signalé.",
  INTERDIT: "Cette mission a changé entre-temps. Il faut recharger la page.",
};

/** `mail` prévient l'autre personne. Sans `mission`, la fonction de la base renvoie son numéro. */
async function run(name: string, args: Record<string, unknown>, mail?: Parameters<typeof missionEmail>[0], mission?: string): Promise<FormState> {
  try {
    const result = await callAsUser<string | null>(name, args);
    const id = mission ?? result;
    if (mail && id) await notifyMission(id, mail);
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
  await notify((mailer) => cancelledMessages(mailer, mission, reasonText(reason), byCandidate));
  return state;
}

// ------------------------------------------------------------------ Valider, corriger, répondre

const note = (max: number) => z.string("Il faut écrire une phrase.").trim()
  .min(3, "Il faut écrire une phrase.").max(max, `${max} caractères au maximum.`);

export const validateHours = async (clocking: string) => run("validate_hours", { p_clocking: clocking });
export const acceptCorrection = async (clocking: string) => run("answer_correction", { p_clocking: clocking, p_agree: true });

export async function correctHours(clocking: string, _previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(z.object({
    start: time("Il faut l’heure d’arrivée."), end: time("Il faut l’heure de départ."),
    pause: z.string("Il faut choisir la pause.").regex(/^\d{1,3}$/, "Il faut choisir la pause.").transform(Number), reason: note(300),
  }), data);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  const { start, end, pause: minutes, reason } = form.value;
  const args = { p_clocking: clocking, p_start: start, p_end: end, p_break: minutes, p_reason: reason };
  return { ...(await run("correct_hours", args, "corrigees")), values: form.values };
}

/** Une phrase obligatoire, puis l'autre personne est prévenue. */
async function sendNote(data: FormData, send: (text: string) => Promise<FormState>): Promise<FormState> {
  const form = parseForm(z.object({ note: note(600) }), data);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  return { ...(await send(form.value.note)), values: form.values };
}

export const refuseCorrection = async (clocking: string, _previous: FormState, data: FormData) =>
  sendNote(data, (text) => run("answer_correction", { p_clocking: clocking, p_agree: false, p_note: text }, "refusees"));

export const contest = async (mission: string, kind: "absence" | "annulation", _previous: FormState, data: FormData) =>
  sendNote(data, async (text) => {
    const byCandidate = (await currentContext())?.role === "candidat";
    return run("contest", { p_application: mission, p_kind: kind, p_note: text }, byCandidate ? "contesteeParExtra" : "contesteeParEtablissement", mission);
  });

export const reportAbsence = async (mission: string, day: string) =>
  run("report_absence", { p_application: mission, p_day: day }, "absence", mission);
export const undoAbsence = async (mission: string) => run("report_absence", { p_application: mission, p_day: null });
