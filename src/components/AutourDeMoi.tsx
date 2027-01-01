"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icone } from "./Icones";

export function AutourDeMoi({ path, params }: { path: string; params: Record<string, string> }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "waiting" | "refused">("idle");
  const active = Boolean(params.autour);
  const go = (around: string | null) => {
    const next = new URLSearchParams(params);
    next.delete("lieu");
    next.delete("autour");
    if (around) next.set("autour", around);
    router.push(`${path}?${next}`);
  };
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={state === "waiting"}
      onClick={() => {
        if (active) return go(null);
        setState("waiting");
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            setState("idle");
            // Arrondi à environ 1 km : assez pour trier, sans dire où tu es exactement.
            go(`${coords.latitude.toFixed(2)},${coords.longitude.toFixed(2)}`);
          },
          () => setState("refused"),
          { timeout: 10_000, maximumAge: 600_000 },
        );
      }}
      className={`puce gap-1.5 ${active ? "puce-active" : ""}`}
    >
      <Icone name="position" className="size-4" />
      {state === "waiting" ? "Recherche…" : state === "refused" ? "Position refusée, écris ta ville" : "Autour de moi"}
    </button>
  );
}
