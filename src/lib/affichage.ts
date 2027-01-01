import { SERVICES } from "./metiers";
import type { ApplicationStatus, Job, JobStatus } from "./types";

export const CANDIDATURE: Record<ApplicationStatus, { candidat: string; etablissement: string }> = {
  envoyee: { candidat: "Envoyée", etablissement: "Nouvelle" },
  vue: { candidat: "Vue", etablissement: "Vue" },
  contactee: { candidat: "On veut te parler", etablissement: "Contactée" },
  entretien: { candidat: "Entretien", etablissement: "Entretien" },
  retenue: { candidat: "Retenue", etablissement: "Retenue" },
  refusee: { candidat: "Refusée", etablissement: "Refusée" },
  retiree: { candidat: "Retirée par toi", etablissement: "Retirée" },
};
export const OFFRE: Record<JobStatus, string> = {
  brouillon: "Brouillon",
  publiee: "En ligne",
  pourvue: "Pourvue",
  expiree: "Expirée",
  retiree: "Retirée",
};

export function pay(job: Pick<Job, "payAmount" | "payUnit">) {
  const amount = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(Number(job.payAmount)) ? 0 : 2,
  }).format(job.payAmount);
  return `${amount} brut ${job.payUnit === "heure" ? "de l’heure" : "par mois"}`;
}

// Une date sans heure est lue en UTC : sinon elle peut reculer d'un jour.
const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short", day: "numeric", month: "long", timeZone: "UTC",
});
const momentFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
});
const first = (text: string) => text.replace(/\b1 (?=\p{L})/u, "1er ");
export const day = (date: string) => first(dayFormat.format(new Date(`${date}T00:00:00Z`)));
export const moment = (date: string) => first(momentFormat.format(new Date(date)));
export const phone = (number: string) => number.replace(/^(0\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, "$1 $2 $3 $4 $5");
export const period = (job: Pick<Job, "startsOn" | "endsOn" | "contract">) =>
  job.endsOn && job.endsOn !== job.startsOn
    ? `Du ${day(job.startsOn)} au ${day(job.endsOn)}`
    : job.contract !== "extra" ? `Dès le ${day(job.startsOn)}`
    : day(job.startsOn).replace(/^./, (letter) => letter.toUpperCase());
/** Date du jour à Paris (ou dans quelques jours), au format AAAA-MM-JJ. */
export const today = (inDays = 0) => new Date(Date.now() + inDays * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
export const distance = (km: number) =>
  km < 1 ? "à moins de 1 km" : `à ${km.toLocaleString("fr-FR", { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
/** Salaire court, pour les repères de la carte. */
export const shortPay = (job: Pick<Job, "payAmount" | "payUnit">) =>
  `${Number(job.payAmount).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(job.payAmount)) ? 0 : 2 })} €${job.payUnit === "heure" ? "/h" : ""}`;
/** « Soir, 18 h à 23 h 30 ». Espaces insécables pour ne pas couper une heure en fin de ligne. */
export const hours = (job: Pick<Job, "shift" | "schedule">) =>
  [job.shift && job.shift !== "autre" && SERVICES[job.shift], job.schedule?.replace(/(\d) h\b(?: (?=\d))?/g, (text) => text.replaceAll(" ", "\u00a0"))]
    .filter(Boolean).join(", ");
/** Total brut estimé d'un service d'extra, à l'euro près. Null s'il manque une donnée. */
export const serviceTotal = (job: Pick<Job, "contract" | "payUnit" | "payAmount" | "serviceHours">) =>
  job.contract === "extra" && job.payUnit === "heure" && job.serviceHours
    ? `${Math.round(Number(job.payAmount) * Number(job.serviceHours)).toLocaleString("fr-FR")} €`
    : null;
export const replyDelay = (hours: number) =>
  hours < 1 ? "moins d’une heure" : hours < 24 ? `${Math.ceil(hours)} h` : `${Math.ceil(hours / 24)} jour${hours > 24 ? "s" : ""}`;
/** « aujourd’hui », « demain », « après-demain », sinon la date. */
export const soon = (date: string) =>
  ["aujourd’hui", "demain", "après-demain"].find((_, index) => today(index) === date) ?? `le ${day(date)}`;
