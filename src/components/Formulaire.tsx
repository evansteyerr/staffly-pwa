"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { preregister, type FormState } from "@/app/actions";
import { TRADES, type Role } from "@/lib/preinscription";

const initial: FormState = { status: "idle" };

const COPY = {
  candidat: {
    email: "Ton e-mail",
    city: "Ta ville",
    consent: "J’accepte de recevoir un e-mail de Staffly à l’ouverture.",
    submit: "Me prévenir de l’ouverture",
    invalid: "Il manque quelque chose. Regarde les champs en rouge.",
    sentTitle: "Regarde ta boîte mail",
    sent: "Si ton adresse n’est pas déjà confirmée, un e-mail vient de partir. Clique sur le lien qu’il contient pour valider ton inscription. Rien reçu ? Regarde dans les spams.",
    privacy: "Ton adresse sert uniquement à te prévenir. Tu peux l’effacer à tout moment.",
  },
  etablissement: {
    email: "Votre e-mail",
    city: "Votre ville",
    consent: "J’accepte de recevoir un e-mail de Staffly à l’ouverture.",
    submit: "Me prévenir de l’ouverture",
    invalid: "Il manque quelque chose. Regardez les champs en rouge.",
    sentTitle: "Regardez votre boîte mail",
    sent: "Si votre adresse n’est pas déjà confirmée, un e-mail vient de partir. Cliquez sur le lien qu’il contient pour valider votre inscription. Rien reçu ? Regardez dans les spams.",
    privacy: "Votre adresse sert uniquement à vous prévenir. Vous pouvez l’effacer à tout moment.",
  },
} as const;

function ErrorText({ id, children }: { id: string; children?: string }) {
  return children ? (
    <p id={id} className="mt-1.5 text-sm font-medium text-danger">
      {children}
    </p>
  ) : null;
}

function TextField(props: {
  name: string;
  label: string;
  type?: string;
  autoComplete: string;
  maxLength: number;
  defaultValue?: string;
  error?: string;
}) {
  const { name, label, error, ...input } = props;
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <input
        id={name}
        name={name}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-erreur` : undefined}
        className={`h-13 w-full rounded-xl border bg-ground px-3.5 text-base ${error ? "border-2 border-danger" : "border-field"}`}
        {...input}
      />
      <ErrorText id={`${name}-erreur`}>{error}</ErrorText>
    </div>
  );
}

function Checkbox(props: { name: string; label: string; checked: boolean; error?: string }) {
  const { name, label, checked, error } = props;
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name={name}
          required
          defaultChecked={checked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-erreur` : undefined}
          className="size-6 flex-none accent-primary"
        />
        <span>{label}</span>
      </label>
      <ErrorText id={`${name}-erreur`}>{error}</ErrorText>
    </div>
  );
}

export function Formulaire({ role, source }: { role: Role; source: string | null }) {
  const [state, action, pending] = useActionState(preregister, initial);
  const copy = COPY[role];
  const { errors = {}, values = {} } = state;
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLDivElement>(null);

  // Après l'envoi, on amène le clavier et le lecteur d'écran au bon endroit.
  useEffect(() => {
    if (state.status === "invalid") {
      form.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-erreur=true]")?.focus();
    } else if (state.status !== "idle") {
      result.current?.focus();
    }
  }, [state]);

  if (state.status === "sent") {
    return (
      <div ref={result} tabIndex={-1} className="rounded-2xl bg-beurre p-5 text-encre outline-none">
        <p className="font-display text-2xl font-bold">{copy.sentTitle}</p>
        <p className="mt-2">{copy.sent}</p>
      </div>
    );
  }

  return (
    <form ref={form} action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="source" value={source ?? ""} />
      <div hidden>
        <label>
          Ne pas remplir
          <input name="site_web" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {(state.status === "failed" || state.status === "invalid") && (
        <div
          ref={result}
          tabIndex={-1}
          role="alert"
          className="rounded-xl bg-danger-soft p-4 font-medium text-danger outline-none"
        >
          {state.status === "failed" ? state.message : copy.invalid}
        </div>
      )}

      {role === "etablissement" && (
        <TextField
          name="establishmentName"
          label="Nom de l’établissement"
          autoComplete="organization"
          maxLength={120}
          defaultValue={values.establishmentName}
          error={errors.establishmentName}
        />
      )}
      <TextField
        name="email"
        type="email"
        label={copy.email}
        autoComplete="email"
        maxLength={254}
        defaultValue={values.email}
        error={errors.email}
      />
      <TextField
        name="city"
        label={copy.city}
        autoComplete="address-level2"
        maxLength={80}
        defaultValue={values.city}
        error={errors.city}
      />

      {role === "candidat" && (
        <fieldset aria-describedby={errors.trade ? "trade-erreur" : undefined}>
          <legend className="mb-1.5 font-semibold">Ton métier</legend>
          <div className="flex flex-wrap gap-2">
            {TRADES.map((trade) => (
              <label
                key={trade.value}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-field px-4 font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
              >
                <input
                  type="radio"
                  name="trade"
                  value={trade.value}
                  required
                  defaultChecked={values.trade === trade.value}
                  data-erreur={errors.trade ? true : undefined}
                  className="sr-only"
                />
                {trade.label}
              </label>
            ))}
          </div>
          <ErrorText id="trade-erreur">{errors.trade}</ErrorText>
        </fieldset>
      )}

      <div className="flex flex-col gap-1">
        {role === "candidat" && (
          <Checkbox
            name="adult"
            label="J’ai 18 ans ou plus."
            checked={values.adult === "on"}
            error={errors.adult}
          />
        )}
        <Checkbox
          name="consent"
          label={copy.consent}
          checked={values.consent === "on"}
          error={errors.consent}
        />
      </div>

      <button type="submit" disabled={pending} className="button bg-beurre text-encre">
        {pending ? "Envoi en cours…" : copy.submit}
      </button>
      <p className="text-sm text-muted">
        {copy.privacy}{" "}
        <Link href="/confidentialite" className="text-primary underline">
          En savoir plus
        </Link>
      </p>
    </form>
  );
}
