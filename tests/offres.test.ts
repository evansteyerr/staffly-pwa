import { expect, test } from "vitest";
import { hours, period, replyDelay, serviceTotal } from "@/lib/affichage";
import { findDiscrimination } from "@/lib/discrimination";
import { jobSchema, parseForm, safeNext } from "@/lib/formulaires";
import { isNight } from "@/lib/notifier";
import { isPushAddress } from "@/lib/push";

const extra = { contract: "extra", payUnit: "heure", payAmount: 13.5, serviceHours: 5.5 } as const;

test("le total d'un service n'apparaît que pour un extra payé à l'heure, heures connues", () => {
  expect(serviceTotal(extra)).toBe("74 €");
  expect(serviceTotal({ ...extra, serviceHours: null })).toBeNull();
  expect(serviceTotal({ ...extra, contract: "cdi" })).toBeNull();
  expect(serviceTotal({ ...extra, payUnit: "mois" })).toBeNull();
});

test("horaires, dates et délais se lisent bien", () => {
  expect(hours({ shift: "soir", schedule: "18 h à 23 h 30" })).toBe("Soir, 18\u00a0h à 23\u00a0h\u00a030");
  expect(hours({ shift: "midi", schedule: null })).toBe("Midi");
  expect(hours({ shift: "autre", schedule: "6 h à 10 h" })).toBe("6\u00a0h à 10\u00a0h");
  expect(period({ contract: "extra", startsOn: "2027-02-01", endsOn: null })).toBe("Lun. 1er février");
  expect(period({ contract: "cdi", startsOn: "2027-02-11", endsOn: null })).toBe("Dès le jeu. 11 février");
  expect([0.5, 3, 24, 30, 50].map(replyDelay)).toEqual(["moins d’une heure", "3 h", "1 jour", "2 jours", "3 jours"]);
});

const form = (changes: Record<string, string> = {}) => {
  const data = new FormData();
  const values = {
    skill: "serveur", contract: "extra", startsOn: "2027-02-01", endsOn: "", shift: "soir", schedule: "",
    serviceHours: "5,5", weeklyHours: "", payAmount: "13,50", payUnit: "heure", contactName: "Marie",
    dress: "", description: "", ...changes,
  };
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  const result = parseForm(jobSchema, data);
  return result.ok ? result.value : result.errors;
};

test("une offre demande ce qu'il faut, et rien de plus", () => {
  expect(form()).toMatchObject({ shift: "soir", schedule: null, serviceHours: 5.5, payAmount: 13.5, urgent: false });
  expect(form({ shift: "autre" })).toEqual({ schedule: expect.stringContaining("Précisez") });
  expect(form({ serviceHours: "" })).toEqual({ serviceHours: expect.stringContaining("heures payées") });
  expect(form({ contract: "cdi", serviceHours: "", payUnit: "mois" })).toEqual({ weeklyHours: expect.any(String) });
});

test("les critères interdits sont repérés, pas les phrases normales", () => {
  expect(findDiscrimination("On cherche une jeune femme").map(({ reason }) => reason)).toEqual(["âge", "sexe"]);
  expect(findDiscrimination("Service en salle, 45 couverts, équipe de quatre.")).toEqual([]);
});

test("on ne revient après connexion que sur nos pages", () => {
  expect(safeNext("/messages")).toBe("/messages");
  expect(safeNext("https://exemple.com")).toBeNull();
  expect(safeNext("//exemple.com")).toBeNull();
});

test("une notification ne part que vers les services des navigateurs", () => {
  for (const good of ["https://fcm.googleapis.com/fcm/send/a", "https://web.push.apple.com/a", "https://updates.push.services.mozilla.com/a", "https://wns2-par02p.notify.windows.com/w"]) {
    expect(isPushAddress(good), good).toBe(true);
  }
  for (const bad of ["http://fcm.googleapis.com/a", "https://localhost/a", "https://169.254.169.254/", "https://fcm.googleapis.com.exemple.fr/a", "https://fcm.googleapis.com:8443/a", "https://exemple.fr/push.apple.com", "rien", null]) {
    expect(isPushAddress(bad), String(bad)).toBe(false);
  }
});

test("la nuit va de 21 h à 8 h à Paris, été comme hiver", () => {
  const at = (date: string) => isNight(new Date(date));
  expect([at("2027-01-10T06:59:00Z"), at("2027-01-10T07:00:00Z"), at("2027-01-10T19:59:00Z"), at("2027-01-10T20:00:00Z")]).toEqual([true, false, false, true]);
  expect([at("2027-07-10T05:59:00Z"), at("2027-07-10T06:00:00Z"), at("2027-07-10T18:59:00Z"), at("2027-07-10T19:00:00Z")]).toEqual([true, false, false, true]);
});
