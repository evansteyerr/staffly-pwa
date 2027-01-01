import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { blockEstablishment } from "@/app/actions-alertes";
import { BoutonAction } from "@/components/BoutonAction";
import { Plan } from "@/components/Plan";
import { Favori } from "@/components/Favori";
import { Icone } from "@/components/Icones";
import { avantages, FamilleNom, Photo, place, Prix, Urgent } from "@/components/Offre";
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
  const canApply = job.open && !job.mine && !job.application && !job.blocked && context?.role !== "etablissement";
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
      <div className="flex items-center justify-between bg-bleu px-1.5 py-1 text-white">
        <Link href={job.mine ? `/etablissement/offres/${job.id}` : "/offres"} aria-label="Retour" className="inline-flex size-11 flex-none items-center justify-center">
          <Icone name="retour" />
        </Link>
        <p className="truncate font-bold">{job.establishment}</p>
        {job.mine ? <span className="size-11" /> : <Favori onBlue job={job.id} name={job.skill} on={job.favorite} canSave={context?.role === "candidat"} />}
      </div>
      {job.photo && <Photo job={job} className="h-48 sm:h-80" sizes="(min-width: 672px) 672px, 100vw" />}
      <Prix job={job} large />
      <div className="px-4 py-5">
        {job.urgent && <div className="mb-2"><Urgent job={job} /></div>}
        <FamilleNom skill={job.skillId} />
        <h1 className="text-3xl">{job.skill}</h1>
        <p className="mt-1">{place(job)}{job.cuisine && <span className="text-muted">, {job.cuisine}</span>}</p>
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
        {context?.role === "candidat" && !job.mine && job.establishmentId && !job.blocked && (
          <div className="mt-6">
            <BoutonAction
              run={blockEstablishment.bind(null, job.establishmentId, true)} label="Cacher mon profil à cet établissement"
              confirm="Il ne verra plus ton profil, tes candidatures chez lui sont retirées, et tu ne reçois plus ses offres. Il n’est pas prévenu."
            />
          </div>
        )}
      </div>
      <div className="bas fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-3">
          {canApply && (
            <p className="flex-none text-[15px] leading-tight text-muted">{context ? <>2 touches,<br />sans CV</> : "Sans CV"}</p>
          )}
          {job.mine ? (
            <Link href={`/etablissement/offres/${job.id}`} className="button principal">Voir les candidats</Link>
          ) : job.application && !job.blocked ? (
            <Link href="/candidatures" className="button secondaire">Candidature : {CANDIDATURE[job.application].candidat.toLowerCase()}</Link>
          ) : job.blocked ? (
            <p className="flex-1 text-[15px]">Ton profil est caché à cet établissement. <Link href="/alertes" className="lien">Changer</Link></p>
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
