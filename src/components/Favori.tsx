"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { setFavorite } from "@/app/actions-offres";
import { Icone } from "./Icones";

export function Favori({ job, name, on, canSave, onBlue }: { job: string; name: string; on: boolean; canSave: boolean; onBlue?: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(on);
  const [shown, show] = useOptimistic(saved);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={shown}
      aria-label={`Garder l’offre ${name}`}
      onClick={() => {
        if (!canSave) return router.push(`/connexion?suite=/offres/${job}`);
        start(async () => {
          show(!saved);
          if (await setFavorite(job, !saved)) setSaved(!saved);
        });
      }}
      className={`inline-flex size-11 cursor-pointer items-center justify-center ${onBlue ? "text-white" : "text-bleu"}`}
    >
      <Icone name="coeur" filled={shown} />
    </button>
  );
}
