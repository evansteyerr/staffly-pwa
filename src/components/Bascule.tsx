"use client";

import { useOptimistic, useState, useTransition } from "react";

/** Bouton oui/non enregistré tout de suite. `run` renvoie true si c'est fait, sinon le bouton revient en arrière. */
export function Bascule({ on, run, off, children, large }: {
  on: boolean;
  run: (on: boolean) => Promise<boolean>;
  /** Texte quand c'est éteint, s'il est différent. */
  off?: React.ReactNode;
  children: React.ReactNode;
  large?: boolean;
}) {
  const [shown, show] = useOptimistic(on);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  return (
    <div>
      <button
        type="button"
        aria-pressed={shown}
        onClick={() => start(async () => {
          show(!shown);
          setFailed(!(await run(!shown)));
        })}
        className={large
          ? `button ${shown ? "bg-bleu text-jaune" : "principal"}`
          : `min-h-11 w-full cursor-pointer rounded-lg border px-2 ${shown ? "border-bleu bg-bleu font-semibold text-white" : "border-field"}`}
      >
        {shown ? children : off ?? children}
      </button>
      {failed && <p role="alert" className="mt-1 border-l-4 border-rouge pl-2 text-sm font-semibold">Pas enregistré, réessaie.</p>}
    </div>
  );
}
