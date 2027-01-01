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
  const count = jobs.length === 0 ? "Aucune offre" : jobs.length === 1 ? "1 offre" : `${jobs.length} offres`;
  const where = params.lieu ? ` à ${params.lieu}` : params.autour ? " autour de toi" : "";
  return (
    <>
      <Navigation current="offres" />
      <main>
        <Recherche path="/offres" params={params} title={count + where} />
        <div className="mx-auto max-w-5xl px-4 pt-1 pb-6">
          {point && jobs.length > 0 && <p className="mb-2 text-[15px] text-muted">À moins de 30 km.</p>}
        {jobs.length > 0 ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {jobs.map((job) => <CarteOffre key={job.id} job={job} canSave={canSave} />)}
          </ul>
        ) : (
          <p className="text-muted">
            {filtered ? "Enlève un filtre ou essaie une autre ville." : "Rien pour l’instant. Crée ton profil pour postuler dès la première offre."}
          </p>
        )}
          <Link href="/alertes" className="button secondaire mx-auto mt-6 max-w-sm">Être prévenu des nouvelles offres</Link>
        </div>
      </main>
    </>
  );
}
