import type { ApplicationStatus, Job, JobStatus } from "./types";

export const CANDIDATURE: Record<ApplicationStatus, { candidat: string; etablissement: string }> = {
  envoyee: { candidat: "Envoyée", etablissement: "Nouvelle" },
  vue: { candidat: "Vue", etablissement: "Vue" },
  contactee: { candidat: "Il veut te parler", etablissement: "Contactée" },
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
  weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
});
const momentFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
});
export const day = (date: string) => dayFormat.format(new Date(`${date}T00:00:00Z`));
export const moment = (date: string) => momentFormat.format(new Date(date));
export const period = (job: Pick<Job, "startsOn" | "endsOn">) =>
  job.endsOn && job.endsOn !== job.startsOn
    ? `Du ${day(job.startsOn)} au ${day(job.endsOn)}`
    : day(job.startsOn).replace(/^./, (letter) => letter.toUpperCase());
/** Date du jour à Paris, au format AAAA-MM-JJ. */
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
