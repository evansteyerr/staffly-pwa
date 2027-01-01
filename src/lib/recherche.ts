import "server-only";
import { CONTRATS, FAMILLES, METIERS } from "./metiers";
import { locate } from "./lieu";
import { callAsUser } from "./session";
import { today } from "./affichage";
import type { Job } from "./types";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** « serveuse », « cuisine », « chef »… vers nos métiers. Vide si rien ne correspond. */
export function matchSkills(query: string) {
  const words = plain(query).split(/\s+/).filter((word) => word.length > 1);
  return METIERS.filter(({ name, family }) => {
    const text = `${plain(name)} ${plain(FAMILLES[family])}`.split(/[\s’']+/);
    return words.every((word) => text.some((part) => part.startsWith(word)));
  }).map((metier) => metier.id);
}

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim().slice(0, 80) : "");
const option = <T extends object>(options: T, value: string) => (Object.hasOwn(options, value) ? value : null);

function endOfWeek() {
  const date = new Date(`${today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + ((7 - date.getUTCDay()) % 7));
  return date.toISOString().slice(0, 10);
}

export type Search = Awaited<ReturnType<typeof search>>;

export async function search(query: Query) {
  const text = { metier: one(query.metier), lieu: one(query.lieu) };
  const family = option(FAMILLES, one(query.famille));
  const contract = option(CONTRATS, one(query.contrat));
  const week = one(query.quand) === "semaine";
  const meal = one(query.repas) === "1";
  const housing = one(query.logement) === "1";

  // « Autour de moi » envoie une position déjà arrondie à 1 km par le navigateur.
  const around = !text.lieu && one(query.autour).match(/^(-?\d{1,2}(?:\.\d{1,2})?),(-?\d{1,3}(?:\.\d{1,2})?)$/);
  const point = around
    ? { lat: Number(around[1]), lng: Number(around[2]) }
    : text.lieu ? await locate(text.lieu, "municipality") : null;
  const skills = text.metier ? matchSkills(text.metier) : null;

  const jobs = (
    await callAsUser<(Job | null)[]>("search_jobs", {
      p_city: text.lieu || null,
      p_lat: point?.lat ?? null, p_lng: point?.lng ?? null,
      p_skills: skills, p_family: family, p_contract: contract,
      p_before: week ? endOfWeek() : null, p_meal: meal, p_housing: housing,
    })
  ).filter((job) => job !== null);

  // Tout ce qui est actif, pour construire l'adresse de chaque filtre.
  const params: Record<string, string> = {};
  if (text.metier) params.metier = text.metier;
  if (around) params.autour = around[0];
  else if (text.lieu) params.lieu = text.lieu;
  if (family) params.famille = family;
  if (contract) params.contrat = contract;
  if (week) params.quand = "semaine";
  if (meal) params.repas = "1";
  if (housing) params.logement = "1";
  return { jobs, params, point };
}
