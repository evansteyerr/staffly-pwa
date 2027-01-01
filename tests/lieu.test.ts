import { afterEach, expect, test, vi } from "vitest";
import { findTown, locateAddress, locateSearch } from "@/lib/lieu";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const place = (score: number, city: string, citycode: string, lng: number, lat: number) =>
  ({ features: [{ geometry: { coordinates: [lng, lat] }, properties: { score, city, citycode } }] });
const VANNES = place(0.95, "Vannes", "56260", -2.752, 47.66);
const town = { city: "Vannes", citycode: "56260", lat: 47.66, lng: -2.752 };

/** Réponses relevées sur le vrai service. */
function service(answer: (params: URLSearchParams) => object) {
  vi.stubGlobal("fetch", async (url: URL) => Response.json(answer(url.searchParams)));
}

test("une rue est cherchée dans sa ville, jamais dans une ville qui lui ressemble", async () => {
  service((params) => params.get("citycode") === "56260"
    ? place(0.63, "Vannes", "56260", -2.759, 47.656) : place(0.77, "Vanves", "92075", 2.285, 48.822));
  expect(await locateAddress("1 rue de la République", town)).toMatchObject({ lat: 47.656, lng: -2.759 });
});

test("une rue inconnue donne le centre de la ville", async () => {
  service(() => place(0.32, "Vannes", "56260", -2.737, 47.656));
  expect(await locateAddress("1 rue Inexistante", town)).toMatchObject({ lat: 47.66, lng: -2.752 });
});

test("le code postal départage deux villes du même nom", async () => {
  service((params) => params.get("postcode") === "93200"
    ? place(0.5, "Saint-Denis", "93066", 2.361, 48.937) : place(0.96, "Saint-Denis", "97411", 55.444, -20.91));
  expect(await findTown("st denis", "93200")).toMatchObject({ city: "Saint-Denis", place: { citycode: "93066" } });
  expect(await locateSearch("st denis 93200")).toMatchObject({ citycode: "93066" });
});

test("une recherche par code postal seul trouve la ville", async () => {
  service((params) => (params.get("q") === "56000" && params.get("postcode") === "56000" ? VANNES : { features: [] }));
  expect(await locateSearch("56000")).toMatchObject({ city: "Vannes" });
});

test("un code postal d'une autre ville est refusé, une panne ne bloque personne", async () => {
  service(() => ({ features: [] }));
  expect(await findTown("vannes", "93200")).toBeNull();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
  expect(await findTown("vannes", "56000")).toEqual({ city: "Vannes", place: null });
});
