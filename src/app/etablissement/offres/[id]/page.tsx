import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { contest, reportAbsence, undoAbsence, validateHours } from "@/app/actions-missions";
import { closeJob, moveApplication } from "@/app/actions-offres";
import { keepTalent } from "@/app/actions-alertes";
import { Annuler } from "@/components/Annuler";
import { BoutonAction } from "@/components/BoutonAction";
import { Notice } from "@/components/Champs";
import { Desaccord } from "@/components/Desaccord";
import { Ecran } from "@/components/Navigation";
import { Etiquette, FamilleNom } from "@/components/Offre";
import { Releve } from "@/components/Releve";
import { CANDIDATURE, day, moment, OFFRE, pay, period, phone, soon, today } from "@/lib/affichage";
import { EXPERIENCES } from "@/lib/metiers";
import { clock, plannedBreak, progress, reasonText } from "@/lib/missions";
import { callAsUser, requireRole } from "@/lib/session";
import type { ApplicationStatus, JobDetail, ReceivedApplication } from "@/lib/types";
import { Corriger } from "./Corriger";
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
  const waiting = applications.filter(({ status }) => ["envoyee", "vue"].includes(status)).length;
  const kept = applications.some(({ status, mission }) => status === "retenue" && !mission?.cancelledAt);

  return (
    <Ecran current="offres" back={["/etablissement", "Annonces"]} title={job.skill} intro={`${period(job)}, ${pay(job)}`}>
      <Vues ids={applications.filter(({ status }) => status === "envoyee").map((item) => item.id)} />
      {job.status === "publiee" && waiting > 0 && job.startsOn <= today(2) && (
        <div className="mb-4">
          <Notice tone="danger">
            <strong>{waiting === 1 ? "1 candidat attend une réponse." : `${waiting} candidats attendent une réponse.`}</strong>
            <br />Le travail commence {soon(job.startsOn)}.
          </Notice>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        <Etiquette active={job.status === "publiee"}>{OFFRE[job.status]}</Etiquette>
        <Link href={`/offres/${id}`} className="inline-flex min-h-11 items-center text-bleu underline">Voir l’offre</Link>
      </div>
      {applications.length === 0 && (
        <p className="mt-6 rounded-lg bg-soft p-6">Aucune candidature pour l’instant. Vous recevrez un e-mail à la première.</p>
      )}
      {GROUPS.map(([name, statuses]) => {
        const group = applications.filter(({ status }) => statuses.includes(status));
        return group.length > 0 && (
          <section key={name} className="mt-8">
            <h2 className="text-xl">{name} ({group.length})</h2>
            <ul className="mt-3 flex flex-col gap-4">{group.map((item) => <Candidature key={item.id} item={item} job={job} />)}</ul>
          </section>
        );
      })}
      {["pourvue", "expiree", "retiree"].includes(job.status) && (
        <Link href={`/etablissement/offres/nouvelle?republier=${id}`} className="button principal mt-8">Republier cette offre</Link>
      )}
      {job.status === "publiee" && (
        <section className="mt-10 border-t border-line pt-6">
          <h2 className="mb-3 text-lg">Fermer l’offre</h2>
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

/** Après la confirmation : présence, heures pointées, annulation. */
function Suivi({ id, job, mission }: { id: string; job: JobDetail; mission: NonNullable<ReceivedApplication["mission"]> }) {
  const { open, canCancel, absences } = progress({ ...mission, job });
  const about = (kind: "absence" | "annulation") => mission.disputes.findLast((item) => item.kind === kind && (kind === "annulation" || !item.closedAt));
  const cancelled = about("annulation");
  const absent = about("absence");
  // Après plus de 16 heures, un départ manque : on peut l'ajouter.
  const late = mission.clockings.some((item) => !item.endedAt && item.id !== open?.id);
  return (
    <div className="mt-4 flex flex-col gap-4">
      {mission.cancelledAt && (
        <Notice tone="danger">
          <strong>{mission.cancelledBy === "candidat" ? "Ne peut plus venir." : "Vous avez annulé."}</strong>
          <br />Raison : {reasonText(mission.reason)}.
        </Notice>
      )}
      {cancelled && <p className="break-words"><strong>{cancelled.by === "candidat" ? "L’extra conteste :" : "Votre réponse :"}</strong> « {cancelled.note} »</p>}
      {mission.cancelledBy === "candidat" && !cancelled && (
        <Desaccord tu={false} run={contest.bind(null, id, "annulation")} label="Contester l’annulation" legend="Pourquoi n’êtes-vous pas d’accord ?" />
      )}
      {mission.absentDay && (
        <div className="flex flex-col gap-3">
          <Notice tone="danger"><strong>Absence signalée, {day(mission.absentDay)}.</strong></Notice>
          {absent && <p className="break-words"><strong>Réponse de l’extra :</strong> « {absent.note} »</p>}
          <BoutonAction run={undoAbsence.bind(null, id)} label="Cette personne est bien venue" />
        </div>
      )}
      {open && <Notice tone="ok"><strong>En service depuis {clock(open.startedAt)}</strong></Notice>}
      {(late || mission.clockings.some((item) => item.endedAt)) && (
        <div>
          <h4 className="mb-2 font-bold">Heures pointées</h4>
          <Releve
            clockings={mission.clockings} disputes={mission.disputes}
            actions={(item) => !item.validatedAt && item.id !== open?.id && (
              <div className={`mt-3 grid gap-3 ${item.proposal ? "" : "grid-cols-2"}`}>
                {item.endedAt && <BoutonAction main={!item.proposal} run={validateHours.bind(null, item.id)} label={item.proposal ? "Garder le pointage" : "Valider"} />}
                <Corriger item={item} planned={plannedBreak(job)} />
              </div>
            )}
          />
          <p className="mt-3 text-sm text-muted">Ce relevé vous aide tous les deux. Il ne remplace pas votre décompte du temps de travail.</p>
        </div>
      )}
      {!mission.absentDay && absences.map((date) => (
        <BoutonAction
          key={date} run={reportAbsence.bind(null, id, date)} label={`Signaler une absence${absences.length > 1 ? `, ${soon(date)}` : ""}`}
          confirm="Seulement si la personne n’est pas venue travailler. Elle reçoit un e-mail et peut répondre. Si elle a juste oublié de pointer, demandez-lui d’écrire ses heures."
        />
      ))}
      {canCancel && <Annuler mission={id} who="etablissement" />}
    </div>
  );
}

function Candidature({ item, job }: { item: ReceivedApplication; job: JobDetail }) {
  const { id, status, mission } = item;
  const extra = job.contract === "extra";
  // Un extra se décide vite : on retient. Ailleurs, on propose d'abord un entretien.
  const keepFirst = status === "entretien" || (extra && status === "contactee");
  const move = (next: ApplicationStatus) => moveApplication.bind(null, id, next);
  const interview = (
    <div className="col-span-full"><BoutonAction main={!extra} run={move("entretien")} label="Proposer un entretien" /></div>
  );
  return (
    <li className="rounded-lg border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-xl font-bold">{item.firstName ?? "Candidat"}</h3>
        <Etiquette active={status === "envoyee"}>{mission?.cancelledAt ? "Annulée" : CANDIDATURE[status].etablissement}</Etiquette>
      </div>
      {item.city && item.experience && (
        <p className="mt-1">{item.city}, {item.experience === "debutant" ? "débute" : `${EXPERIENCES[item.experience]} d’expérience`}</p>
      )}
      {item.skills.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-x-3">{item.skills.map((skill) => <FamilleNom key={skill} skill={skill}>{skill}</FamilleNom>)}</p>
      )}
      {item.free !== null && !item.confirmedAt && <p className="mt-2 font-semibold">{item.free ? "Libre ce jour-là" : "A indiqué ne pas être libre ce jour-là"}</p>}
      {status === "retenue" && !item.confirmedAt && extra && <p className="mt-2 font-semibold">N’a pas encore confirmé sa venue</p>}
      {status === "retenue" && item.confirmedAt && !mission?.cancelledAt && <p className="mt-2 font-semibold">A confirmé sa venue le {moment(item.confirmedAt)}</p>}
      {mission && <Suivi id={id} job={job} mission={mission} />}
      {item.about && <p className="mt-3 whitespace-pre-line">{item.about}</p>}
      {item.message && <p className="mt-3 rounded-lg bg-soft p-3 whitespace-pre-line">{item.message}</p>}
      {item.phone && <p className="mt-3"><strong>Téléphone :</strong> <a href={`tel:${item.phone}`} className="text-bleu underline">{phone(item.phone)}</a></p>}
      {item.email && <p className="mt-1 break-words"><strong>E-mail :</strong> <a href={`mailto:${item.email}`} className="text-bleu underline">{item.email}</a></p>}
      {["contactee", "entretien", "retenue"].includes(status) && (
        <Link href={`/messages/${id}`} className="button secondaire mt-3">Écrire un message</Link>
      )}
      <p className="mt-3 text-sm text-muted">Reçue le {moment(item.sentAt)}</p>
      {!["retenue", "refusee"].includes(status) && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          {["envoyee", "vue"].includes(status) && <div className="col-span-full"><BoutonAction main run={move("contactee")} label="Contacter" /></div>}
          {status === "contactee" && !extra && interview}
          <BoutonAction
            run={move("retenue")} label="Retenir" main={keepFirst}
            confirm={`${job.urgent ? "Le candidat reçoit un e-mail et confirme sa venue : l’offre se ferme alors toute seule." : extra ? "Le candidat reçoit un e-mail et confirme sa venue." : "Le candidat reçoit un e-mail."} À vous de faire le contrat et la déclaration d’embauche (DPAE) avant qu’il commence.`}
          />
          <BoutonAction run={move("refusee")} label="Refuser" confirm="Le candidat reçoit un refus poli par e-mail. C’est définitif." />
          {status === "contactee" && extra && interview}
        </div>
      )}
      <div className="mt-3">
        {item.kept
          ? <p className="text-[15px]">Dans <Link href="/etablissement/vivier" className="lien">votre vivier</Link></p>
          : <BoutonAction run={keepTalent.bind(null, id)} label="Garder dans mon vivier" />}
      </div>
    </li>
  );
}
