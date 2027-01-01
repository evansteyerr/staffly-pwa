"use client";

import { useActionState } from "react";
import { saveProfile } from "@/app/actions-compte";
import { Checkbox, Choices, Notice, TextArea, TextField } from "@/components/Champs";
import { useErreurs } from "@/components/useErreurs";
import { EXPERIENCES, METIERS } from "@/lib/metiers";
import type { Context } from "@/lib/types";

export function Profil({ context, suite }: { context: Context | null; suite: string | null }) {
  const [state, action, pending] = useActionState(saveProfile, { status: "idle" });
  const form = useErreurs(state);
  const errors = state.errors ?? {};
  // Ce qui vient d'être saisi passe avant ce qui est en base.
  const values: Record<string, string | string[] | undefined> =
    state.values ?? { ...context?.candidate, firstName: context?.firstName, phone: context?.candidate?.phone ?? "", postcode: context?.candidate?.postcode ?? "", about: context?.candidate?.about ?? "" };
  const text = (name: string) => ({ name, defaultValue: values[name] as string | undefined, error: errors[name] });
  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="suite" value={suite ?? ""} />
      <TextField {...text("firstName")} label="Ton prénom" autoComplete="given-name" required maxLength={60} />
      <TextField {...text("postcode")} label="Ton code postal" inputMode="numeric" autoComplete="postal-code" required maxLength={6} />
      <TextField {...text("city")} label="Ta ville" autoComplete="address-level2" required maxLength={80} />
      <Choices
        name="skills" type="checkbox" legend="Tes métiers"
        options={METIERS.map((metier) => [metier.id, metier.name] as const)}
        selected={values.skills} error={errors.skills}
      />
      <Choices
        name="experience" legend="Ton expérience"
        options={Object.entries(EXPERIENCES)}
        selected={values.experience} error={errors.experience}
      />
      <TextField
        {...text("phone")} type="tel" label="Ton téléphone (facultatif)" autoComplete="tel" maxLength={20}
        hint="Montré seulement à un établissement qui veut te parler."
      />
      <TextArea {...text("about")} label="En quelques mots (facultatif)" maxLength={600} hint="Ce que tu sais faire, où tu as travaillé." />
      {context ? (
        <input type="hidden" name="adult" value="on" />
      ) : (
        <Checkbox name="adult" label="J’ai 18 ans ou plus." checked={values.adult === "on"} error={errors.adult} required />
      )}
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      {state.status === "done" && <Notice tone="ok">{state.message}</Notice>}
      <button disabled={pending} className="button principal">
        {pending ? "Un instant…" : context ? "Enregistrer" : "Créer mon profil"}
      </button>
    </form>
  );
}
