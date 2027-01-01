"use client";

import { useActionState } from "react";
import { createEstablishment } from "@/app/actions-offres";
import { Notice, TextField } from "@/components/Champs";
import { useErreurs } from "@/components/useErreurs";

export function Inscription() {
  const [state, action, pending] = useActionState(createEstablishment, { status: "idle" });
  const form = useErreurs(state);
  const text = (name: string) => ({
    name, defaultValue: state.values?.[name] as string | undefined, error: state.errors?.[name],
  });
  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-5">
      <TextField {...text("name")} label="Nom de l’établissement" autoComplete="organization" required maxLength={120} />
      <TextField {...text("siret")} label="SIRET" inputMode="numeric" required maxLength={20} hint="14 chiffres, sur votre Kbis ou vos factures." />
      <TextField {...text("address")} label="Adresse" autoComplete="street-address" required maxLength={200} hint="Montrée seulement aux candidats qui postulent." />
      <TextField {...text("postcode")} label="Code postal" inputMode="numeric" autoComplete="postal-code" required maxLength={6} />
      <TextField {...text("city")} label="Ville" autoComplete="address-level2" required maxLength={80} />
      <TextField {...text("district")} label="Quartier (facultatif)" maxLength={80} hint="Montré à tous. Exemple : gare, centre-ville." />
      <TextField {...text("phone")} type="tel" label="Téléphone" autoComplete="tel" required maxLength={20} hint="Montré seulement aux candidats qui postulent." />
      <TextField {...text("cuisine")} label="Type d’établissement (facultatif)" maxLength={80} hint="Exemple : brasserie, hôtel 3 étoiles." />
      <TextField {...text("firstName")} label="Votre prénom" autoComplete="given-name" required maxLength={60} />
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <button disabled={pending} className="button principal">{pending ? "Un instant…" : "Inscrire mon établissement"}</button>
    </form>
  );
}
