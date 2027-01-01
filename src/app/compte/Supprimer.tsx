"use client";

import { useActionState } from "react";
import { deleteAccount } from "@/app/actions-compte";
import { Checkbox, Notice } from "@/components/Champs";

export function Supprimer() {
  const [state, action, pending] = useActionState(deleteAccount, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-3">
      <Checkbox name="confirmation" label="Je veux supprimer ce compte pour toujours." />
      {state.status === "failed" && <Notice tone="danger">{state.message}</Notice>}
      <button disabled={pending} className="button border-2 border-danger text-danger">{pending ? "Un instant…" : "Supprimer le compte"}</button>
    </form>
  );
}
