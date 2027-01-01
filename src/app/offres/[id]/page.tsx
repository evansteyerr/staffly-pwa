import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { Notice } from "@/components/Champs";
import { Ecran } from "@/components/Entete";
import { Etiquette, avantages, place } from "@/components/Offre";
import { CANDIDATURE, pay, period } from "@/lib/affichage";
import { CONTRATS } from "@/lib/metiers";
import { callAsUser, currentContext, currentUser } from "@/lib/session";
import type { JobDetail } from "@/lib/types";
import { Postuler } from "./Postuler";

const load = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) notFound();
  const job = await callAsUser<JobDetail | null>((await currentUser()) ? "get_job" : "get_public_job", { p_job: id });
  return job ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/offres/[id]">): Promise<Metadata> {
  const job = await load((await params).id);
  return {
    title: `${job.skill} à ${job.city}, ${pay(job)}`,
    description: `${job.establishment} recrute : ${job.skill}, ${CONTRATS[job.contract]}. ${period(job)}, ${job.schedule}.`,
    robots: job.open ? undefined : { index: false },
  };
}

export default async function Page({ params }: PageProps<"/offres/[id]">) {
  const job = await load((await params).id);
  const context = await currentContext();
  const suite = `/offres/${job.id}`;
  const rows: [string, string | null][] = [
    ["Dates", period(job)],
    ["Horaires", job.schedule],
    ["Heures par semaine", job.weeklyHours ? `${String(job.weeklyHours).replace(".", ",")} h` : null],
    ["Lieu", place(job)],
    ["Tenue", job.dress],
    ["Ton contact", job.contactName],
  ];
  return (
    <Ecran title={job.skill} intro={<>{job.establishment}{job.cuisine && `, ${job.cuisine}`}</>}>
      <p className="font-display text-2xl font-bold">{pay(job)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Etiquette strong>{CONTRATS[job.contract]}</Etiquette>
        {avantages(job).map((item) => <Etiquette key={item}>{item}</Etiquette>)}
      </div>
      <dl className="mt-5 divide-y divide-line border-y border-line">
        {rows.filter(([, value]) => value).map(([name, value]) => (
          <div key={name} className="flex justify-between gap-6 py-3">
            <dt className="text-muted">{name}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {job.description && <p className="mt-5 whitespace-pre-line leading-relaxed">{job.description}</p>}
      <p className="mt-5 text-sm text-muted">
        L’adresse exacte s’affiche quand tu as postulé. Convention collective : hôtels, cafés,
        restaurants (HCR). L’établissement t’embauche et te paie directement. Tu ne paies jamais rien.
      </p>
      <div className="mt-6">
        {job.mine ? (
          <Link href={`/etablissement/offres/${job.id}`} className="button bg-primary text-on-primary">
            Gérer cette offre
          </Link>
        ) : job.application ? (
          <Notice tone="beurre">
            <p className="font-display text-xl font-bold">
              {job.application === "envoyee" ? "Candidature envoyée" : `Ta candidature : ${CANDIDATURE[job.application].candidat.toLowerCase()}`}
            </p>
            <Link href="/candidatures" className="mt-1 inline-flex min-h-11 items-center font-semibold underline">
              Suivre mes candidatures
            </Link>
          </Notice>
        ) : !job.open ? (
          <Notice>Cette offre n’est plus disponible.</Notice>
        ) : context?.role === "candidat" ? (
          <Postuler job={job.id} firstName={context.firstName} />
        ) : context ? (
          <Notice>Seul un compte candidat peut postuler.</Notice>
        ) : (
          <>
            <Link
              href={(await currentUser()) ? `/profil?suite=${suite}` : `/connexion?suite=${suite}`}
              className="button bg-beurre text-encre"
            >
              Postuler
            </Link>
            <p className="mt-2 text-center text-sm text-muted">Gratuit, sans mot de passe, en une minute.</p>
          </>
        )}
      </div>
    </Ecran>
  );
}
