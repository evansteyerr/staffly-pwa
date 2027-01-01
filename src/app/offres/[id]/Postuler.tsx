"use client";

import { useActionState } from "react";
import { apply } from "@/app/actions-offres";
import { Notice, TextArea } from "@/components/Champs";

export function Postuler({ job, firstName }: { job: string; firstName: string }) {
  const [state, action, pending] = useActionState(apply.bind(null, job), { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <TextArea
        name="message"
        label="Ajouter un message (facultatif)"
        maxLength={600}
        rows={3}
        defaultValue={state.values?.message as string | undefined}
      />
      <button disabled={pending} className="button bg-beurre text-encre">
        {pending ? "Envoi en cours…" : `Postuler en tant que ${firstName}`}
      </button>
      <p className="text-sm text-muted">
        L’établissement voit ton prénom, ta ville, ton expérience et tes métiers. Ton téléphone et ton
        e-mail ne s’affichent que s’il veut te parler.
      </p>
    </form>
  );
}
