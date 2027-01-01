"use client";

import { useActionState, useState } from "react";
import { cancelMission } from "@/app/actions-missions";
import { RAISONS } from "@/lib/missions";
import { Choices, Notice } from "./Champs";
import { useErreurs } from "./useErreurs";

/** Annuler une mission : on dit pourquoi, l'autre est prévenu tout de suite. */
export function Annuler({ mission, who }: { mission: string; who: keyof typeof RAISONS }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(cancelMission.bind(null, mission), { status: "idle" });
  const form = useErreurs(state);
  const mine = who === "candidat";
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="button secondaire">{mine ? "Je ne peux plus venir" : "Annuler la mission"}</button>;
  }
  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-4 rounded-lg bg-soft p-4">
      <Choices name="reason" legend={mine ? "Que se passe-t-il ?" : "Pourquoi annuler ?"} options={RAISONS[who]} error={state.errors?.reason} />
      <p>{mine
        ? "Un e-mail part tout de suite à l’établissement. C’est définitif. S’il reste peu de temps, appelle-le aussi."
        : "Un e-mail part tout de suite à l’extra. C’est définitif. Si le contrat est déjà signé, l’annuler ici ne suffit pas."}</p>
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <div className="flex flex-col gap-2">
        <button disabled={pending} className="button principal">{pending ? "Un instant…" : "Confirmer l’annulation"}</button>
        <button type="button" onClick={() => setOpen(false)} className="button secondaire">Ne rien changer</button>
      </div>
    </form>
  );
}
