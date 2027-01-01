import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { closeJob, reviewEstablishment } from "@/app/actions-offres";
import { BoutonAction } from "@/components/BoutonAction";
import { Ecran } from "@/components/Entete";
import { moment } from "@/lib/affichage";
import { callAsUser, currentContext } from "@/lib/session";
import type { EstablishmentToReview, FlaggedJob } from "@/lib/types";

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
  const [toReview, flagged] = await Promise.all([
    callAsUser<EstablishmentToReview[]>("establishments_to_review"),
    callAsUser<(FlaggedJob | null)[]>("flagged_jobs").then((jobs) => jobs.filter((job) => job !== null)),
  ]);
  return (
    <Ecran current="/admin" title="Admin">
      <h2 className="text-2xl">Établissements à valider ({toReview.length})</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {toReview.map((item) => (
          <li key={item.id} className="rounded-2xl border border-line p-5">
            <h3 className="font-display text-xl font-bold">{item.name}</h3>
            <p className={`my-3 rounded-xl p-3 font-semibold ${item.result === "ouvert" ? "bg-soft" : "bg-danger-soft text-danger"}`}>
              {item.result ? CHECKS[item.result] : "Contrôle du SIRET pas encore fait"}
            </p>
            <dl className="divide-y divide-line">
              {([
                ["Nom officiel", item.officialName],
                ["Ville officielle", item.officialCity],
                ["Activité", item.activityCode && `${item.activityCode}${inTrade(item.activityCode) ? "" : ", hors hôtellerie et restauration"}`],
                ["SIRET", item.siret],
                ["Adresse déclarée", `${item.address}, ${item.city}`],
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
      <h2 className="mt-10 text-2xl">Offres à relire ({flagged.length})</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {flagged.map((job) => (
          <li key={job.id} className="rounded-2xl border border-line p-5">
            <h3 className="font-display text-xl font-bold">{job.skill}, {job.establishment}</h3>
            <p className="my-2">Mots repérés : {job.terms.map((term) => `« ${term} »`).join(", ")}</p>
            <Link href={`/offres/${job.id}`} className="mb-2 inline-flex min-h-11 items-center text-primary underline">Lire l’offre</Link>
            <BoutonAction run={closeJob.bind(null, job.id, "retiree")} label="Retirer l’offre" confirm="L’offre disparaît et les candidats en attente reçoivent un refus poli." />
          </li>
        ))}
      </ul>
    </Ecran>
  );
}
