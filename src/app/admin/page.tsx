import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { closeJob, reviewEstablishment } from "@/app/actions-offres";
import { BoutonAction } from "@/components/BoutonAction";
import { Ecran } from "@/components/Navigation";
import { day, moment, period } from "@/lib/affichage";
import { clock, duration, reasonText, worked } from "@/lib/missions";
import { callAsUser, currentContext } from "@/lib/session";
import type { EstablishmentToReview, FlaggedJob, OpenDispute } from "@/lib/types";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const CHECKS = {
  ouvert: "Trouvé dans l’annuaire officiel, établissement ouvert",
  ferme: "Attention : établissement fermé selon l’annuaire officiel",
  introuvable: "Attention : SIRET introuvable dans l’annuaire officiel",
  indisponible: "Annuaire officiel injoignable, à vérifier à la main",
} as const;
// Restauration (56) et hébergement (55) dans la nomenclature officielle des activités.
const inTrade = (code: string) => /^5[56]/.test(code);

export default async function Page() {
  // Une page introuvable, plutôt qu'un refus : on ne confirme pas qu'elle existe.
  if (!(await currentContext())?.admin) notFound();
  const [toReview, flagged, disputes] = await Promise.all([
    callAsUser<EstablishmentToReview[]>("establishments_to_review"),
    callAsUser<(FlaggedJob | null)[]>("flagged_jobs").then((jobs) => jobs.filter((job) => job !== null)),
    callAsUser<OpenDispute[]>("open_disputes"),
  ]);
  return (
    <Ecran current="profil" title="Admin">
      <h2 className="text-xl">Établissements à valider ({toReview.length})</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {toReview.map((item) => (
          <li key={item.id} className="rounded-lg border border-line p-5">
            <h3 className="text-xl font-bold">{item.name}</h3>
            <p className={`my-3 rounded-lg p-3 font-semibold ${item.result === "ouvert" ? "bg-soft" : "border border-danger text-danger"}`}>
              {item.result ? CHECKS[item.result] : "Contrôle du SIRET pas encore fait"}
            </p>
            <dl className="divide-y divide-line">
              {([
                ["Nom officiel", item.officialName],
                ["Ville officielle", item.officialCity],
                ["Activité", item.activityCode && `${item.activityCode}${inTrade(item.activityCode) ? "" : ", hors hôtellerie et restauration"}`],
                ["SIRET", item.siret],
                ["Adresse déclarée", item.address],
                ["Téléphone déclaré", item.phone],
                ["Inscrit le", moment(item.createdAt)],
              ] as const).filter(([, value]) => value).map(([name, value]) => (
                <div key={name} className="flex justify-between gap-6 py-2">
                  <dt className="text-muted">{name}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="my-3 text-sm">
              Un SIRET est public : il ne prouve pas l’identité de la personne. Appelez le numéro public de l’établissement avant de valider.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <BoutonAction main run={reviewEstablishment.bind(null, item.id, true)} label="Valider" />
              <BoutonAction run={reviewEstablishment.bind(null, item.id, false)} label="Refuser" confirm="L’établissement reçoit un e-mail et ne pourra rien publier." />
            </div>
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-xl">Offres à relire ({flagged.length})</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {flagged.map((job) => (
          <li key={job.id} className="rounded-lg border border-line p-5">
            <h3 className="text-xl font-bold">{job.skill}, {job.establishment}</h3>
            <p className="my-2">Mots repérés : {job.terms.map((term) => `« ${term} »`).join(", ")}</p>
            <Link href={`/offres/${job.id}`} className="mb-2 inline-flex min-h-11 items-center text-bleu underline">Lire l’offre</Link>
            <BoutonAction run={closeJob.bind(null, job.id, "retiree")} label="Retirer l’offre" confirm="L’offre disparaît et les candidats en attente reçoivent un refus poli." />
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-xl">Désaccords ({disputes.length})</h2>
      <ul className="mt-3 flex flex-col gap-4">{disputes.map((item) => <Litige key={item.id} item={item} />)}</ul>
    </Ecran>
  );
}

/** Les deux versions, l'une sous l'autre. */
function Litige({ item }: { item: OpenDispute }) {
  const { clocking, firstName, establishment } = item;
  const line = (hours: { startedAt: string; endedAt: string | null; breakMinutes: number }) =>
    hours.endedAt ? `${clock(hours.startedAt)} à ${clock(hours.endedAt)}, pause ${duration(hours.breakMinutes)}, soit ${duration(worked(hours)!)}` : `arrivée à ${clock(hours.startedAt)}, départ non pointé`;
  const rows = clocking
    ? [[`Pointage de ${firstName}${clocking.manual ? ", écrit après coup" : ""}`, line(clocking)],
       [`Correction de ${establishment}`, clocking.proposal && `${line(clocking.proposal)}. « ${clocking.proposal.reason} »`]]
    : item.kind === "absence" ? [[establishment, `Absence signalée, ${day(item.absentDay!)}`]]
    : [[item.by === "candidat" ? establishment : firstName, `Annulation. Raison : ${reasonText(item.reason)}`]];
  return (
    <li className="rounded-lg border border-line p-5">
      <h3 className="text-xl font-bold">{{ heures: "Heures", absence: "Absence", annulation: "Annulation" }[item.kind]} : {firstName}, {establishment}</h3>
      <p className="text-[15px] text-muted">{item.skill} · {clocking ? day(clocking.day) : period(item)}</p>
      <dl className="mt-3 flex flex-col gap-3 [&_dt]:font-bold">
        {[...rows, [`Réponse de ${item.by === "candidat" ? firstName : establishment}, ${moment(item.openedAt)}`, `« ${item.note} »`]].map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd className="break-words">{value}</dd></div>
        ))}
      </dl>
    </li>
  );
}
