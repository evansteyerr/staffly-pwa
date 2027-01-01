import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Champs";
import { Ecran } from "@/components/Entete";
import { Etiquette } from "@/components/Offre";
import { OFFRE, pay, period } from "@/lib/affichage";
import { callAsUser, requireRole } from "@/lib/session";
import type { MyJob } from "@/lib/types";
import { Inscription } from "./Inscription";

export const metadata: Metadata = { title: "Mes offres", robots: { index: false } };

const people = (job: MyJob) =>
  job.applications === 0 ? "Aucune candidature" : `${job.applications} candidature${job.applications > 1 ? "s" : ""}`;

export default async function Page({ searchParams }: PageProps<"/etablissement">) {
  const context = await requireRole("etablissement", "/etablissement");
  if (!context?.establishment) {
    return (
      <Ecran title="Votre établissement" intro="Nous vérifions chaque établissement avant sa première offre.">
        <Inscription />
      </Ecran>
    );
  }
  const { establishment } = context;
  const jobs = (await callAsUser<(MyJob | null)[]>("my_jobs")).filter((job) => job !== null);
  const { offre } = await searchParams;
  return (
    <Ecran current="/etablissement" title={establishment.name}>
      <div className="flex flex-col gap-4">
        {offre === "publiee" && <Notice tone="beurre">Votre offre est en ligne. Chaque candidature vous sera signalée par e-mail.</Notice>}
        {offre === "brouillon" && <Notice tone="beurre">Votre brouillon est enregistré.</Notice>}
        {establishment.status === "en_attente" && (
          <Notice>Nous vérifions votre établissement. Vous recevrez un e-mail dès que c’est fait. En attendant, préparez un brouillon.</Notice>
        )}
        {establishment.status === "refuse" && (
          <Notice tone="danger">Nous n’avons pas pu vérifier votre établissement. Écrivez-nous à l’adresse des mentions légales.</Notice>
        )}
        <Link href="/etablissement/offres/nouvelle" className="button bg-beurre text-encre">Nouvelle offre</Link>
      </div>
      <ul className="mt-6 flex flex-col gap-4">
        {jobs.map((job) => (
          <li key={job.id}>
            <Link
              href={job.status === "brouillon" ? `/etablissement/offres/nouvelle?brouillon=${job.id}` : `/etablissement/offres/${job.id}`}
              className="block rounded-2xl border border-line p-5 hover:bg-soft"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-xl">{job.skill}</h2>
                <Etiquette>{OFFRE[job.status]}</Etiquette>
              </div>
              <p className="mt-1 text-muted">{period(job)}, {pay(job)}</p>
              {job.status !== "brouillon" && (
                <p className="mt-2 font-semibold">
                  {people(job)}{job.unseen > 0 && `, dont ${job.unseen} à lire`}
                </p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Ecran>
  );
}
