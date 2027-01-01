"use client";

import { useEffect, useRef } from "react";

/** Après un envoi refusé, place le clavier et le lecteur d'écran sur le premier champ en erreur. */
export function useErreurs(state: { status: string }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "invalid") {
      form.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-erreur=true]")?.focus();
    }
  }, [state]);
  return form;
}
