import Image from "next/image";
import Link from "next/link";
import { distance, hours, period, serviceTotal, shortPay, soon } from "@/lib/affichage";
import { CONTRATS, FAMILLES, familyOf, SERVICES } from "@/lib/metiers";
import type { Job } from "@/lib/types";
import { Favori } from "./Favori";

/** Adresse publique des photos. Lue côté serveur ; un composant du navigateur la reçoit en paramètre. */
export const photosUrl = () => `${process.env.SUPABASE_URL}/storage/v1/object/public/photos/`;

export const place = (job: Job) => [job.district, job.city].filter(Boolean).join(", ");

export function Etiquette({ children, active }: { children: React.ReactNode; active?: boolean }) {
  return (
    <span className={`inline-flex rounded px-2 py-0.5 text-sm font-semibold ${active ? "bg-bleu-clair text-bleu" : "bg-soft"}`}>
      {children}
    </span>
  );
}

/** Bleu et jaune, à l'inverse de l'étiquette prix, pour ne pas se confondre avec elle. */
export const Urgent = ({ job, strip }: { job: Pick<Job, "startsOn">; strip?: boolean }) => (
  <p className={`bg-bleu text-sm font-bold text-jaune ${strip ? "px-3 py-1.5" : "w-fit rounded px-2 py-0.5"}`}>
    Urgent, commence {soon(job.startsOn)}
  </p>
);

export function FamilleNom({ skill, children }: { skill: string; children?: React.ReactNode }) {
  const family = familyOf(skill);
  return <span className={`famille-${family} text-sm font-bold text-(--famille)`}>{children ?? FAMILLES[family]}</span>;
}

/** L'étiquette prix : la signature de chaque offre. */
export function Prix({ job, large }: { job: Pick<Job, "payAmount" | "payUnit">; large?: boolean }) {
  return (
    <p className={`flex items-center bg-jaune font-extrabold whitespace-nowrap text-bleu ${large ? "gap-3 px-4 py-4 text-6xl tracking-tight" : "gap-1.5 px-3 py-2 text-3xl"}`}>
      {shortPay(job).replace("/h", "")}
      <span className={`leading-tight font-semibold tracking-normal ${large ? "text-base" : "text-[13px]"}`}>
        brut<br />{job.payUnit === "heure" ? "de l’heure" : "par mois"}
      </span>
    </p>
  );
}

/** Photo envoyée par l'établissement. Sans photo, on le dit : jamais d'image d'illustration. */
export function Photo({ job, className, sizes, photos = photosUrl() }: {
  job: Pick<Job, "photo" | "establishment">;
  className: string;
  sizes: string;
  photos?: string;
}) {
  return (
    <div className={`relative overflow-hidden bg-soft ${className}`}>
      {/* size-full : au premier chargement, la règle de sécurité (CSP) bloque le style posé par Next. */}
      {job.photo ? (
        <Image
          src={photos + job.photo}
          alt={`Photo : ${job.establishment}`} fill unoptimized sizes={sizes} className="size-full object-cover"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-xs text-muted">Pas de photo</span>
      )}
    </div>
  );
}

export function avantages(job: Job) {
  return [job.meal && "Repas", job.tips && "Pourboires", job.housing && "Logement"].filter(
    (item): item is string => Boolean(item),
  );
}

export function CarteOffre({ job, canSave, photos }: { job: Job; canSave: boolean; photos?: string }) {
  const total = serviceTotal(job);
  return (
    <li className="relative flex flex-col overflow-hidden rounded-lg border border-line bg-white">
      {job.urgent && <Urgent job={job} strip />}
      <div className="flex gap-3 p-3">
        <Photo job={job} className="size-22 flex-none rounded" sizes="88px" photos={photos} />
        <div className="min-w-0 flex-1">
          <FamilleNom skill={job.skillId} />
          <h2 className="pr-9 text-xl">
            {/* Le lien couvre toute la carte, sauf le cœur. */}
            <Link href={`/offres/${job.id}`} className="after:absolute after:inset-0">{job.skill}</Link>
          </h2>
          <p className="mt-0.5 truncate text-[15px]">{job.establishment}</p>
          <p className="text-[15px] text-muted">{job.distance == null ? place(job) : `${job.city}, ${distance(job.distance)}`}</p>
          {total && <p className="text-[15px]">Environ {total} brut le service</p>}
        </div>
      </div>
      <div className="mt-auto flex items-stretch justify-between border-t border-line">
        <div className="px-3 py-2 text-[15px] leading-snug">
          {/* Les heures précises sont sur la page de l'offre. */}
          <p>{period(job)} · {job.shift && job.shift !== "autre" ? SERVICES[job.shift] : hours(job)}</p>
          <p className="text-muted">{CONTRATS[job.contract]}</p>
        </div>
        <Prix job={job} />
      </div>
      <div className={`absolute right-1 ${job.urgent ? "top-9" : "top-1"}`}>
        <Favori job={job.id} name={`${job.skill}, ${job.establishment}`} on={job.favorite} canSave={canSave} />
      </div>
    </li>
  );
}
