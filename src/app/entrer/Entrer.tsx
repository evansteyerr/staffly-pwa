"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Notice } from "@/components/Champs";
import type { FormState } from "@/lib/formulaires";

/** Un bouton, car certaines messageries ouvrent les liens toutes seules et useraient celui-ci. */
export function Entrer({ run }: { run: () => Promise<FormState> }) {
  const [state, action, pending] = useActionState(run, { status: "idle" } as FormState);
  if (state.status === "invalid") {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="danger">Ce lien a déjà servi, ou il a plus d’une heure.</Notice>
        <Link href="/connexion" className="button bg-beurre text-encre">Recevoir un nouveau lien</Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.status === "failed" && <Notice tone="danger">Problème technique. Il faut réessayer dans une minute.</Notice>}
      <button disabled={pending} className="button bg-beurre text-encre">{pending ? "Un instant…" : "Me connecter"}</button>
    </form>
  );
}
