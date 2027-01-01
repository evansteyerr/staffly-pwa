"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/formulaires";
import { Notice } from "./Champs";

/** Bouton qui lance une action du serveur. `confirm` ajoute une étape, pour ce qui ne s'annule pas. */
export function BoutonAction({ run, label, confirm, main }: {
  run: () => Promise<FormState>;
  label: string;
  confirm?: string;
  main?: boolean;
}) {
  const [state, action, pending] = useActionState(run, { status: "idle" } as FormState);
  const [asking, setAsking] = useState(false);
  const style = `button ${main ? "bg-primary text-on-primary" : "border border-field"}`;
  if (confirm && !asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={style}>
        {label}
      </button>
    );
  }
  return (
    <form action={action} className={`flex flex-col gap-2 ${confirm ? "col-span-full rounded-xl bg-soft p-4" : ""}`}>
      {confirm && <p>{confirm}</p>}
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <button disabled={pending} className={confirm ? "button bg-primary text-on-primary" : style}>
        {pending ? "Un instant…" : confirm ? `Oui, ${label.toLowerCase()}` : label}
      </button>
      {confirm && (
        <button type="button" onClick={() => setAsking(false)} className="button border border-field">
          Annuler
        </button>
      )}
    </form>
  );
}
