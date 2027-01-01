import type { Metadata } from "next";
import { unsubscribe } from "@/app/actions";
import { ActionLien } from "@/components/ActionLien";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Supprimer mon inscription", robots: { index: false } };

export default async function Page({ params }: PageProps<"/desinscription/[token]">) {
  const { token } = await params;
  return (
    <ActionLien
      run={unsubscribe.bind(null, token)}
      intro={{
        title: "Supprimer l’inscription ?",
        text: "L’adresse e-mail et les informations liées seront effacées tout de suite.",
      }}
      button="Supprimer mon inscription"
      done={{ title: "C’est effacé", text: `${NOM} n’a plus ces informations et n’enverra plus d’e-mail.` }}
      expired={{
        title: "Ce lien n’est pas valable",
        text: "Il est peut-être incomplet. Essayez de l’ouvrir à nouveau depuis l’e-mail reçu.",
      }}
    />
  );
}
