import "server-only";
import { cityCase, cityName } from "./noms";

export type Point = { lat: number; lng: number };
type Place = Point & { city: string; citycode?: string };
type Within = { type?: "municipality"; citycode?: string; postcode?: string };

/** Service public de l'IGN, sans clé. Null : lieu inconnu. Une panne lève une erreur. */
async function ask(query: string, within: Within): Promise<Place | null> {
  const url = new URL("/geocodage/search", process.env.GEO_API_URL ?? "https://data.geopf.fr");
  url.search = new URLSearchParams({ q: query, limit: "1", ...within }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(4_000), next: { revalidate: 86_400 } });
  if (!response.ok) throw new Error(`réponse ${response.status}`);
  const body = (await response.json()) as {
    features?: { geometry: { coordinates: [number, number] }; properties: { score: number; city?: string; citycode?: string } }[];
  };
  const found = body.features?.[0];
  // Avec un code postal, peu de villes possibles : « st denis » suffit.
  if (!found || found.properties.score < (within.postcode ? 0.4 : 0.5)) return null;
  const [lng, lat] = found.geometry.coordinates;
  return { lat, lng, city: found.properties.city ?? query, citycode: found.properties.citycode };
}

/** Null si le lieu est inconnu ou le service en panne. */
export async function locate(query: string, within: Within = {}) {
  try {
    return await ask(query, within);
  } catch (error) {
    console.error("Recherche de lieu impossible :", error);
    return null;
  }
}

/** « Saint-Denis 93200 », « 93200 » ou « Saint-Denis ». */
export function locateSearch(text: string) {
  const postcode = text.match(/\b\d{5}\b/)?.[0];
  const city = text.replace(postcode ?? "", "").trim();
  return locate(city || text, { type: "municipality", ...(postcode && { postcode }) });
}

/**
 * La ville écrite dans un formulaire, avec son nom officiel : « vannes » devient « Vannes ».
 * Null si le code postal n'est pas le sien. En panne, on garde ce qui est écrit, sans position.
 */
export async function findTown(typed: string, postcode: string): Promise<{ city: string; place: Place | null } | null> {
  try {
    const place = await ask(typed, { type: "municipality", postcode });
    return place && { city: cityName(typed, place.city), place };
  } catch (error) {
    console.error("Recherche de ville impossible :", error);
    return { city: cityCase(typed), place: null };
  }
}

/**
 * La rue, cherchée dans sa ville seulement : sans cela, « 1 rue de la République, Vannes »
 * donne Vanves. Rue inconnue : le centre de la ville.
 */
export async function locateAddress(address: string, town: Place | null): Promise<Point | null> {
  if (!town?.citycode) return town;
  return (await locate(address, { citycode: town.citycode })) ?? town;
}
