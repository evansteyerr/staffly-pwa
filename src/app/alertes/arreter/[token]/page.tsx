import type { Metadata } from "next";
import { stopAlerts } from "@/app/actions-alertes";
import { ActionLien } from "@/components/ActionLien";

export const metadata: Metadata = { title: "Arrêter les alertes", robots: { index: false } };

export default async function Page({ params }: PageProps<"/alertes/arreter/[token]">) {
  const { token } = await params;
  return (
    <ActionLien
      run={stopAlerts.bind(null, token)}
      intro={{ title: "Arrêter les alertes ?", text: "Tu ne recevras plus d’offres par e-mail ni en notification. Ton compte reste ouvert." }}
      button="Arrêter les alertes"
      done={{ title: "C’est arrêté", text: "Tu peux les remettre quand tu veux, dans Profil puis Mes alertes." }}
      expired={{ title: "Ce lien n’est pas valable", text: "Il est peut-être incomplet. Essaie de l’ouvrir à nouveau depuis l’e-mail reçu." }}
    />
  );
}
