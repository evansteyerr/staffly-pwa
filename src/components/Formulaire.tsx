"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { preregister, type FormState } from "@/app/actions";
import { TRADES, type Role } from "@/lib/preinscription";
import { Checkbox, Choices, TextField } from "@/components/Champs";
import { NOM } from "@/lib/marque";

const initial: FormState = { status: "idle" };

const COPY = {
  candidat: {
    email: "Ton e-mail",
    city: "Ta ville",
    consent: `J’accepte de recevoir un e-mail de ${NOM} à l’ouverture.`,
    submit: "Me prévenir de l’ouverture",
    invalid: "Il manque quelque chose. Regarde les champs en rouge.",
    sentTitle: "Regarde ta boîte mail",
    sent: "Si ton adresse n’est pas déjà confirmée, un e-mail vient de partir. Clique sur le lien qu’il contient pour valider ton inscription. Rien reçu ? Regarde dans les spams.",
    privacy: "Ton adresse sert uniquement à te prévenir. Tu peux l’effacer à tout moment.",
  },
  etablissement: {
    email: "Votre e-mail",
    city: "Votre ville",
    consent: `J’accepte de recevoir un e-mail de ${NOM} à l’ouverture.`,
    submit: "Me prévenir de l’ouverture",
    invalid: "Il manque quelque chose. Regardez les champs en rouge.",
    sentTitle: "Regardez votre boîte mail",
    sent: "Si votre adresse n’est pas déjà confirmée, un e-mail vient de partir. Cliquez sur le lien qu’il contient pour valider votre inscription. Rien reçu ? Regardez dans les spams.",
    privacy: "Votre adresse sert uniquement à vous prévenir. Vous pouvez l’effacer à tout moment.",
  },
} as const;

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
          required
          name="establishmentName"
          label="Nom de l’établissement"
          autoComplete="organization"
          maxLength={120}
          defaultValue={values.establishmentName}
          error={errors.establishmentName}
        />
      )}
      <TextField
        required
        name="email"
        type="email"
        label={copy.email}
        autoComplete="email"
        maxLength={254}
        defaultValue={values.email}
        error={errors.email}
      />
      <TextField
        required
        name="city"
        label={copy.city}
        autoComplete="address-level2"
        maxLength={80}
        defaultValue={values.city}
        error={errors.city}
      />

      {role === "candidat" && (
        <Choices
          name="trade"
          legend="Ton métier"
          options={TRADES.map((trade) => [trade.value, trade.label] as const)}
          selected={values.trade}
          error={errors.trade}
        />
      )}

      <div className="flex flex-col gap-1">
        {role === "candidat" && (
          <Checkbox
            required
            name="adult"
            label="J’ai 18 ans ou plus."
            checked={values.adult === "on"}
            error={errors.adult}
          />
        )}
        <Checkbox
          required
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
