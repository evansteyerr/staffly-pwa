"use client";

import { useActionState } from "react";
import { saveNote } from "@/app/actions-alertes";
import { Notice, TextArea } from "@/components/Champs";

export function Note({ talent, name, note }: { talent: string; name: string; note: string | null }) {
  const [state, action, pending] = useActionState(saveNote.bind(null, talent), { status: "idle" });
  return (
    <form action={action} className="mt-4 flex flex-col gap-3">
      <TextArea
        key={note} name={`note-${talent}`} label="Votre note" rows={2} maxLength={500} defaultValue={note ?? ""}
        hint={`${name} peut demander à la lire. Restez sur le travail : rien sur la santé, l’âge, l’origine ou la famille.`}
      />
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      {state.status === "done" && <Notice tone="ok">{state.message}</Notice>}
      <button disabled={pending} className="button secondaire">{pending ? "Un instant…" : "Enregistrer la note"}</button>
    </form>
  );
}
