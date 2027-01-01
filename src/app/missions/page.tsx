import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Ecran } from "@/components/Navigation";
import { hours, period } from "@/lib/affichage";
import { clock, duration, progress, totalWorked } from "@/lib/missions";
import { callAsUser, requireRole } from "@/lib/session";
import type { Mission } from "@/lib/types";

export const metadata: Metadata = { title: "Mes missions", robots: { index: false } };

function state(mission: Mission) {
  const { open, canStart, over, missing } = progress(mission);
  if (mission.cancelledAt) return "Annulée";
  if (open) return `En service depuis ${clock(open.startedAt)}`;
  if (canStart) return "C’est aujourd’hui";
  if (mission.clockings.some((item) => item.proposal && !item.validatedAt)) return "Heures corrigées, à lire";
  if (mission.absentDay) return "Absence signalée";
  const total = totalWorked(mission.clockings);
  if (over && missing.length > 0) return "Il manque des heures";
  return total > 0 || over ? `${duration(total)} de travail` : null;
}

export default async function Page() {
  if (!(await requireRole("candidat", "/missions"))) redirect("/profil/modifier");
  const missions = (await callAsUser<Mission[]>("my_missions")).filter(({ job }) => job);
  const ahead = missions.filter((mission) => !mission.cancelledAt && !progress(mission).over).reverse();
  const groups = [["À venir", ahead], ["Passées", missions.filter((mission) => !ahead.includes(mission))]] as const;
  return (
    <Ecran current="profil" back={["/profil", "Profil"]} title="Mes missions">
      {missions.length === 0 && (
        <div className="rounded-lg bg-soft p-6">
          <p>Pas encore de mission. Elle apparaît ici quand tu confirmes ta venue pour un extra.</p>
          <Link href="/offres" className="button mt-4 principal">Voir les offres</Link>
        </div>
      )}
      {groups.map(([name, list]) => list.length > 0 && (
        <section key={name} className="mb-8">
          <h2 className="mb-2 text-xl">{name}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {list.map((mission) => {
              const text = state(mission);
              return (
                <li key={mission.id}>
                  <Link href={`/missions/${mission.id}`} className="block py-4 hover:bg-soft">
                    <h3 className="text-[17px]">{mission.job.skill}</h3>
                    <p>{mission.job.establishment}, {mission.job.city}</p>
                    <p className="text-[15px] text-muted">{period(mission.job)} · {hours(mission.job)}</p>
                    {text && <p className="mt-1 font-semibold">{text}</p>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Ecran>
  );
}
