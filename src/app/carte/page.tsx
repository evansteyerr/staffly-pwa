import type { Metadata } from "next";
import { Navigation } from "@/components/Navigation";
import { photosUrl } from "@/components/Offre";
import { Plan } from "@/components/Plan";
import { Recherche } from "@/components/Recherche";
import { search } from "@/lib/recherche";
import { currentContext } from "@/lib/session";

export const metadata: Metadata = { title: "Carte des offres", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/carte">) {
  const { jobs, params } = await search(await searchParams);
  const canSave = (await currentContext())?.role === "candidat";
  const placed = jobs.filter((job) => job.lat !== null).length;
  return (
    <div data-plein className="flex h-[calc(100dvh-3.5rem-env(safe-area-inset-bottom))] flex-col md:h-dvh">
      <Navigation current="carte" />
      <main className="flex min-h-0 flex-1 flex-col">
        <h1 className="sr-only">Carte des offres</h1>
        <Recherche path="/carte" params={params} />
        <div className="relative min-h-0 flex-1">
        {placed === 0 && (
          <p className="absolute inset-x-4 top-4 z-10 mx-auto max-w-sm rounded-lg border border-line bg-white p-3 text-center">
            Aucune offre sur la carte avec ces filtres.
          </p>
        )}
        <Plan jobs={jobs} canSave={canSave} photos={photosUrl()} />
        </div>
      </main>
    </div>
  );
}
