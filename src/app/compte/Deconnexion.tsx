"use client";

import { leave } from "@/app/actions-compte";
import { removePush } from "@/app/alertes/Appareil";

/** Se déconnecter coupe aussi les notifications : la personne suivante ne doit pas les lire. */
export function Deconnexion() {
  return (
    <form action={async () => {
      await removePush();
      await leave();
    }}>
      <button className="button secondaire">Se déconnecter</button>
    </form>
  );
}
