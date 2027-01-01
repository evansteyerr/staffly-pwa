import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leave } from "@/app/actions-compte";
import { Ecran } from "@/components/Entete";
import { currentContext, currentUser } from "@/lib/session";
import { Supprimer } from "./Supprimer";

export const metadata: Metadata = { title: "Compte", robots: { index: false } };

export default async function Page() {
  if (!(await currentUser())) redirect("/connexion");
  const context = await currentContext();
  return (
    <Ecran current="/compte" title="Compte">
      <form action={leave}>
        <button className="button border border-field">Se déconnecter</button>
      </form>
      <h2 className="mt-10 mb-2 text-2xl">Copie des données</h2>
      <p className="mb-4">Un fichier avec tout ce que le compte contient.</p>
      <a href="/compte/export" download className="button border border-field">Télécharger</a>
      <h2 className="mt-10 mb-2 text-2xl">Supprimer le compte</h2>
      <p className="mb-4">
        {context?.role === "etablissement"
          ? "L’établissement, ses offres et les candidatures reçues sont effacés tout de suite, sans retour possible."
          : "Le profil et les candidatures sont effacés tout de suite, sans retour possible."}
      </p>
      <Supprimer />
    </Ecran>
  );
}
