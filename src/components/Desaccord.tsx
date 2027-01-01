"use client";

import { useActionState, useId, useState } from "react";
import type { FormState } from "@/lib/formulaires";
import { Notice, TextArea } from "./Champs";
import { useErreurs } from "./useErreurs";

/** Dire pourquoi on n'est pas d'accord. L'autre le lit, et une personne relit. */
export function Desaccord({ run, label, legend, tu }: {
  run: (previous: FormState, data: FormData) => Promise<FormState>; label: string; legend: string; tu: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(run, { status: "idle" });
  const form = useErreurs(state);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="button secondaire">{label}</button>;
  return (
    <form ref={form} action={action} noValidate className="col-span-full flex flex-col gap-4 rounded-lg bg-soft p-4">
      <TextArea
        id={id} name="note" label={legend} maxLength={600} defaultValue={state.values?.note as string | undefined} error={state.errors?.note}
        hint={tu ? "L’établissement le lira. Ne parle pas de ta santé." : "L’extra le lira. Ne parlez pas de sa santé."}
      />
      <p className="text-sm text-muted">Nous lisons les deux versions. Notre avis ne change ni la paie ni le contrat.</p>
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <div className="flex flex-col gap-2">
        <button disabled={pending} className="button principal">{pending ? "Un instant…" : "Envoyer"}</button>
        <button type="button" onClick={() => setOpen(false)} className="button secondaire">Annuler</button>
      </div>
    </form>
  );
}
