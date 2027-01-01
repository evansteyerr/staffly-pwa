import Image from "next/image";
import Link from "next/link";
import { distance, hours, pay, period, serviceTotal } from "@/lib/affichage";
import { CONTRATS, SERVICES } from "@/lib/metiers";
import type { Job } from "@/lib/types";
import { Favori } from "./Favori";

/** Adresse publique des photos. Lue côté serveur ; un composant du navigateur la reçoit en paramètre. */
export const photosUrl = () => `${process.env.SUPABASE_URL}/storage/v1/object/public/photos/`;

export const place = (job: Job) => [job.district, job.city].filter(Boolean).join(", ");

export function Etiquette({ children, active }: { children: React.ReactNode; active?: boolean }) {
  return (
    <span className={`inline-flex rounded px-2 py-0.5 text-sm font-semibold ${active ? "bg-vert-clair text-vert" : "bg-soft"}`}>
      {children}
    </span>
  );
}

export const Urgent = () => <span className="inline-flex rounded bg-vert px-2 py-0.5 text-sm font-semibold text-white">Urgent</span>;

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
    <li className="relative flex gap-3 rounded-lg border border-line bg-white p-3">
      <Photo job={job} className="w-24 flex-none rounded-md" sizes="96px" photos={photos} />
      <div className="min-w-0 flex-1">
        {job.urgent && <p className="mb-1"><Urgent /></p>}
        <h2 className="pr-10 text-[17px]">
          {/* Le lien couvre toute la carte, sauf le cœur. */}
          <Link href={`/offres/${job.id}`} className="after:absolute after:inset-0">{job.skill}</Link>
        </h2>
        <p className="truncate text-[15px] text-muted">{job.establishment}</p>
        <p className="mt-1.5 font-bold">{pay(job)}</p>
        {total && <p className="text-[15px]">Environ {total} brut le service</p>}
        {/* Les heures précises sont sur la page de l'offre. */}
        <p className="text-[15px]">{period(job)} · {job.shift && job.shift !== "autre" ? SERVICES[job.shift] : hours(job)}</p>
        <p className="mt-1 text-[15px] text-muted">
          {[CONTRATS[job.contract], job.distance == null ? place(job) : `${job.city}, ${distance(job.distance)}`].join(" · ")}
        </p>
      </div>
      <div className="absolute top-1 right-1">
        <Favori job={job.id} name={`${job.skill}, ${job.establishment}`} on={job.favorite} canSave={canSave} />
      </div>
    </li>
  );
}
