"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestLink } from "@/app/actions-compte";
import { Notice, TextField } from "@/components/Champs";
import { useErreurs } from "@/components/useErreurs";

export function Connexion({ suite }: { suite: string | null }) {
  const [state, action, pending] = useActionState(requestLink, { status: "idle" });
  const form = useErreurs(state);
  if (state.status === "done") {
    return (
      <Notice tone="beurre">
        <p className="font-display text-2xl font-bold">L’e-mail est parti</p>
        <p className="mt-2">Le lien qu’il contient marche une fois, pendant une heure. Rien reçu ? Il est peut-être dans les spams.</p>
      </Notice>
    );
  }
  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-4">
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <input type="hidden" name="suite" value={suite ?? ""} />
      <TextField
        name="email"
        type="email"
        label="E-mail"
        autoComplete="email"
        required
        maxLength={254}
        defaultValue={state.values?.email as string | undefined}
        error={state.errors?.email}
      />
      <button disabled={pending} className="button bg-beurre text-encre">
        {pending ? "Envoi en cours…" : "Recevoir mon lien"}
      </button>
      <p className="text-sm text-muted">
        Continuer, c’est accepter les <Link href="/conditions" className="text-primary underline">conditions d’utilisation</Link>.
        La page <Link href="/confidentialite" className="text-primary underline">confidentialité</Link> explique
        l’usage des données.
      </p>
    </form>
  );
}
