"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { readMessages, sendMessage } from "@/app/actions-offres";
import { Notice } from "@/components/Champs";

export function Ecrire({ application, last }: { application: string; last: number }) {
  const [state, action, pending] = useActionState(sendMessage.bind(null, application), { status: "idle" });
  const router = useRouter();
  useEffect(() => {
    void readMessages(application);
  }, [application, last]);
  // Pas de connexion permanente : on regarde toutes les 10 secondes, seulement si la page est visible.
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 10_000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <form action={action} className="bas border-t border-line">
      {state.status === "failed" && <div className="px-3 pt-3"><Notice tone="danger">{state.message}</Notice></div>}
      <div className="flex items-end gap-2 p-3">
        <label htmlFor="body" className="sr-only">Message</label>
        <textarea
          id="body" name="body" required rows={1} maxLength={2000} placeholder="Message"
          defaultValue={state.values?.body as string | undefined}
          className="field-sizing-content max-h-32 min-h-12 flex-1 resize-none rounded-lg border border-field px-3 py-2.5 text-base"
        />
        <button disabled={pending} className="button principal w-auto flex-none">{pending ? "Envoi…" : "Envoyer"}</button>
      </div>
    </form>
  );
}
