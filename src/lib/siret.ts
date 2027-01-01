import "server-only";

export type SiretCheck = {
  result: "ouvert" | "ferme" | "introuvable" | "indisponible";
  officialName: string | null;
  officialCity: string | null;
  activityCode: string | null;
};
const empty = { officialName: null, officialCity: null, activityCode: null };

/** Annuaire officiel des entreprises : gratuit et sans clé. Une panne n'empêche pas l'inscription. */
export async function checkSiret(siret: string): Promise<SiretCheck> {
  const base = process.env.SIRENE_API_URL ?? "https://recherche-entreprises.api.gouv.fr";
  try {
    const response = await fetch(`${base}/search?q=${siret}&per_page=1`, {
      signal: AbortSignal.timeout(6_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`réponse ${response.status}`);
    const body = (await response.json()) as {
      results?: {
        nom_complet?: string;
        matching_etablissements?: {
          siret: string; etat_administratif?: string; libelle_commune?: string; activite_principale?: string;
        }[];
      }[];
    };
    const company = body.results?.[0];
    const found = company?.matching_etablissements?.find((item) => item.siret === siret);
    if (!found) return { result: "introuvable", ...empty };
    return {
      result: found.etat_administratif === "A" ? "ouvert" : "ferme",
      officialName: company?.nom_complet ?? null,
      officialCity: found.libelle_commune ?? null,
      activityCode: found.activite_principale ?? null,
    };
  } catch (error) {
    console.error("Annuaire des entreprises injoignable :", error);
    return { result: "indisponible", ...empty };
  }
}
