import type { ReactNode } from "react";
import { day } from "@/lib/affichage";
import { agreed, clock, duration, totalWorked, worked } from "@/lib/missions";
import type { Clocking, Dispute } from "@/lib/types";

const capital = (text: string) => text.replace(/^./, (letter) => letter.toUpperCase());
const pause = (minutes: number) => (minutes ? `Pause de ${duration(minutes)}` : "Sans pause");

/** Les heures pointées, les mêmes des deux côtés. `actions` : ce que chacun peut répondre. */
export function Releve({ clockings, disputes, actions }: {
  clockings: Clocking[]; disputes: Dispute[]; actions?: (item: Clocking, dispute?: Dispute) => ReactNode;
}) {
  const done = clockings.filter((item) => agreed(item).endedAt);
  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {clockings.map((item) => {
          const minutes = worked(agreed(item));
          const { proposal, validatedAt } = item;
          const dispute = disputes.find(({ clocking, closedAt }) => clocking === item.id && !closedAt);
          const state = validatedAt ? (proposal ? "Correction acceptée" : "Heures validées")
            : dispute ? "Désaccord" : proposal ? "Correction à accepter" : item.endedAt ? "Pas encore validées" : null;
          return (
            <li key={item.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{capital(day(item.day))}</p>
                  <p>{proposal && "Pointé : "}{item.endedAt ? `${clock(item.startedAt)} à ${clock(item.endedAt)}` : `Arrivée à ${clock(item.startedAt)}`}</p>
                  <p className="text-sm text-muted">
                    {[item.endedAt && pause(item.breakMinutes), item.manual && "écrit après coup"].filter(Boolean).join(", ")}
                  </p>
                </div>
                <div className="flex-none text-right">
                  {minutes !== null && <p className="text-xl font-extrabold">{duration(minutes)}</p>}
                  {state && <p className={`text-sm font-semibold ${validatedAt ? "text-bleu" : ""}`}>{state}</p>}
                </div>
              </div>
              {proposal && (
                <div className="mt-2 rounded-lg bg-soft p-3">
                  <p className="flex justify-between gap-3 font-semibold">
                    <span>Corrigé : {clock(proposal.startedAt)} à {clock(proposal.endedAt)}</span>
                    <span>{duration(worked(proposal)!)}</span>
                  </p>
                  <p className="text-sm text-muted">{pause(proposal.breakMinutes)}</p>
                  <p className="mt-1 break-words">« {proposal.reason} »</p>
                </div>
              )}
              {dispute && <p className="mt-2 break-words"><strong>Réponse de l’extra :</strong> « {dispute.note} »</p>}
              {actions?.(item, dispute)}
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
