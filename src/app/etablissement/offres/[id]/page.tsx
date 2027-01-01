import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { closeJob, moveApplication } from "@/app/actions-offres";
import { BoutonAction } from "@/components/BoutonAction";
import { Ecran } from "@/components/Entete";
import { Etiquette } from "@/components/Offre";
import { CANDIDATURE, moment, OFFRE, pay, period } from "@/lib/affichage";
import { EXPERIENCES } from "@/lib/metiers";
import { callAsUser, requireRole } from "@/lib/session";
import type { ApplicationStatus, JobDetail, ReceivedApplication } from "@/lib/types";
import { Vues } from "./Vues";

export const metadata: Metadata = { title: "Candidatures reçues", robots: { index: false } };

const GROUPS: [string, ApplicationStatus[]][] = [
  ["À traiter", ["envoyee", "vue"]],
  ["En discussion", ["contactee", "entretien"]],
  ["Retenues", ["retenue"]],
  ["Refusées", ["refusee"]],
];

export default async function Page({ params }: PageProps<"/etablissement/offres/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  await requireRole("etablissement", "/etablissement");
  const job = await callAsUser<JobDetail | null>("get_job", { p_job: id });
  if (!job?.mine) notFound();
  if (job.status === "brouillon") redirect(`/etablissement/offres/nouvelle?brouillon=${id}`);
  const applications = await callAsUser<ReceivedApplication[]>("job_applications", { p_job: id });
  const kept = applications.some(({ status }) => status === "retenue");

  return (
    <Ecran current="/etablissement" title={job.skill} intro={`${period(job)}, ${pay(job)}`}>
      <Vues ids={applications.filter(({ status }) => status === "envoyee").map((item) => item.id)} />
      <div className="flex flex-wrap items-center gap-x-4">
        <Etiquette strong={job.status === "publiee"}>{OFFRE[job.status]}</Etiquette>
        <Link href={`/offres/${id}`} className="inline-flex min-h-11 items-center text-primary underline">Voir l’offre</Link>
      </div>
      {applications.length === 0 && (
        <p className="mt-6 rounded-2xl bg-soft p-6">Aucune candidature pour l’instant. Vous recevrez un e-mail à la première.</p>
      )}
      {GROUPS.map(([name, statuses]) => {
        const group = applications.filter(({ status }) => statuses.includes(status));
        return group.length > 0 && (
          <section key={name} className="mt-8">
            <h2 className="text-2xl">{name} ({group.length})</h2>
            <ul className="mt-3 flex flex-col gap-4">{group.map((item) => <Candidature key={item.id} item={item} />)}</ul>
          </section>
        );
      })}
      {job.status === "publiee" && (
        <section className="mt-10 border-t border-line pt-6">
          <h2 className="mb-3 text-xl">Fermer l’offre</h2>
          <div className="grid grid-cols-2 gap-3">
            <BoutonAction
              run={closeJob.bind(null, id, "pourvue")} label="Poste pourvu" main={kept}
              confirm={`${kept ? "" : "Vous n’avez retenu personne pour l’instant. "}L’offre disparaît et les candidats sans réponse reçoivent un refus poli par e-mail.`}
            />
            <BoutonAction
              run={closeJob.bind(null, id, "retiree")} label="Retirer l’offre"
              confirm="L’offre disparaît et les candidats sans réponse reçoivent un refus poli par e-mail."
            />
          </div>
        </section>
      )}
    </Ecran>
  );
}

function Candidature({ item }: { item: ReceivedApplication }) {
  const { id, status } = item;
  const move = (next: ApplicationStatus) => moveApplication.bind(null, id, next);
  return (
    <li className="rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-display text-xl font-bold">{item.firstName ?? "Candidat"}</h3>
        <Etiquette strong={status === "envoyee"}>{CANDIDATURE[status].etablissement}</Etiquette>
      </div>
      {item.city && item.experience && (
        <p className="mt-1">{item.city}, {item.experience === "debutant" ? "débute" : `${EXPERIENCES[item.experience]} d’expérience`}</p>
      )}
      {item.skills.length > 0 && <p className="text-muted">{item.skills.join(", ")}</p>}
      {item.about && <p className="mt-3 whitespace-pre-line">{item.about}</p>}
      {item.message && <p className="mt-3 rounded-xl bg-soft p-3 whitespace-pre-line">{item.message}</p>}
      {item.phone && <p className="mt-3"><strong>Téléphone :</strong> <a href={`tel:${item.phone}`} className="text-primary underline">{item.phone}</a></p>}
      {item.email && <p className="mt-1 break-words"><strong>E-mail :</strong> <a href={`mailto:${item.email}`} className="text-primary underline">{item.email}</a></p>}
      <p className="mt-3 text-sm text-muted">Reçue le {moment(item.sentAt)}</p>
      {!["retenue", "refusee"].includes(status) && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          {["envoyee", "vue"].includes(status) && <div className="col-span-full"><BoutonAction main run={move("contactee")} label="Voir ses coordonnées" /></div>}
          {status === "contactee" && <div className="col-span-full"><BoutonAction main run={move("entretien")} label="Proposer un entretien" /></div>}
          <BoutonAction
            run={move("retenue")} label="Retenir" main={status === "entretien"}
            confirm="Le candidat reçoit un e-mail. À vous de faire le contrat et la déclaration d’embauche (DPAE) avant qu’il commence."
          />
          <BoutonAction run={move("refusee")} label="Refuser" confirm="Le candidat reçoit un refus poli par e-mail. C’est définitif." />
        </div>
      )}
    </li>
  );
}
