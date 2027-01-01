"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { LinkState } from "@/app/actions";
import { NOM } from "@/lib/marque";

type Message = { title: string; text: string };

/**
 * Page ouverte depuis un e-mail. Il faut toucher le bouton : certaines messageries
 * ouvrent les liens toutes seules pour les vérifier, et valideraient sans le vouloir.
 */
export function ActionLien(props: {
  run: () => Promise<LinkState>;
  intro: Message;
  button: string;
  done: Message;
  expired: Message;
}) {
  const [state, action, pending] = useActionState(props.run, { status: "idle" } as LinkState);
  const message = state.status === "done" ? props.done : state.status === "expired" ? props.expired : props.intro;
  const finished = state.status === "done" || state.status === "expired";

  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <Link href="/" className="font-display text-2xl font-extrabold text-primary">
        {NOM}
      </Link>
      <div aria-live="polite">
        <h1 className="mt-10 text-4xl">{message.title}</h1>
        <p className="mt-4 text-lg">{message.text}</p>
        {state.status === "failed" && (
          <p className="mt-4 rounded-xl bg-danger-soft p-4 font-medium text-danger">
            Un problème technique nous en empêche. Merci de réessayer dans une minute.
          </p>
        )}
      </div>
      {finished ? (
        <Link href="/" className="button mt-8 border border-field">
          Retour à l’accueil
        </Link>
      ) : (
        <form action={action} className="mt-8">
          <button type="submit" disabled={pending} className="button bg-beurre text-encre">
            {pending ? "Un instant…" : props.button}
          </button>
        </form>
      )}
    </main>
  );
}
