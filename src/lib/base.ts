import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { ServiceConfig } from "./config";
import type { Point } from "./lieu";
import type { SiretCheck } from "./siret";
import type { ApplicationStatus } from "./types";
import { CONSENT_VERSION, type Preinscription } from "./preinscription";

/** Accès du serveur, avec tous les droits. Les pages d'un compte passent par session.ts. */
export function openDatabase(config: ServiceConfig) {
  const client = createClient(config.SUPABASE_URL, config.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  async function call(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error(`Base de données, ${name} : ${error.message}`);
    return data;
  }

  return {
    async isAllowed(key: string, max: number, windowSeconds: number) {
      return (
        (await call("hit_rate_limit", {
          p_key: key,
          p_max: max,
          p_window_seconds: windowSeconds,
        })) === true
      );
    },
    async preregister(input: Preinscription, source: string | null) {
      const rows = (await call("preregister", {
        p_role: input.role,
        p_email: input.email,
        p_city: input.city,
        p_consent_version: CONSENT_VERSION,
        p_trade: input.role === "candidat" ? input.trade : null,
        p_establishment_name: input.role === "etablissement" ? input.establishmentName : null,
        p_is_adult: input.role === "candidat",
        p_source: source,
      })) as { id: string; already_confirmed: boolean }[];
      return { id: rows[0].id, alreadyConfirmed: rows[0].already_confirmed };
    },
    async confirm(id: string) {
      return (await call("confirm_preregistration", { p_id: id })) as Preinscription["role"] | null;
    },
    async remove(id: string) {
      await call("delete_preregistration", { p_id: id });
    },
    /** Prépare un lien de connexion à usage unique. Crée le compte s'il n'existe pas. */
    async createLoginToken(email: string) {
      const { data, error } = await client.auth.admin.generateLink({ type: "magiclink", email });
      if (error) throw new Error(`Lien de connexion : ${error.message}`);
      return { token: data.properties.hashed_token, type: data.properties.verification_type };
    },
    async saveEstablishmentCheck(id: string, check: SiretCheck) {
      await call("save_establishment_check", {
        p_establishment: id,
        p_result: check.result,
        p_official_name: check.officialName,
        p_official_city: check.officialCity,
        p_activity_code: check.activityCode,
      });
    },
    async setSitePosition(id: string, point: Point) {
      await call("set_site_position", { p_establishment: id, p_lat: point.lat, p_lng: point.lng });
    },
    async savePhoto(path: string, file: Buffer) {
      const { error } = await client.storage.from("photos").upload(path, file, { contentType: "image/jpeg" });
      if (error) throw new Error(`Photo : ${error.message}`);
    },
    async removePhoto(path: string) {
      const { error } = await client.storage.from("photos").remove([path]);
      if (error) throw new Error(`Photo : ${error.message}`);
    },
    async applicationMail(id: string) {
      return (await call("application_mail", { p_application: id })) as {
        status: ApplicationStatus; jobId: string; skill: string; establishment: string;
        firstName: string; candidateEmail: string; memberEmails: string[];
      };
    },
    async establishmentMail(id: string) {
      return (await call("establishment_mail", { p_establishment: id })) as {
        name: string; status: string; memberEmails: string[];
      };
    },
    async purge() {
      return (await call("purge_expired")) as number;
    },
  };
}
