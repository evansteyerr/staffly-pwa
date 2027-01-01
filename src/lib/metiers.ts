/** Mêmes identifiants que la table skills (un test le vérifie). */
export const METIERS = [
  { id: "serveur", name: "Serveur ou serveuse", family: "salle" },
  { id: "chef-de-rang", name: "Chef ou cheffe de rang", family: "salle" },
  { id: "runner", name: "Runner", family: "salle" },
  { id: "hote-accueil", name: "Hôte ou hôtesse d’accueil", family: "salle" },
  { id: "barman", name: "Barman ou barmaid", family: "bar" },
  { id: "commis-cuisine", name: "Commis de cuisine", family: "cuisine" },
  { id: "cuisinier", name: "Cuisinier ou cuisinière", family: "cuisine" },
  { id: "chef-de-partie", name: "Chef ou cheffe de partie", family: "cuisine" },
  { id: "plongeur", name: "Plongeur ou plongeuse", family: "cuisine" },
  { id: "receptionniste", name: "Réceptionniste", family: "hotel" },
  { id: "agent-etages", name: "Agent ou agente d’étages", family: "hotel" },
] as const;

export const FAMILLES = { salle: "Salle", cuisine: "Cuisine", bar: "Bar", hotel: "Hôtel" } as const;
export const CONTRATS = { extra: "Extra", saison: "Saison", cdd: "CDD", cdi: "CDI" } as const;
export const SERVICES = { midi: "Midi", soir: "Soir", journee: "Journée", coupure: "Coupure", autre: "Autre" } as const;
export const EXPERIENCES = {
  debutant: "Je débute",
  "1-2": "1 à 2 ans",
  "3-5": "3 à 5 ans",
  "6+": "6 ans et plus",
} as const;

export const keys = <T extends object>(value: T) =>
  Object.keys(value) as [keyof T & string, ...(keyof T & string)[]];

export type Famille = keyof typeof FAMILLES;
/** Famille d'un métier, par identifiant ou par nom. */
export const familyOf = (skill: string): Famille =>
  METIERS.find(({ id, name }) => id === skill || name === skill)?.family ?? "salle";
