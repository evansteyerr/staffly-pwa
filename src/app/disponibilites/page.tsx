import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { setDaySlot, setWeekSlot } from "@/app/actions-alertes";
import { Bascule } from "@/components/Bascule";
import { Ecran } from "@/components/Navigation";
import { day as dayName, soon } from "@/lib/affichage";
import { callAsUser, requireRole } from "@/lib/session";
import type { Availability } from "@/lib/types";

export const metadata: Metadata = { title: "Mes disponibilités", robots: { index: false } };

const SEMAINE = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const MOMENTS = [["midi", "Midi"], ["soir", "Soir"]] as const;
const capital = (text: string) => text.replace(/^./, (letter) => letter.toUpperCase());

export default async function Page() {
  if (!(await requireRole("candidat", "/disponibilites"))) redirect("/profil/modifier");
  const { week, days } = await callAsUser<Availability>("my_availability");
  const row = "grid grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2 py-1.5";
  return (
    <Ecran
      current="profil" back={["/profil", "Profil"]} title="Mes disponibilités"
      intro="On te propose les extras qui tombent quand tu es libre."
    >
      <Bascule large on={days[0].soir} run={setDaySlot.bind(null, days[0].day, "soir")} off="Je suis dispo ce soir">
        Tu es dispo ce soir
      </Bascule>
      <p className="mt-2 text-sm text-muted">Valable aujourd’hui seulement. Touche encore pour annuler.</p>

      <h2 className="mt-8 text-xl">Ta semaine habituelle</h2>
      <p className="mt-1 mb-2 text-[15px] text-muted">Libre toute la journée : touche midi et soir.</p>
      <ul className="divide-y divide-line border-y border-line">
        {SEMAINE.map((name, index) => (
          <li key={name} className={row}>
            <span className="font-medium">{name}</span>
            {MOMENTS.map(([shift, label]) => (
              <Bascule key={shift} on={week.includes(`${index + 1}-${shift}`)} run={setWeekSlot.bind(null, index + 1, shift)}>
                {label}<span className="sr-only">, chaque {name.toLowerCase()}</span>
              </Bascule>
            ))}
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-xl">Les 14 prochains jours</h2>
      <p className="mt-1 mb-2 text-[15px] text-muted">Un imprévu ? Change juste ce jour-là.</p>
      <ul className="divide-y divide-line border-y border-line">
        {days.map(({ day, midi, soir }, index) => {
          const name = capital(index < 2 ? soon(day) : dayName(day));
          return (
            <li key={day} className={row}>
              <span className="font-medium">{name}</span>
              {MOMENTS.map(([shift, label]) => (
                <Bascule key={shift} on={shift === "midi" ? midi : soir} run={setDaySlot.bind(null, day, shift)}>
                  {label}<span className="sr-only">, {name.toLowerCase()}</span>
                </Bascule>
              ))}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Personne ne voit ce planning. Si tu postules à un extra, l’établissement voit seulement si tu es libre ce jour-là.
      </p>
      <Link href="/alertes" className="button secondaire mt-6">Régler mes alertes</Link>
    </Ecran>
  );
}
