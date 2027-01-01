import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { Plan } from "@/components/Plan";
import { Favori } from "@/components/Favori";
import { Icone } from "@/components/Icones";
import { avantages, Photo, place, Urgent } from "@/components/Offre";
import { CANDIDATURE, hours, pay, period, replyDelay, serviceTotal, shortPay } from "@/lib/affichage";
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
    description: `${job.establishment} recrute : ${job.skill}, ${CONTRATS[job.contract]}. ${period(job)}, ${hours(job)}.`,
    robots: job.open ? undefined : { index: false },
  };
}

export default async function Page({ params }: PageProps<"/offres/[id]">) {
  const job = await load((await params).id);
  const context = await currentContext();
  const suite = `/offres/${job.id}`;
  const total = serviceTotal(job);
  const rows: [string, React.ReactNode][] = [
    ["Contrat", CONTRATS[job.contract]],
    ["Quand", period(job)],
    ["Horaires", hours(job)],
    ["Total estimé", total && (
      <>
        Environ {total} brut le service
        <span className="block text-sm font-normal text-muted">
          {String(job.serviceHours).replace(".", ",")} h payées × {shortPay(job).replace("/h", "")}, hors congés payés
        </span>
      </>
    )],
    ["Par semaine", job.weeklyHours ? `${String(job.weeklyHours).replace(".", ",")} h` : null],
    ["Avantages", avantages(job).join(", ") || null],
    ["Tenue", job.dress],
    ["À contacter", job.contactName],
  ];
  return (
    <main data-plein className="mx-auto max-w-2xl pb-24">
      <div className="relative">
        <Photo job={job} className={job.photo ? "h-60 sm:h-80" : "h-28"} sizes="(min-width: 672px) 672px, 100vw" />
        <div className="absolute inset-x-3 top-3 flex justify-between">
          <Link href={job.mine ? `/etablissement/offres/${job.id}` : "/offres"} aria-label="Retour" className="inline-flex size-11 items-center justify-center rounded-full bg-white">
            <Icone name="retour" />
          </Link>
          {!job.mine && <Favori job={job.id} name={job.skill} on={job.favorite} canSave={context?.role === "candidat"} />}
        </div>
      </div>
      <div className="px-4 py-5">
        {job.urgent && <p className="mb-2"><Urgent /></p>}
        <h1 className="text-2xl">{job.skill}</h1>
        <p className="mt-1">{job.establishment}{job.cuisine && <span className="text-muted">, {job.cuisine}</span>}</p>
        <p className="mt-3 text-xl font-bold">{pay(job)}</p>
        {job.replyHours !== null && <p className="mt-1 text-muted">Répond le plus souvent en {replyDelay(Number(job.replyHours))}</p>}
        <dl className="mt-5 border-t border-line">
          {rows.filter(([, value]) => value).map(([name, value]) => (
            <div key={name} className="grid grid-cols-[7.5rem_1fr] gap-3 border-b border-line py-3">
              <dt className="text-muted">{name}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        {job.description && (
          <section className="mt-6">
            <h2 className="text-lg">Le poste</h2>
            <p className="mt-2 leading-relaxed whitespace-pre-line">{job.description}</p>
          </section>
        )}
        <section className="mt-6">
          <h2 className="text-lg">Où</h2>
          <p className="mt-1">{place(job)}</p>
          <p className="mb-3 text-[15px] text-muted">Position approximative. Tu vois l’adresse exacte après avoir postulé.</p>
          {job.lat !== null && job.lng !== null && (
            <div className="h-48 overflow-hidden rounded-lg border border-line"><Plan jobs={[job]} fixed /></div>
          )}
        </section>
        <p className="mt-6 text-sm text-muted">
          Convention collective HCR. L’établissement t’embauche et te paie directement. Postuler est gratuit.
        </p>
      </div>
      <div className="bas fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-3">
          <p className="flex-none leading-tight">
            <span className="block text-lg font-bold">{shortPay(job)}</span>
            <span className="text-sm text-muted">{job.payUnit === "heure" ? "brut" : "brut par mois"}</span>
          </p>
          {job.mine ? (
            <Link href={`/etablissement/offres/${job.id}`} className="button principal">Voir les candidats</Link>
          ) : job.application ? (
            <Link href="/candidatures" className="button secondaire">Candidature : {CANDIDATURE[job.application].candidat.toLowerCase()}</Link>
          ) : !job.open ? (
            <p className="flex-1 text-center font-semibold">Offre fermée</p>
          ) : context?.role === "candidat" ? (
            <Postuler job={job.id} title={`${job.skill}, ${job.establishment}`} />
          ) : context ? (
            <p className="flex-1 text-sm text-muted">Pour postuler, il faut un compte candidat.</p>
          ) : (
            <Link href={(await currentUser()) ? `/profil/modifier?suite=${suite}` : `/connexion?suite=${suite}`} className="button principal">
              Postuler
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
