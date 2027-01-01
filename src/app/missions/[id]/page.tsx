import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { undoClocking } from "@/app/actions-missions";
import { Annuler } from "@/components/Annuler";
import { BoutonAction } from "@/components/BoutonAction";
import { Notice } from "@/components/Champs";
import { Ecran } from "@/components/Navigation";
import { Releve } from "@/components/Releve";
import { pay, period, phone as formatPhone, soon, today } from "@/lib/affichage";
import { clock, missionHours, missionTitle, plannedBreak, progress, reasonText } from "@/lib/missions";
import { callAsUser, requireRole } from "@/lib/session";
import type { Mission } from "@/lib/types";
import { Arriver, Oubli, Partir } from "./Pointage";

export const metadata: Metadata = { title: "Ma mission", robots: { index: false } };

export default async function Page({ params }: PageProps<"/missions/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  if (!(await requireRole("candidat", `/missions/${id}`))) redirect("/profil/modifier");
  const [mission] = await callAsUser<Mission[]>("my_missions", { p_application: id });
  if (!mission?.job) notFound();
  const { job, clockings, address, phone } = mission;
  const { open, canStart, canUndo, canCancel, missing, over } = progress(mission);
  const planned = plannedBreak(job);
  const several = job.endsOn !== null && job.endsOn !== job.startsOn;
  const late = missing.some((date) => date < today());
  const forgotten = missing.length > 0 && (
    <section className="mt-7 first:mt-0">
      <h2 className="mb-3 text-xl">Oublié de pointer ?</h2>
      <div className="flex flex-col gap-3">
        {missing.map((date) => {
          const started = clockings.find((item) => item.day === date && !item.endedAt);
          return (
            <Oubli
              key={date} mission={id} day={date} name={soon(date)} planned={planned}
              started={started ? clock(started.startedAt) : null}
            />
          );
        })}
      </div>
    </section>
  );
  return (
    <Ecran current="profil" back={["/missions", "Mes missions"]} title={missionTitle(job)} intro={`${job.skill}, ${job.establishment}`}>
      {mission.cancelledAt && (
        <Notice tone="danger">
          <strong>Mission annulée {mission.cancelledBy === "candidat" ? "par toi" : "par l’établissement"}.</strong>
          <br />Raison : {reasonText(mission.reason)}.
        </Notice>
      )}
      {canStart && (
        <>
          {clockings.length > 0 && job.shift === "coupure" && <p className="mb-3 font-semibold">Deuxième service de la coupure ?</p>}
          <Arriver mission={id} />
        </>
      )}
      {open && (
        <>
          <p className="mb-3 text-lg font-semibold">En service depuis {clock(open.startedAt)}</p>
          <Partir mission={id} planned={planned} />
        </>
      )}
      {canUndo && <div className="mt-3"><BoutonAction run={undoClocking.bind(null, id)} label="Touché par erreur ? Effacer" /></div>}

      {clockings.some((item) => item.endedAt) && (
        <section className="mt-7 first:mt-0">
          <h2 className="mb-2 text-xl">Tes heures</h2>
          <Releve clockings={clockings} />
          <p className="mt-3 text-[15px] text-muted">
            L’établissement voit les mêmes. Ce relevé vous aide tous les deux, il ne remplace pas son décompte du temps de travail.
          </p>
        </section>
      )}
      {late && forgotten}

      <dl className="mt-7 first:mt-0 flex flex-col gap-3 [&_dt]:font-bold">
        {several && <div><dt>Dates</dt><dd>{period(job)}</dd></div>}
        <div><dt>Horaires</dt><dd>{missionHours(job)}</dd></div>
        <div><dt>Salaire</dt><dd>{pay(job)}</dd></div>
        {address && <div><dt>Adresse</dt><dd>{address}</dd></div>}
        <div>
          <dt>Demande</dt>
          <dd>{job.contactName}{phone && <>, <a href={`tel:${phone}`} className="text-bleu underline">{formatPhone(phone)}</a></>}</dd>
        </div>
        {job.dress && <div><dt>Tenue</dt><dd>{job.dress}</dd></div>}
      </dl>
      {/* Le jour même, l'oubli passe après les informations utiles. */}
      {!late && forgotten}
      {!over && !mission.cancelledAt && (
        <p className="mt-5 rounded-lg bg-soft p-3">Ton contrat doit être écrit. C’est l’établissement qui te déclare et te paie.</p>
      )}
      <div className="mt-5 flex flex-col gap-3">
        <Link href={`/messages/${id}`} className="button secondaire">Écrire à l’établissement</Link>
        {canCancel && <Annuler mission={id} who="candidat" />}
      </div>
    </Ecran>
  );
}
