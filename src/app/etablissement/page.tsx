import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Champs";
import { Ecran } from "@/components/Navigation";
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
    <Ecran current="offres" title={establishment.name}>
      <div className="flex flex-col gap-4">
        {offre === "publiee" && <Notice tone="ok">Votre offre est en ligne. Chaque candidature vous sera signalée par e-mail.</Notice>}
        {offre === "brouillon" && <Notice tone="ok">Votre brouillon est enregistré.</Notice>}
        {establishment.status === "en_attente" && (
          <Notice>Nous vérifions votre établissement. Vous recevrez un e-mail dès que c’est fait. En attendant, préparez un brouillon.</Notice>
        )}
        {establishment.status === "refuse" && (
          <Notice tone="danger">Nous n’avons pas pu vérifier votre établissement. Écrivez-nous à l’adresse des mentions légales.</Notice>
        )}
        {!establishment.photo && (
          <p className="rounded-lg border border-line p-4">
            Vos offres s’affichent sans photo. <Link href="/compte" className="lien">Ajouter une photo de chez vous</Link>
          </p>
        )}
        <Link href="/etablissement/offres/nouvelle" className="button principal">Publier une offre</Link>
        <Link href="/etablissement/vivier" className="button secondaire">Mon vivier</Link>
      </div>
      <ul className="mt-6 divide-y divide-line border-t border-line">
        {jobs.map((job) => (
          <li key={job.id}>
            <Link
              href={job.status === "brouillon" ? `/etablissement/offres/nouvelle?brouillon=${job.id}` : `/etablissement/offres/${job.id}`}
              className="block py-4 hover:bg-soft"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[17px]">{job.skill}</h2>
                <span className="flex flex-none gap-1.5">
                  {job.status === "publiee" && job.urgent && <span className="rounded bg-bleu px-2 py-0.5 text-sm font-bold text-jaune">Urgent</span>}
                  <Etiquette active={job.status === "publiee"}>{OFFRE[job.status]}</Etiquette>
                </span>
              </div>
              <p className="text-[15px] text-muted">{period(job)}, {pay(job)}</p>
              {job.toCheck > 0 && (
                <p className="mt-1 font-bold">
                  {job.toCheck === 1 ? "1 service à valider" : `${job.toCheck} services à valider`} <span className="ml-0.5 inline-block size-2.5 rounded-full bg-rouge" />
                </p>
              )}
              {job.status !== "brouillon" && (
                <p className="mt-1">
                  {people(job)}{job.unseen > 0 && (
                    <strong>, {job.unseen} à lire <span className="ml-0.5 inline-block size-2.5 rounded-full bg-rouge" /></strong>
                  )}
                </p>
              )}
            </Link>
            {["pourvue", "expiree", "retiree"].includes(job.status) && (
              <Link href={`/etablissement/offres/nouvelle?republier=${job.id}`} className="lien -mt-2 mb-2 inline-flex min-h-11 items-center">
                Republier<span className="sr-only"> {job.skill}</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Ecran>
  );
}
