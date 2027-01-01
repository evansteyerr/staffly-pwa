import { day } from "@/lib/affichage";
import { clock, duration, totalWorked, worked } from "@/lib/missions";
import type { Clocking } from "@/lib/types";

const capital = (text: string) => text.replace(/^./, (letter) => letter.toUpperCase());

/** Les heures pointées, les mêmes des deux côtés. */
export function Releve({ clockings }: { clockings: Clocking[] }) {
  const done = clockings.filter((item) => item.endedAt);
  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {clockings.map((item) => {
          const minutes = worked(item);
          return (
            <li key={item.id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">{capital(day(item.day))}</p>
                <p>{item.endedAt ? `${clock(item.startedAt)} à ${clock(item.endedAt)}` : `Arrivée à ${clock(item.startedAt)}`}</p>
                <p className="text-sm text-muted">
                  {[item.endedAt && (item.breakMinutes ? `Pause de ${duration(item.breakMinutes)}` : "Sans pause"), item.manual && "écrit après coup"].filter(Boolean).join(", ")}
                </p>
              </div>
              {minutes !== null && <p className="flex-none text-xl font-extrabold">{duration(minutes)}</p>}
            </li>
          );
        })}
      </ul>
      {done.length > 1 && (
        <p className="flex justify-between py-3 text-xl font-extrabold"><span>Total</span><span>{duration(totalWorked(done))}</span></p>
      )}
    </>
  );
}
