import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { cookieOptions, getProduct } from "./config";
import type { Context } from "./types";

/** Client Supabase avec les droits de la personne connectée : RLS s'applique. */
export const userClient = cache(async () => {
  const product = getProduct();
  // Sans tous les réglages, ces pages n'existent pas.
  if (!product) notFound();
  const store = await cookies();
  return createServerClient(product.SUPABASE_URL, product.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: cookieOptions(product.SITE_URL),
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Une page ne peut pas écrire de cookie. proxy.ts a déjà renouvelé la session.
        }
      },
    },
  });
});

/** Erreur prévue par la base, par exemple SALAIRE_TROP_BAS. */
export class RuleError extends Error {}

export async function callAsUser<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (await userClient()).rpc(name, args);
  if (error) {
    if (/^[A-Z_]+$/.test(error.message)) throw new RuleError(error.message);
    throw new Error(`${name} : ${error.message}`);
  }
  return data as T;
}

export const currentUser = cache(async () => {
  const { data } = await (await userClient()).auth.getClaims();
  return data?.claims.sub ?? null;
});

/** Null si la personne est connectée mais n'a pas encore de profil, ou n'est pas connectée. */
export const currentContext = cache(async (): Promise<Context | null> =>
  (await currentUser()) ? callAsUser<Context | null>("my_context") : null,
);

/** Exige une connexion et le bon type de compte. */
export async function requireRole(role: Context["role"], next: string) {
  if (!(await currentUser())) redirect(`/connexion?suite=${encodeURIComponent(next)}`);
  const context = await currentContext();
  if (context && context.role !== role) redirect(homeOf(context));
  return context;
}

export const homeOf = (context: Context | null) =>
  !context ? "/bienvenue" : context.role === "candidat" ? "/candidatures" : "/etablissement";
