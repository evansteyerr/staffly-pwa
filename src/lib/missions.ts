import { day, hours, soon, today } from "./affichage";
import { readRanges } from "./horaires";
import type { Clocking, Job, Mission } from "./types";

/** Une liste, jamais de texte libre : personne n'a à écrire ici qu'il est malade. */
export const RAISONS = {
  candidat: [
    ["empechement", "J’ai un empêchement"], ["autre_poste", "J’ai trouvé autre chose"],
    ["conditions", "Les conditions ont changé"], ["autre", "Autre raison"],
  ],
  etablissement: [
    ["plus_besoin", "Plus besoin de renfort"], ["fermeture", "Fermeture ou service annulé"], ["autre", "Autre raison"],
  ],
} as const;
/** Lues par l'autre personne. */
export const reasonText = (reason: string | null) =>
  ({ empechement: "un empêchement", autre_poste: "un autre travail", conditions: "les conditions ont changé",
    plus_besoin: "plus besoin de renfort", fermeture: "fermeture ou service annulé" } as Record<string, string>)[reason ?? ""] ?? "autre raison";

const clockFormat = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Paris" });
/** « 17 h 58 », à l'heure de Paris. Espaces insécables. */
export function clock(date: string) {
  const parts = Object.fromEntries(clockFormat.formatToParts(new Date(date)).map(({ type, value }) => [type, value]));
  return `${Number(parts.hour)}\u00a0h\u00a0${parts.minute}`;
}
/** « 5 h 42 », « 45 min ». */
export const duration = (minutes: number) =>
  minutes < 60 ? `${minutes}\u00a0min` : `${Math.floor(minutes / 60)}\u00a0h\u00a0${String(minutes % 60).padStart(2, "0")}`;
/** Minutes de travail, pause déduite. Null tant que le départ manque. */
export const worked = ({ startedAt, endedAt, breakMinutes }: Pick<Clocking, "startedAt" | "endedAt" | "breakMinutes">) =>
  endedAt ? Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 60_000) - breakMinutes : null;
export const totalWorked = (clockings: Clocking[]) => clockings.reduce((total, item) => total + (worked(agreed(item)) ?? 0), 0);
/** Les heures qui comptent : la correction seulement si l'extra l'a acceptée. */
export const agreed = (item: Clocking) => (item.validatedAt && item.proposal) || item;
/** « 17:58 », pour un champ heure. */
export const timeValue = (date: string) =>
  new Date(date).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
/** Pauses proposées, avec celle de l'offre et celle déjà notée. */
export const breakChoices = (...more: (number | null)[]) =>
  [...new Set([0, 15, 30, 45, 60, ...more.filter((item) => item !== null)])].sort((a, b) => a - b)
    .map((minutes) => [String(minutes), minutes === 0 ? "Aucune" : minutes === 60 ? "1 h" : `${minutes} min`] as const);

/** Pause prévue, déduite de l'offre. Null si on ne peut pas la calculer sans deviner. */
export function plannedBreak(job: Pick<Job, "schedule" | "serviceHours">) {
  const ranges = job.schedule ? readRanges(job.schedule) : null;
  if (ranges?.length !== 1 || !job.serviceHours) return null;
  const minutes = ranges[0].end - ranges[0].start - Math.round(job.serviceHours * 60);
  return minutes >= 0 && minutes <= 120 ? minutes : null;
}

const HOUR = 3_600_000;
const nextDay = (date: string) => new Date(Date.parse(date) + 24 * HOUR).toISOString().slice(0, 10);

/** Où en est la mission, à cet instant. */
export function progress({ job, cancelledAt, clockings }: Pick<Mission, "job" | "cancelledAt" | "clockings">, now = Date.now()) {
  const current = new Date(now).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const last = job.endsOn ?? job.startsOn;
  const most = job.shift === "coupure" ? 2 : 1;
  const on = (date: string) => clockings.filter((item) => item.day === date);
  const open = cancelledAt ? undefined
    : clockings.findLast((item) => !item.endedAt && now - Date.parse(item.startedAt) < 16 * HOUR);
  const today = !cancelledAt && current >= job.startsOn && current <= last;
  const canStart = today && !open && on(current).length < most;
  // Jours à compléter à la main : ceux d'avant, et aujourd'hui. Une coupure compte deux services.
  const missing: string[] = [];
  for (let date = job.startsOn; !cancelledAt && date <= last && date <= current; date = nextDay(date)) {
    const late = Date.parse(current) - Date.parse(date) > 14 * 24 * HOUR;
    if (!late && !(open?.day === date) && (on(date).some((item) => !item.endedAt && !item.proposal) || on(date).length < (date === current ? 1 : most))) missing.push(date);
  }
  // Jours où l'établissement peut signaler une absence : service commencé, rien de pointé.
  const start = job.schedule ? readRanges(job.schedule)?.[0]?.start : undefined;
  const [hour, minute] = timeValue(new Date(now).toISOString()).split(":").map(Number);
  const absences = missing.filter((date) => on(date).length === 0
    && (date < current || (start !== undefined && hour * 60 + minute >= start)));
  const latest = clockings.at(-1);
  return {
    open, canStart, missing, absences, over: current > last,
    canUndo: !cancelledAt && !!latest && !latest.manual && !latest.validatedAt && !latest.proposal && now - Date.parse(latest.startedAt) < 10 * 60_000,
    canCancel: !cancelledAt && current <= last && !open
      && !(current === last && on(current).length > 0),
  };
}

const capital = (text: string) => text.replace(/^./, (letter) => letter.toUpperCase());
/** « Ce soir, 18 h », « Demain, 11 h », « Sam. 2 janvier ». */
export function missionTitle(job: Job) {
  const last = job.endsOn ?? job.startsOn;
  const now = today();
  const date = job.startsOn < now && last >= now ? now : job.startsOn;
  const start = job.schedule ? readRanges(job.schedule)?.[0]?.start : undefined;
  const near = date >= now && date <= today(2);
  const name = date === now && job.shift === "soir" ? "ce soir" : near ? soon(date) : day(date);
  return capital(name) + (near && start !== undefined ? `, ${Math.floor(start / 60)}\u00a0h${start % 60 ? `\u00a0${String(start % 60).padStart(2, "0")}` : ""}` : "");
}
export const missionHours = (job: Job) => {
  const pause = plannedBreak(job);
  return hours(job) + (pause ? `, pause de ${duration(pause)}` : "");
};
