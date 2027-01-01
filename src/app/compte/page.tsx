import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Ecran } from "@/components/Navigation";
import { photosUrl } from "@/components/Offre";
import { callAsUser, currentContext, currentUser } from "@/lib/session";
import { Deconnexion } from "./Deconnexion";
import { PhotoEtablissement } from "./PhotoEtablissement";
import { Supprimer } from "./Supprimer";

export const metadata: Metadata = { title: "Compte", robots: { index: false } };

export default async function Page() {
  if (!(await currentUser())) redirect("/connexion");
  const context = await currentContext();
  const missions = context ? (await callAsUser<string[]>("my_upcoming_missions")).length : 0;
  return (
    <Ecran current="profil" back={context?.role === "candidat" ? ["/profil", "Profil"] : undefined} title="Compte">
      {context?.establishment && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg">{context.establishment.name}</h2>
          <PhotoEtablissement name={context.establishment.name} photo={context.establishment.photo} base={photosUrl()} />
        </section>
      )}
      {context?.admin && <Link href="/admin" className="button secondaire mb-3">Admin</Link>}
      {context?.establishment && <Link href="/alertes" className="button secondaire mb-3">Régler les alertes</Link>}
      <Deconnexion />
      <h2 className="mt-10 mb-2 text-lg">Copie des données</h2>
      <p className="mb-4">Un fichier avec tout ce que le compte contient.</p>
      <a href="/compte/export" download className="button secondaire">Télécharger</a>
      <h2 className="mt-10 mb-2 text-lg">Supprimer le compte</h2>
      <p className="mb-4">
        {context?.role === "etablissement"
          ? "L’établissement, ses offres et les candidatures reçues sont effacés tout de suite, sans retour possible."
          : "Le profil et les candidatures sont effacés tout de suite, sans retour possible."}
      </p>
      {missions > 0 && (
        <p className="mb-4 font-semibold">
          {missions === 1 ? "Une mission est prévue : elle sera annulée" : `${missions} missions sont prévues : elles seront annulées`}, et un e-mail partira pour prévenir.
        </p>
      )}
      <Supprimer />
    </Ecran>
  );
}
