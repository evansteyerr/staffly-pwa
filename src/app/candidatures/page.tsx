import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { withdraw } from "@/app/actions-offres";
import { BoutonAction } from "@/components/BoutonAction";
import { Ecran } from "@/components/Entete";
import { Etiquette } from "@/components/Offre";
import { CANDIDATURE, moment, pay, period } from "@/lib/affichage";
import { callAsUser, requireRole } from "@/lib/session";
import type { MyApplication } from "@/lib/types";

export const metadata: Metadata = { title: "Mes candidatures", robots: { index: false } };

export default async function Page() {
  if (!(await requireRole("candidat", "/candidatures"))) redirect("/profil");
  const applications = await callAsUser<MyApplication[]>("my_applications");
  return (
    <Ecran current="/candidatures" title="Mes candidatures">
      {applications.length === 0 && (
        <div className="rounded-2xl bg-soft p-6">
          <p>Tu n’as pas encore postulé. Choisis une offre, un clic suffit.</p>
          <Link href="/offres" className="button mt-4 bg-beurre text-encre">Voir les offres</Link>
        </div>
      )}
      <ul className="flex flex-col gap-4">
        {applications.map(({ id, status, sentAt, job, address, phone }) => (
          <li key={id} className="rounded-2xl border border-line p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-xl">{job?.skill ?? "Offre supprimée"}</h2>
              <Etiquette strong={["contactee", "entretien", "retenue"].includes(status)}>{CANDIDATURE[status].candidat}</Etiquette>
            </div>
            {job && (
              <>
                <p className="mt-1">{job.establishment}, {job.city}</p>
                <p className="text-muted">{period(job)}, {job.schedule}</p>
                <p className="text-muted">{pay(job)}</p>
              </>
            )}
            {address && <p className="mt-3"><strong>Adresse :</strong> {address}</p>}
            {phone && <p><strong>Téléphone :</strong> <a href={`tel:${phone}`} className="text-primary underline">{phone}</a></p>}
            {status === "retenue" && (
              <p className="mt-3 rounded-xl bg-soft p-3">
                Avant de commencer, demande ton contrat écrit. C’est l’établissement qui te déclare et te paie.
              </p>
            )}
            <p className="mt-3 text-sm text-muted">Envoyée le {moment(sentAt)}</p>
            {!["refusee", "retiree"].includes(status) && (
              <div className="mt-3">
                <BoutonAction
                  run={withdraw.bind(null, id)} label="Retirer ma candidature"
                  confirm="L’établissement ne verra plus ta candidature, et tu ne pourras plus postuler à cette offre."
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Ecran>
  );
}
