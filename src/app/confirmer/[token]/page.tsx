import type { Metadata } from "next";
import { confirm } from "@/app/actions";
import { ActionLien } from "@/components/ActionLien";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Confirmer mon e-mail", robots: { index: false } };

export default async function Page({ params }: PageProps<"/confirmer/[token]">) {
  const { token } = await params;
  return (
    <ActionLien
      run={confirm.bind(null, token)}
      intro={{ title: "Dernière étape", text: "Un clic pour confirmer cette adresse." }}
      button="Je confirme"
      done={{
        title: "C’est confirmé",
        text: `Merci ! Un e-mail partira à l’ouverture de ${NOM}. D’ici là, rien à faire.`,
      }}
      expired={{
        title: "Ce lien ne marche plus",
        text: "Il a plus de 7 jours, ou l’inscription a été supprimée. Il suffit de remplir à nouveau le formulaire pour en recevoir un autre.",
      }}
    />
  );
}
