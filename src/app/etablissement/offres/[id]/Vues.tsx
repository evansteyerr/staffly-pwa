"use client";

import { useEffect, useRef } from "react";
import { markSeen } from "@/app/actions-offres";

/** Note les candidatures comme vues quand la page s'affiche pour de vrai. */
export function Vues({ ids }: { ids: string[] }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || ids.length === 0) return;
    sent.current = true;
    void markSeen(ids);
  }, [ids]);
  return null;
}
