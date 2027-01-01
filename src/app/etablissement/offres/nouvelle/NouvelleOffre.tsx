"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { saveJob, type JobState } from "@/app/actions-offres";
import { Checkbox, Choices, Notice, TextArea, TextField } from "@/components/Champs";
import { CONTRATS, METIERS } from "@/lib/metiers";
import type { JobDetail } from "@/lib/types";

const STEPS = [
  { title: "Le poste", fields: ["skill", "contract"] },
  { title: "Les dates et horaires", fields: ["startsOn", "endsOn", "schedule", "weeklyHours"] },
  { title: "Le salaire", fields: ["payAmount", "payUnit"] },
  { title: "Les détails", fields: ["dress", "contactName", "description"] },
];
const comma = (value: number | null | undefined) => (value == null ? undefined : String(value).replace(".", ","));

export function NouvelleOffre({ draft, today, smic, canPublish, firstName }: {
  draft: JobDetail | null;
  today: string;
  smic: number;
  canPublish: boolean;
  firstName: string;
}) {
  const [step, setStep] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const [state, action, pending] = useActionState(async (previous: JobState, data: FormData) => {
    const next = await saveJob(previous, data);
    // On ouvre l'étape qui contient la première erreur.
    const wrong = STEPS.findIndex(({ fields }) => fields.some((field) => next?.errors?.[field]));
    if (wrong >= 0) setStep(wrong);
    return next;
  }, { status: "idle" } as JobState);
  const errors = state.errors ?? {};
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status !== "invalid") return;
    form.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-erreur=true], [data-alerte]")?.focus();
  }, [state]);

  const go = (next: number) => {
    setStep(next);
    requestAnimationFrame(() => title.current?.focus());
  };
  const section = (index: number) => ({ hidden: step !== index, className: step === index ? "flex flex-col gap-5" : undefined });

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        // Envoi manuel : le navigateur garde ainsi tout ce qui est saisi si l'offre est refusée.
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        if (step < STEPS.length - 1 && submitter?.getAttribute("value") !== "brouillon") return go(step + 1);
        const data = new FormData(event.currentTarget, submitter);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="id" value={draft?.id ?? ""} />
      <p className="text-muted">Étape {step + 1} sur {STEPS.length}</p>
      <progress value={step + 1} max={STEPS.length} aria-label="Avancement" className="progression" />
      <h2 ref={title} tabIndex={-1} className="mt-4 mb-4 text-2xl outline-none">{STEPS[step].title}</h2>

      <div {...section(0)}>
        <Choices name="skill" legend="Poste" options={METIERS.map((metier) => [metier.id, metier.name] as const)} selected={draft?.skillId} error={errors.skill} />
        <Choices name="contract" legend="Contrat" options={Object.entries(CONTRATS)} selected={draft?.contract} error={errors.contract} />
      </div>
      <div {...section(1)}>
        <TextField name="startsOn" type="date" label="Début" min={today} defaultValue={draft?.startsOn} error={errors.startsOn} />
        <TextField name="endsOn" type="date" label="Fin (facultatif)" min={today} defaultValue={draft?.endsOn ?? undefined} error={errors.endsOn} />
        <TextField name="schedule" label="Horaires" maxLength={200} hint="Exemple : 18 h à 23 h 30, sans coupure." defaultValue={draft?.schedule} error={errors.schedule} />
        <TextField name="weeklyHours" label="Heures par semaine" inputMode="decimal" maxLength={5} hint="Obligatoire pour un salaire au mois." defaultValue={comma(draft?.weeklyHours)} error={errors.weeklyHours} />
      </div>
      <div {...section(2)}>
        <TextField
          name="payAmount" label="Salaire brut, en euros" inputMode="decimal" maxLength={10}
          hint={`SMIC : ${smic.toLocaleString("fr-FR", { minimumFractionDigits: 2 })} € brut de l’heure.`}
          defaultValue={comma(draft?.payAmount)} error={errors.payAmount}
        />
        <Choices name="payUnit" legend="Ce salaire est" options={[["heure", "Par heure"], ["mois", "Par mois"]]} selected={draft?.payUnit ?? "heure"} error={errors.payUnit} />
        <p className="text-sm text-muted">
          La convention HCR fixe un minimum selon le niveau du poste, parfois au-dessus du SMIC. Vérifiez-le : nous contrôlons seulement le SMIC.
        </p>
      </div>
      <div {...section(3)}>
        <fieldset>
          <legend className="font-semibold">Avantages</legend>
          <Checkbox name="meal" label="Repas fourni" checked={draft?.meal} />
          <Checkbox name="tips" label="Pourboires" checked={draft?.tips} />
          <Checkbox name="housing" label="Logement proposé" checked={draft?.housing} />
        </fieldset>
        <TextField name="contactName" label="Personne à contacter" maxLength={80} defaultValue={draft?.contactName ?? firstName} error={errors.contactName} />
        <TextField name="dress" label="Tenue (facultatif)" maxLength={200} hint="Exemple : chemise noire, chaussures fermées." defaultValue={draft?.dress ?? undefined} error={errors.dress} />
        <TextArea name="description" label="Description (facultatif)" maxLength={2000} hint="Le poste, l’équipe, l’ambiance. Parlez du travail, pas de la personne." defaultValue={draft?.description ?? undefined} error={errors.description} />
        {state.warning && (
          <div tabIndex={-1} data-alerte role="alert" className="rounded-xl bg-danger-soft p-4 outline-none">
            <p className="font-semibold text-danger">Ce texte peut être discriminatoire</p>
            <ul className="my-2 list-disc pl-5">
              {state.warning.map(({ reason, term }) => <li key={reason}>« {term} » évoque un critère interdit : {reason}.</li>)}
            </ul>
            <p>Corrigez-le. Si le mot est employé dans un autre sens, cochez la case : nous relirons l’offre.</p>
            <Checkbox name="relu" label="J’ai relu, aucun critère interdit." />
          </div>
        )}
      </div>

      {state.status === "failed" && <div className="mt-4"><Notice tone="danger">{state.message}</Notice></div>}
      <div className="mt-6 flex flex-col gap-3">
        {step < STEPS.length - 1 ? (
          <button className="button bg-beurre text-encre">Continuer</button>
        ) : canPublish ? (
          <button name="intention" value="publier" disabled={pending} className="button bg-beurre text-encre">
            {pending ? "Un instant…" : "Publier l’offre"}
          </button>
        ) : (
          <p className="text-muted">Vous pourrez publier dès que votre établissement sera validé.</p>
        )}
        {step === STEPS.length - 1 && (
          <button name="intention" value="brouillon" disabled={pending} className="button border border-field">Enregistrer le brouillon</button>
        )}
        {step > 0 && <button type="button" onClick={() => go(step - 1)} className="button">Retour</button>}
      </div>
    </form>
  );
}
