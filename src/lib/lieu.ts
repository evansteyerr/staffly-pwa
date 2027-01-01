import "server-only";
import { cityName } from "./noms";

export type Point = { lat: number; lng: number };

/** Service public de l'IGN, sans clé. Null si le lieu est inconnu ou le service en panne. */
export async function locate(query: string, type?: "municipality", citycode?: string): Promise<(Point & { city: string; citycode?: string }) | null> {
  const url = new URL("/geocodage/search", process.env.GEO_API_URL ?? "https://data.geopf.fr");
  url.search = new URLSearchParams({ q: query, limit: "1", ...(type && { type }), ...(citycode && { citycode }) }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4_000), next: { revalidate: 86_400 } });
    if (!response.ok) throw new Error(`réponse ${response.status}`);
    const body = (await response.json()) as {
      features?: { geometry: { coordinates: [number, number] }; properties: { score: number; city?: string; citycode?: string } }[];
    };
    const found = body.features?.[0];
    if (!found || found.properties.score < 0.5) return null;
    const [lng, lat] = found.geometry.coordinates;
    return { lat, lng, city: found.properties.city ?? query, citycode: found.properties.citycode };
  } catch (error) {
    console.error("Recherche de lieu impossible :", error);
    return null;
  }
}

/**
 * La ville d'abord, puis la rue dans cette ville seulement : cherchés ensemble,
 * « 1 rue de la République, Vannes » donne Vanves. Rue inconnue : le centre de la ville.
 */
export async function locateAddress(address: string, city: string): Promise<Point | null> {
  const town = await locate(city, "municipality");
  if (!town?.citycode) return town;
  return (await locate(address, undefined, town.citycode)) ?? town;
}

/** Écrit la ville avec son nom officiel : « vannes » devient « Vannes ». */
export const officialCity = async (typed: string) => cityName(typed, (await locate(typed, "municipality"))?.city);
