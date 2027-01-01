"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { openDatabase } from "@/lib/base";
import { getLegal, getProduct } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { loginEmail } from "@/lib/email-modeles";
import { loginSchema, parseForm, profileSchema, safeNext, type FormState } from "@/lib/formulaires";
import { fingerprint } from "@/lib/jeton";
import { findTown, type Point } from "@/lib/lieu";
import { messagesBeforeLeaving, notify } from "@/lib/notifier";
import { callAsUser, currentContext, currentUser, homeOf, RuleError, userClient } from "@/lib/session";

const HOUR = 3600;

/** Envoie un lien de connexion. La réponse est la même que le compte existe ou non. */
export async function requestLink(_previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(loginSchema, data);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  const failed: FormState = {
    status: "failed",
    message: "L’e-mail n’est pas parti. Il faut réessayer dans une minute.",
    values: form.values,
  };
  const config = getProduct();
  const legal = getLegal();
  if (!config || !legal) return failed;
  const { email } = form.value;
  try {
    const database = openDatabase(config);
    const ip = (await headers()).get("x-real-ip") ?? "inconnue";
    const allowed =
      (await database.isAllowed(fingerprint(config.APP_SECRET, "connexion-ip", ip), 30, HOUR)) &&
      (await database.isAllowed(fingerprint(config.APP_SECRET, "connexion", email), 5, HOUR));
    if (!allowed) return { ...failed, message: "Trop de demandes. Il faut réessayer dans une heure." };

    const { token, type } = await database.createLoginToken(email);
    const url = new URL("/entrer", config.SITE_URL);
    url.search = new URLSearchParams({ jeton: token, type }).toString();
    const next = safeNext(data.get("suite"));
    if (next) url.searchParams.set("suite", next);
    await sendEmail(config, email, loginEmail({ url: url.href, editor: legal.LEGAL_NAME }));
    return { status: "done" };
  } catch (error) {
    console.error("Lien de connexion impossible :", error);
    return failed;
  }
}

export async function enter(token: string, type: string, next: string | null): Promise<FormState> {
  if (type !== "magiclink" && type !== "signup") return { status: "invalid" };
  const { error } = await (await userClient()).auth.verifyOtp({ token_hash: token, type });
  if (error) {
    // 4xx : lien déjà utilisé ou trop vieux. Le reste est une panne, le lien reste bon.
    return { status: error.status && error.status < 500 ? "invalid" : "failed" };
  }
  const context = await callAsUser<Parameters<typeof homeOf>[0]>("my_context");
  const suite = safeNext(next);
  // Sans profil, on passe d'abord par la création, en gardant l'offre en tête.
  if (!context) {
    redirect(suite?.startsWith("/offres/") ? `/profil/modifier?suite=${suite}` : suite === "/etablissement" ? suite : "/bienvenue");
  }
  redirect(suite ?? homeOf(context));
}

export async function leave() {
  await (await userClient()).auth.signOut({ scope: "local" });
  redirect("/");
}

export async function saveProfile(_previous: FormState, data: FormData): Promise<FormState> {
  const form = parseForm(profileSchema, data, ["skills"]);
  if (!form.ok) return { status: "invalid", errors: form.errors, values: form.values };
  const profile = form.value;
  const town = await findTown(profile.city, profile.postcode);
  if (!town) {
    return { status: "invalid", errors: { postcode: "Ce code postal n’est pas celui de cette ville. Vérifie les deux." }, values: form.values };
  }
  const isNew = (await currentContext()) === null;
  try {
    await callAsUser("save_candidate", {
      p_first_name: profile.firstName,
      p_city: town.city,
      p_postcode: profile.postcode,
      p_experience: profile.experience,
      p_skills: profile.skills,
      p_adult: true,
      p_phone: profile.phone,
      p_about: profile.about,
    });
    await savePosition(town.place);
  } catch (error) {
    if (!(error instanceof RuleError)) console.error("Profil non enregistré :", error);
    const message =
      error instanceof RuleError && error.message === "NON_CONNECTE"
        ? "Ta session a expiré. Reconnecte-toi, puis recommence."
        : "Ton profil n’est pas enregistré. Réessaie dans une minute.";
    return { status: "failed", message, values: form.values };
  }
  if (isNew) redirect(safeNext(data.get("suite")) ?? "/offres");
  return { status: "done", message: "Ton profil est enregistré.", values: form.values };
}

/** Centre de la ville, pour trier les alertes par distance. Sans elle, on compare les noms de ville. */
async function savePosition(point: Point | null) {
  const config = getProduct();
  const user = await currentUser();
  if (!config || !user) return;
  try {
    await openDatabase(config).setCandidatePosition(user, point);
  } catch (error) {
    console.error("Position non enregistrée :", error);
  }
}

export async function deleteAccount(_previous: FormState, data: FormData): Promise<FormState> {
  if (data.get("confirmation") !== "on") {
    return { status: "failed", message: "Il faut d’abord cocher la case de confirmation." };
  }
  const config = getProduct();
  const context = await currentContext();
  const photo = context?.establishment?.photo;
  try {
    const messages = await messagesBeforeLeaving(await callAsUser<string[]>("my_upcoming_missions"), context?.role === "candidat");
    if (photo && config) await openDatabase(config).removePhoto(photo);
    await callAsUser("delete_my_account");
    if (messages.length > 0) await notify(async () => messages);
  } catch (error) {
    console.error("Suppression de compte impossible :", error);
    return { status: "failed", message: "Le compte n’est pas supprimé. Il faut réessayer dans une minute." };
  }
  // Le compte n'existe plus : Supabase peut refuser la déconnexion, le cookie part quand même.
  await (await userClient()).auth.signOut({ scope: "local" });
  redirect("/");
}
