import type { Metadata } from "next";
import Link from "next/link";
import { Ecran } from "@/components/Entete";
import { CarteOffre } from "@/components/Offre";
import { CONTRATS, FAMILLES } from "@/lib/metiers";
import { callAsUser } from "@/lib/session";
import type { Job } from "@/lib/types";

export const metadata: Metadata = {
  title: "Offres en restauration et hôtellerie",
  description: "Serveur, cuisinier, barman, réceptionniste : toutes les offres, avec le salaire affiché.",
  alternates: { canonical: "/offres" },
};

const pick = <T extends object>(options: T, value: unknown) =>
  typeof value === "string" && Object.hasOwn(options, value) ? value : null;

export default async function Page({ searchParams }: PageProps<"/offres">) {
  const query = await searchParams;
  const city = typeof query.ville === "string" ? query.ville.trim().slice(0, 80) : "";
  const family = pick(FAMILLES, query.metier);
  const contract = pick(CONTRATS, query.contrat);
  const jobs = (await callAsUser<(Job | null)[]>("search_jobs", {
    p_city: city || null, p_family: family, p_contract: contract,
  })).filter((job) => job !== null);
  const filtered = Boolean(city || family || contract);
  const select = "h-13 w-full rounded-xl border border-field bg-ground px-3 text-base";

  return (
    <Ecran current="/offres" wide title={jobs.length === 0 ? "Offres" : jobs.length === 1 ? "1 offre" : `${jobs.length} offres`}>
      <form className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="ville" className="mb-1.5 block font-semibold">Ville</label>
          <input id="ville" name="ville" defaultValue={city} placeholder="Toutes" className={select} />
        </div>
        {([["metier", "Métier", FAMILLES, family], ["contrat", "Contrat", CONTRATS, contract]] as const).map(
          ([name, label, options, value]) => (
            <div key={name}>
              <label htmlFor={name} className="mb-1.5 block font-semibold">{label}</label>
              <select id={name} name={name} defaultValue={value ?? ""} className={select}>
                <option value="">Tous</option>
                {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
              </select>
            </div>
          ),
        )}
        <button className="button col-span-2 bg-primary text-on-primary sm:col-span-1">Filtrer</button>
      </form>
      {jobs.length > 0 ? (
        <ul className="mt-4">{jobs.map((job) => <CarteOffre key={job.id} job={job} />)}</ul>
      ) : (
        <div className="mt-8 rounded-2xl bg-soft p-6">
          <p className="font-display text-xl font-bold">
            {filtered ? "Aucune offre avec ces filtres" : "Aucune offre en ce moment"}
          </p>
          <p className="mt-2">
            {filtered ? "Essaie une ville voisine ou un autre métier." : "Les premières arrivent bientôt. Crée ton profil pour être prêt à postuler."}
          </p>
          <Link href={filtered ? "/offres" : "/profil"} className="button mt-4 border border-field sm:w-auto">
            {filtered ? "Voir toutes les offres" : "Créer mon profil"}
          </Link>
        </div>
      )}
    </Ecran>
  );
}
