import { expect, test } from "vitest";
import { readRanges, scheduleConflict } from "@/lib/horaires";
import { cityName, firstNameCase } from "@/lib/noms";

const minutes = (text: string) => readRanges(text)?.map(({ start, end }) => (end - start) / 60) ?? null;

test("les horaires écrits de plusieurs façons sont compris", () => {
  expect(minutes("18h à 23h")).toEqual([5]);
  expect(minutes("18 h à 23 h 30")).toEqual([5.5]);
  expect(minutes("18:00 - 23:30")).toEqual([5.5]);
  expect(minutes("18\u00a0h à 1\u00a0h")).toEqual([7]);
  expect(minutes("11-15h et 18-23h")).toEqual([4, 5]);
  expect(minutes("11h30 à 15h puis 18h30 à 23h")).toEqual([3.5, 4.5]);
});

test("un texte ambigu ne bloque rien", () => {
  for (const text of ["À partir de 18 h", "18 h à minuit", "briefing 17 h 30, 18 h à 23 h", "selon le planning", "2 jours de repos"]) {
    expect(minutes(text), text).toBeNull();
  }
});

test("les horaires qui se contredisent sont signalés", () => {
  const job = { shift: "soir", schedule: "18h à 23h", serviceHours: 5 };
  expect(scheduleConflict(job)).toBeNull();
  expect(scheduleConflict({ ...job, shift: "coupure", serviceHours: 8 })?.field).toBe("schedule");
  expect(scheduleConflict({ ...job, serviceHours: 8 })?.message).toContain("font 5 h");
  expect(scheduleConflict({ shift: "coupure", schedule: "11h à 15h, 18h à 23h", serviceHours: 8 })).toBeNull();
  expect(scheduleConflict({ ...job, schedule: null, serviceHours: 8 })).toBeNull();
});

test("prénoms et villes prennent leurs majuscules, sans changer de ville", () => {
  expect(["jules", "jean-paul", "élodie", "McKenzie"].map(firstNameCase)).toEqual(["Jules", "Jean-Paul", "Élodie", "McKenzie"]);
  expect(cityName("vannes", "Vannes")).toBe("Vannes");
  expect(cityName("st etienne", "Saint-Étienne")).toBe("Saint-Étienne");
  expect(cityName("la roche-sur-yon", undefined)).toBe("La Roche-sur-Yon");
  expect(cityName("villeneuve-d'ascq", undefined)).toBe("Villeneuve-d'Ascq");
  expect(cityName("vanne", "Vannes")).toBe("Vanne");
});
