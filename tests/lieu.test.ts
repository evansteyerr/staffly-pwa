import { afterEach, expect, test, vi } from "vitest";
import { locateAddress } from "@/lib/lieu";

afterEach(() => vi.unstubAllGlobals());

const place = (score: number, city: string, citycode: string, lng: number, lat: number) =>
  ({ features: [{ geometry: { coordinates: [lng, lat] }, properties: { score, city, citycode } }] });

/** Réponses relevées sur le vrai service. Sans citycode, la rue tombe à Vanves. */
function service(street: object) {
  const asked: URL[] = [];
  vi.stubGlobal("fetch", async (url: URL) => {
    asked.push(url);
    const found = url.searchParams.get("type") === "municipality" ? place(0.95, "Vannes", "56260", -2.752, 47.66)
      : url.searchParams.get("citycode") === "56260" ? street : place(0.77, "Vanves", "92075", 2.285, 48.822);
    return Response.json(found);
  });
  return asked;
}

test("une rue est cherchée dans sa ville, jamais dans une ville qui lui ressemble", async () => {
  const asked = service(place(0.63, "Vannes", "56260", -2.759, 47.656));
  expect(await locateAddress("1 rue de la République", "vannes")).toMatchObject({ lat: 47.656, lng: -2.759 });
  expect(asked).toHaveLength(2);
});

test("une rue inconnue donne le centre de la ville", async () => {
  service(place(0.32, "Vannes", "56260", -2.737, 47.656));
  expect(await locateAddress("1 rue Inexistante", "vannes")).toMatchObject({ lat: 47.66, lng: -2.752 });
});
