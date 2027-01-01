const TIME = String.raw`(\d{1,2})(?:\s*(?:h(?:eures?)?|:)\s*([0-5]\d)?)`;
const RANGE = new RegExp(String.raw`(\d{1,2})(?:\s*(?:h(?:eures?)?|:)\s*([0-5]\d)?)?\s*(?:à|a|-|–|/)\s*${TIME}`, "gi");

/** Plages lues dans « 11 h à 15 h, 18 h à 23 h 30 », en minutes. Null si le texte n'est pas limpide : on ne devine pas. */
export function readRanges(text: string): { start: number; end: number }[] | null {
  const ranges = [...text.matchAll(RANGE)].map(([, h1, m1, h2, m2]) => {
    const start = Number(h1) * 60 + Number(m1 ?? 0);
    const end = Number(h2) * 60 + Number(m2 ?? 0);
    // Une fin plus tôt que le début est après minuit.
    return { start, end: end <= start ? end + 24 * 60 : end };
  });
  const rest = text.replace(RANGE, "");
  const clear = ranges.length > 0 && !/\d\s*(h|:)/i.test(rest) && ranges.every(({ start, end }) => start <= 24 * 60 && end - start <= 16 * 60);
  return clear ? ranges : null;
}

/** Ce qui se contredit entre le service choisi, les heures écrites et les heures payées. */
export function scheduleConflict(job: { shift: string; schedule: string | null; serviceHours: number | null }) {
  const ranges = job.schedule ? readRanges(job.schedule) : null;
  if (!ranges) return null;
  if (job.shift === "coupure" && ranges.length === 1) {
    return { field: "schedule", message: "Une coupure, c’est deux services. Écrivez les deux, par exemple : 11 h à 15 h, 18 h à 23 h. Sinon, choisissez Midi ou Soir." };
  }
  const present = ranges.reduce((total, { start, end }) => total + end - start, 0) / 60;
  if (job.serviceHours !== null && job.serviceHours > present) {
    const hours = present.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
    return { field: "serviceHours", message: `Les horaires écrits font ${hours} h au total. Corrigez les heures payées ou les horaires.` };
  }
  return null;
}
