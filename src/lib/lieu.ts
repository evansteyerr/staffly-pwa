import "server-only";
import { cityName } from "./noms";

export type Point = { lat: number; lng: number };

/** Service public de l'IGN, sans clé. Null si le lieu est inconnu ou le service en panne. */
export async function locate(query: string, type?: "municipality"): Promise<(Point & { city: string }) | null> {
  const url = new URL("/geocodage/search", process.env.GEO_API_URL ?? "https://data.geopf.fr");
  url.search = new URLSearchParams({ q: query, limit: "1", ...(type && { type }) }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4_000), next: { revalidate: 86_400 } });
    if (!response.ok) throw new Error(`réponse ${response.status}`);
    const body = (await response.json()) as {
      features?: { geometry: { coordinates: [number, number] }; properties: { score: number; city?: string } }[];
    };
    const found = body.features?.[0];
    if (!found || found.properties.score < 0.5) return null;
    const [lng, lat] = found.geometry.coordinates;
    return { lat, lng, city: found.properties.city ?? query };
  } catch (error) {
    console.error("Recherche de lieu impossible :", error);
    return null;
  }
}

/** Écrit la ville avec son nom officiel : « vannes » devient « Vannes ». */
export const officialCity = async (typed: string) => cityName(typed, (await locate(typed, "municipality"))?.city);
