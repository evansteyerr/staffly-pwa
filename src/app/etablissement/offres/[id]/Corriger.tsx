"use client";

import { useActionState, useId, useState } from "react";
import { correctHours } from "@/app/actions-missions";
import { Choices, Notice, TextField } from "@/components/Champs";
import { useErreurs } from "@/components/useErreurs";
import { breakChoices, timeValue } from "@/lib/missions";
import type { Clocking } from "@/lib/types";

/** L'établissement propose d'autres heures. Le pointage de l'extra reste visible à côté. */
export function Corriger({ item, planned }: { item: Clocking; planned: number | null }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(correctHours.bind(null, item.id), { status: "idle" });
  const form = useErreurs(state);
  const value = (key: string, first?: string) => (state.values?.[key] as string | undefined) ?? first;
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="button secondaire">Corriger</button>;
  const { startedAt, endedAt, breakMinutes } = item.proposal ?? item;
  return (
    <form ref={form} action={action} noValidate className="col-span-full flex flex-col gap-4 rounded-lg bg-soft p-4">
      <div className="grid grid-cols-2 gap-3">
        <TextField id={`${id}a`} name="start" type="time" label="Arrivée" defaultValue={value("start", timeValue(startedAt))} error={state.errors?.start} />
        <TextField id={`${id}d`} name="end" type="time" label="Départ" defaultValue={value("end", endedAt ? timeValue(endedAt) : undefined)} error={state.errors?.end} />
      </div>
      <Choices
        name="pause" legend="Pause non payée" options={breakChoices(planned, breakMinutes)}
        selected={value("pause", endedAt ? String(breakMinutes) : planned?.toString())} error={state.errors?.pause}
      />
      <TextField id={`${id}r`} name="reason" label="Pourquoi ?" hint="L’extra le lira avec vos heures." maxLength={300} defaultValue={value("reason", item.proposal?.reason)} error={state.errors?.reason} />
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <div className="flex flex-col gap-2">
        <button disabled={pending} className="button principal">{pending ? "Un instant…" : "Envoyer la correction"}</button>
        <button type="button" onClick={() => setOpen(false)} className="button secondaire">Annuler</button>
      </div>
    </form>
  );
}
