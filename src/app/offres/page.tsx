import type { Metadata } from "next";
import Link from "next/link";
import { Navigation } from "@/components/Navigation";
import { CarteOffre } from "@/components/Offre";
import { Recherche } from "@/components/Recherche";
import { search } from "@/lib/recherche";
import { currentContext } from "@/lib/session";

export const metadata: Metadata = {
  title: "Offres en restauration et hôtellerie",
  description: "Serveur, cuisinier, barman, réceptionniste : toutes les offres, avec le salaire affiché.",
  alternates: { canonical: "/offres" },
};

export default async function Page({ searchParams }: PageProps<"/offres">) {
  const { jobs, params, point } = await search(await searchParams);
  const canSave = (await currentContext())?.role === "candidat";
  const filtered = Object.keys(params).length > 0;
  return (
    <>
      <Navigation current="offres" />
      <div className="sticky top-0 z-10"><Recherche path="/offres" params={params} /></div>
      <main className="mx-auto max-w-5xl px-4 py-4">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h1 className="text-lg">
            {jobs.length === 0 ? "Aucune offre" : jobs.length === 1 ? "1 offre" : `${jobs.length} offres`}
            {point && <span className="font-normal text-muted"> à moins de 30 km</span>}
          </h1>
          {filtered && <Link href="/offres" className="lien inline-flex min-h-11 items-center text-[15px]">Tout effacer</Link>}
        </div>
        {jobs.length > 0 ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {jobs.map((job) => <CarteOffre key={job.id} job={job} canSave={canSave} />)}
          </ul>
        ) : (
          <p className="text-muted">
            {filtered ? "Enlève un filtre ou essaie une autre ville." : "Rien pour l’instant. Crée ton profil pour postuler dès la première offre."}
          </p>
        )}
      </main>
    </>
  );
}
