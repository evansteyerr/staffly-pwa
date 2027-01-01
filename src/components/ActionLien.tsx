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
    <main>
      <div className="bg-bleu">
        <Link href="/" className="mx-auto flex min-h-14 max-w-lg items-center px-4 text-xl font-extrabold text-jaune">
          {NOM}
        </Link>
      </div>
      <div className="mx-auto max-w-lg px-4 py-6">
      <div aria-live="polite">
        <h1 className="text-3xl">{message.title}</h1>
        <p className="mt-4 text-lg">{message.text}</p>
        {state.status === "failed" && (
          <p className="mt-4 rounded-lg border-l-[5px] border-rouge bg-rouge-clair p-4">
            Un problème technique nous en empêche. Merci de réessayer dans une minute.
          </p>
        )}
      </div>
      {finished ? (
        <Link href="/" className="button mt-8 secondaire">
          Retour à l’accueil
        </Link>
      ) : (
        <form action={action} className="mt-8">
          <button type="submit" disabled={pending} className="button principal">
            {pending ? "Un instant…" : props.button}
          </button>
        </form>
      )}
      </div>
    </main>
  );
}
