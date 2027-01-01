import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { ServiceConfig } from "./config";
import { CONSENT_VERSION, type Preinscription } from "./preinscription";

/** Seul endroit du code qui parle à la base. */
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
    async purge() {
      return (await call("purge_expired")) as number;
    },
  };
}
