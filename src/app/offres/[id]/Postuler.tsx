"use client";

import { useActionState, useRef } from "react";
import { apply } from "@/app/actions-offres";
import { Notice, TextArea } from "@/components/Champs";

export function Postuler({ job, title }: { job: string; title: string }) {
  const [state, action, pending] = useActionState(apply.bind(null, job), { status: "idle" });
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="button principal">Postuler</button>
      <dialog
        ref={dialog} aria-labelledby="postuler"
        className="mx-auto mt-auto mb-0 w-full max-w-2xl rounded-t-xl bg-white p-4 pb-6 sm:mb-auto sm:max-w-md sm:rounded-xl"
      >
        <form action={action} className="flex flex-col gap-4">
          <div>
            <h2 id="postuler" className="text-xl">Postuler</h2>
            <p className="text-muted">{title}. Pas besoin de CV.</p>
          </div>
          {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
          <TextArea
            name="message" label="Un mot pour l’établissement (facultatif)" maxLength={600} rows={3}
            defaultValue={state.values?.message as string | undefined}
          />
          <p className="text-sm text-muted">
            Il verra ton prénom, ta ville, ton expérience et tes métiers. Ton téléphone et ton e-mail
            s’affichent seulement s’il te contacte.
          </p>
          <button disabled={pending} className="button principal">{pending ? "Envoi…" : "Envoyer ma candidature"}</button>
          <button type="button" onClick={() => dialog.current?.close()} className="button">Annuler</button>
        </form>
      </dialog>
    </>
  );
}
