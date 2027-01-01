import type { ComponentProps, ReactNode } from "react";

export function ErrorText({ id, children }: { id: string; children?: ReactNode }) {
  return children ? (
    <p id={id} className="mt-1.5 text-sm font-medium text-danger">
      {children}
    </p>
  ) : null;
}

/** Relie le champ à son aide et à son erreur, pour les lecteurs d'écran. */
function describe(name: string, error?: string, hint?: string) {
  const ids = [hint && `${name}-aide`, error && `${name}-erreur`].filter(Boolean).join(" ");
  return { "aria-invalid": error ? true : undefined, "aria-describedby": ids || undefined } as const;
}
const box = (error?: string) =>
  `w-full rounded-xl border bg-ground px-3.5 text-base ${error ? "border-2 border-danger" : "border-field"}`;

type Common = { name: string; label: string; error?: string; hint?: string };

function Field({ name, label, error, hint, children }: Common & { children: ReactNode }) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${name}-aide`} className="-mt-1 mb-1.5 text-sm text-muted">
          {hint}
        </p>
      )}
      {children}
      <ErrorText id={`${name}-erreur`}>{error}</ErrorText>
    </div>
  );
}

export function TextField({ label, error, hint, ...input }: Common & ComponentProps<"input">) {
  return (
    <Field name={input.name} label={label} error={error} hint={hint}>
      <input id={input.name} {...describe(input.name, error, hint)} className={`h-13 ${box(error)}`} {...input} />
    </Field>
  );
}

export function TextArea({ label, error, hint, ...input }: Common & ComponentProps<"textarea">) {
  return (
    <Field name={input.name} label={label} error={error} hint={hint}>
      <textarea id={input.name} rows={4} {...describe(input.name, error, hint)} className={`py-3 ${box(error)}`} {...input} />
    </Field>
  );
}

export function Checkbox({ name, label, checked, error, required }: {
  name: string;
  label: ReactNode;
  checked?: boolean;
  error?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name={name}
          required={required}
          defaultChecked={checked}
          {...describe(name, error)}
          className="size-6 flex-none accent-primary"
        />
        <span>{label}</span>
      </label>
      <ErrorText id={`${name}-erreur`}>{error}</ErrorText>
    </div>
  );
}

/** Choix sous forme de pastilles : un seul (radio) ou plusieurs (checkbox). */
export function Choices({ name, legend, options, selected, error, type = "radio" }: {
  name: string;
  legend: string;
  options: readonly (readonly [value: string, label: string])[];
  selected?: string | string[] | null;
  error?: string;
  type?: "radio" | "checkbox";
}) {
  const chosen = ([] as string[]).concat(selected ?? []);
  return (
    <fieldset aria-describedby={error ? `${name}-erreur` : undefined}>
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([value, label]) => (
          <label
            key={value}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-field px-4 font-semibold has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input
              type={type}
              name={name}
              value={value}
              defaultChecked={chosen.includes(value)}
              data-erreur={error ? true : undefined}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
      <ErrorText id={`${name}-erreur`}>{error}</ErrorText>
    </fieldset>
  );
}

export function Notice({ tone = "soft", children }: { tone?: "soft" | "danger" | "beurre"; children: ReactNode }) {
  const tones = {
    soft: "bg-soft",
    danger: "bg-danger-soft font-medium text-danger",
    beurre: "bg-beurre text-encre",
  };
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-xl p-4 ${tones[tone]}`}>
      {children}
    </div>
  );
}
