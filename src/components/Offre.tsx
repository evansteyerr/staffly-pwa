import Link from "next/link";
import { pay, period } from "@/lib/affichage";
import { CONTRATS } from "@/lib/metiers";
import type { Job } from "@/lib/types";

export const place = (job: Job) => [job.district, job.city].filter(Boolean).join(", ");

export function Etiquette({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <span className={`inline-flex rounded-md px-2 py-0.5 text-sm font-semibold ${strong ? "bg-beurre text-encre" : "bg-soft"}`}>
      {children}
    </span>
  );
}

export function avantages(job: Job) {
  return [job.meal && "Repas fourni", job.tips && "Pourboires", job.housing && "Logement"].filter(
    (item): item is string => Boolean(item),
  );
}

export function CarteOffre({ job }: { job: Job }) {
  return (
    <li className="border-b border-line">
      <Link href={`/offres/${job.id}`} className="-mx-3 block rounded-xl px-3 py-5 hover:bg-soft">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-xl">{job.skill}</h2>
          <p className="text-lg font-bold">{pay(job)}</p>
        </div>
        <p className="mt-1">{job.establishment}, {place(job)}</p>
        <p className="text-muted">{period(job)}, {job.schedule}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Etiquette strong>{CONTRATS[job.contract]}</Etiquette>
          {avantages(job).map((item) => <Etiquette key={item}>{item}</Etiquette>)}
        </div>
      </Link>
    </li>
  );
}
