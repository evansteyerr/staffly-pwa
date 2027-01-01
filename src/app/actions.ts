"use server";

import { headers } from "next/headers";
import { openDatabase } from "@/lib/base";
import { getConfig, getLegal } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { confirmationEmail } from "@/lib/email-modeles";
import { createToken, fingerprint, readToken } from "@/lib/jeton";
import { cleanSource, parsePreinscription, type FieldErrors, type Role } from "@/lib/preinscription";

const HOUR = 3600;
const CONFIRM_DAYS = 7;

export type FormState = {
  status: "idle" | "invalid" | "failed" | "sent";
  message?: string;
  errors?: FieldErrors;
  values?: Record<string, string>;
};

const FAILED: Record<Role, string> = {
  candidat: "On n’a pas pu t’envoyer l’e-mail. Réessaie dans une minute.",
  etablissement: "Nous n’avons pas pu envoyer l’e-mail. Réessayez dans une minute.",
};
const TOO_MANY: Record<Role, string> = {
  candidat: "Trop d’essais d’affilée. Réessaie dans une heure.",
  etablissement: "Trop d’essais d’affilée. Réessayez dans une heure.",
};

export async function preregister(_previous: FormState, data: FormData): Promise<FormState> {
  const role: Role = data.get("role") === "etablissement" ? "etablissement" : "candidat";
  const values: Record<string, string> = {};
  for (const name of ["email", "city", "trade", "establishmentName", "adult", "consent"]) {
    const value = data.get(name);
    if (typeof value === "string") values[name] = value.slice(0, 300);
  }

  // Champ invisible : seuls les robots le remplissent. On fait semblant d'accepter.
  if (data.get("site_web")) return { status: "sent" };

  const parsed = parsePreinscription(data);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values };

  const config = getConfig();
  const legal = getLegal();
  if (!config || !legal) return { status: "failed", message: FAILED[role], values };

  try {
    const database = openDatabase(config);
    const requestHeaders = await headers();
    // Sur Vercel, x-real-ip est posé par la plateforme et ne peut pas être falsifié.
    const ip = requestHeaders.get("x-real-ip") ?? "inconnue";
    const secret = config.APP_SECRET;
    // 30 par heure et par IP : plusieurs personnes partagent le wifi d'un restaurant ou d'un lycée.
    const allowed =
      (await database.isAllowed(fingerprint(secret, "ip", ip), 30, HOUR)) &&
      (await database.isAllowed(fingerprint(secret, "email", parsed.value.email), 3, HOUR));
    if (!allowed) return { status: "failed", message: TOO_MANY[role], values };

    const { id, alreadyConfirmed } = await database.preregister(
      parsed.value,
      cleanSource(data.get("source")),
    );
    // Même réponse que l'adresse soit connue ou non : on ne révèle pas qui est inscrit.
    if (!alreadyConfirmed) {
      const expiresAt = new Date(Date.now() + CONFIRM_DAYS * 24 * HOUR * 1000);
      const content = confirmationEmail({
        role,
        editor: legal.LEGAL_NAME,
        confirmUrl: `${config.SITE_URL}/confirmer/${createToken(secret, "confirmer", id, expiresAt)}`,
        unsubscribeUrl: `${config.SITE_URL}/desinscription/${createToken(secret, "desinscrire", id)}`,
      });
      await sendEmail(config, parsed.value.email, content);
    }
    return { status: "sent" };
  } catch (error) {
    console.error("Pré-inscription impossible :", error);
    return { status: "failed", message: FAILED[role], values };
  }
}

export type LinkState = { status: "idle" | "done" | "expired" | "failed"; role?: Role };

export async function confirm(token: string): Promise<LinkState> {
  const config = getConfig();
  if (!config) return { status: "failed" };
  const id = readToken(config.APP_SECRET, "confirmer", token);
  if (!id) return { status: "expired" };
  try {
    const role = await openDatabase(config).confirm(id);
    return role ? { status: "done", role } : { status: "expired" };
  } catch (error) {
    console.error("Confirmation impossible :", error);
    return { status: "failed" };
  }
}

export async function unsubscribe(token: string): Promise<LinkState> {
  const config = getConfig();
  if (!config) return { status: "failed" };
  const id = readToken(config.APP_SECRET, "desinscrire", token);
  if (!id) return { status: "expired" };
  try {
    await openDatabase(config).remove(id);
    return { status: "done" };
  } catch (error) {
    console.error("Désinscription impossible :", error);
    return { status: "failed" };
  }
}
