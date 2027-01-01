"use client";

import { useActionState, useState } from "react";
import { endWork, startWork, writeHours } from "@/app/actions-missions";
import { Choices, Notice, TextField } from "@/components/Champs";
import { useErreurs } from "@/components/useErreurs";
import type { FormState } from "@/lib/formulaires";

const big = "button principal min-h-22 text-[26px] font-extrabold";
const choices = (planned: number | null) =>
  [...new Set([0, 15, 30, 45, 60, ...(planned === null ? [] : [planned])])].sort((a, b) => a - b)
    .map((minutes) => [String(minutes), minutes === 0 ? "Aucune" : minutes === 60 ? "1 h" : `${minutes} min`] as const);

export function Arriver({ mission }: { mission: string }) {
  const [state, action, pending] = useActionState(startWork.bind(null, mission), { status: "idle" } as FormState);
  return (
    <form action={action}>
      {state.status === "failed" && <div className="mb-3"><Notice tone="danger">{state.message}</Notice></div>}
      <button disabled={pending} className={big}>{pending ? "Un instant…" : "J’arrive"}</button>
      <p className="mt-2.5 text-[15px] text-muted">À toucher sur place. Ta position n’est pas suivie.</p>
    </form>
  );
}

export function Partir({ mission, planned }: { mission: string; planned: number | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(endWork.bind(null, mission), { status: "idle" });
  const form = useErreurs(state);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={big}>J’ai fini</button>;
  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-4 rounded-lg bg-soft p-4">
      <Choices
        name="pause" legend="Ta pause non payée" options={choices(planned)}
        selected={state.values?.pause ?? planned?.toString()} error={state.errors?.pause}
      />
      {planned !== null && planned > 0 && <p className="-mt-2 text-sm text-muted">Prévue dans l’offre : {planned} min.</p>}
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <div className="flex flex-col gap-2">
        <button disabled={pending} className="button principal">{pending ? "Un instant…" : "Confirmer mon départ"}</button>
        <button type="button" onClick={() => setOpen(false)} className="button secondaire">Je travaille encore</button>
      </div>
    </form>
  );
}

/** Pour un oubli. `started` : l'heure d'arrivée déjà pointée, qui ne change pas. */
export function Oubli({ mission, day, name, started, planned }: {
  mission: string; day: string; name: string; started: string | null; planned: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(writeHours.bind(null, mission, day, started !== null), { status: "idle" });
  const form = useErreurs(state);
  const value = (key: string) => state.values?.[key] as string | undefined;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="button secondaire">
        {started ? `Départ oublié, ${name}` : `Écrire mes heures, ${name}`}
      </button>
    );
  }
  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-4 rounded-lg bg-soft p-4">
      <p className="font-semibold">{started ? `Arrivée pointée à ${started}, ${name}` : `Tes heures, ${name}`}</p>
      <div className="grid grid-cols-2 gap-3">
        {!started && <TextField name="start" type="time" label="Arrivée" defaultValue={value("start")} error={state.errors?.start} />}
        <TextField name="end" type="time" label="Départ" defaultValue={value("end")} error={state.errors?.end} />
      </div>
      <Choices name="pause" legend="Ta pause non payée" options={choices(planned)} selected={value("pause") ?? planned?.toString()} error={state.errors?.pause} />
      <p className="text-sm text-muted">L’établissement verra que c’est écrit après coup.</p>
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <div className="flex flex-col gap-2">
        <button disabled={pending} className="button principal">{pending ? "Un instant…" : "Enregistrer mes heures"}</button>
        <button type="button" onClick={() => setOpen(false)} className="button secondaire">Annuler</button>
      </div>
    </form>
  );
}
