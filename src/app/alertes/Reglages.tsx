"use client";

import { useActionState } from "react";
import { saveSettings } from "@/app/actions-alertes";
import { Checkbox, Choices, Notice } from "@/components/Champs";
import type { NotificationSettings } from "@/lib/types";

export function Reglages({ settings, candidate, city }: { settings: NotificationSettings; candidate: boolean; city: string | null }) {
  const [state, action, pending] = useActionState(saveSettings, { status: "idle" });
  return (
    // La clé remet les cases à jour après l'enregistrement : React vide un formulaire envoyé.
    <form key={JSON.stringify(settings)} action={action} className="flex flex-col gap-1">
      {candidate && (
        <>
          <h2 className="text-lg">Les offres</h2>
          <Checkbox name="offers" label="Les nouvelles offres pour moi, une fois par jour, le matin" checked={settings.offers} />
          <Checkbox name="urgent" label="Les offres urgentes, tout de suite" checked={settings.urgent} />
          <Checkbox name="night" label={"Les urgences même la nuit, entre 21\u00a0h et 8\u00a0h"} checked={settings.night} />
          <div className="mt-3 mb-5">
            <Choices
              name="radius" legend={`Autour de ${city}`} selected={String(settings.radius)}
              options={[5, 10, 20, 50].map((km) => [String(km), `${km} km`] as const)}
            />
          </div>
          <h2 className="text-lg">Mes candidatures</h2>
          <Checkbox name="applications" label="Les réponses et les invitations des établissements" checked={settings.applications} />
          <Checkbox name="messages" label="Les nouveaux messages" checked={settings.messages} />
        </>
      )}
      {!candidate && (
        <>
          <Checkbox name="applications" label="Les nouvelles candidatures et les confirmations" checked={settings.applications} />
          <Checkbox name="messages" label="Les nouveaux messages" checked={settings.messages} />
        </>
      )}
      <div className="mt-4 flex flex-col gap-4">
        {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
        {state.status === "done" && <Notice tone="ok">{state.message}</Notice>}
        <button disabled={pending} className="button principal">{pending ? "Un instant…" : "Enregistrer"}</button>
      </div>
    </form>
  );
}
