import { expect, test } from "vitest";
import { clock, duration, plannedBreak, progress, totalWorked, worked } from "@/lib/missions";
import type { Clocking, Job } from "@/lib/types";

const job = (changes: Partial<Job> = {}) =>
  ({ startsOn: "2027-01-02", endsOn: null, shift: "soir", schedule: "18 h à 23 h 30", serviceHours: 5, ...changes }) as Job;
const service = (changes: Partial<Clocking> = {}): Clocking =>
  ({ id: "1", day: "2027-01-02", startedAt: "2027-01-02T16:58:00Z", endedAt: "2027-01-02T23:10:00Z", breakMinutes: 30, manual: false, validatedAt: null, proposal: null, ...changes });
const at = (now: string, clockings: Clocking[] = [], changes: Partial<Job> = {}, cancelledAt: string | null = null) =>
  progress({ job: job(changes), clockings, cancelledAt }, Date.parse(now));

test("les heures s'écrivent à l'heure de Paris, pause déduite", () => {
  expect(clock("2027-01-02T23:10:00Z")).toBe("0\u00a0h\u00a010");
  expect(clock("2027-07-02T16:05:00Z")).toBe("18\u00a0h\u00a005");
  expect(duration(worked(service())!)).toBe("5\u00a0h\u00a042");
  expect(worked(service({ endedAt: null }))).toBeNull();
});

test("la pause prévue se calcule, ou on ne dit rien", () => {
  expect(plannedBreak(job())).toBe(30);
  expect(plannedBreak(job({ schedule: "vers 18 h" }))).toBeNull();
  expect(plannedBreak(job({ schedule: "11 h à 15 h, 18 h à 23 h", serviceHours: 8 }))).toBeNull();
});

test("avant, pendant, après minuit, le lendemain", () => {
  expect(at("2027-01-01T20:00:00Z")).toMatchObject({ canStart: false, canCancel: true, missing: [], over: false });
  expect(at("2027-01-02T16:00:00Z")).toMatchObject({ canStart: true, canCancel: true });
  const open = [service({ endedAt: null, breakMinutes: 0 })];
  const midnight = at("2027-01-02T23:30:00Z", open); // 0 h 30 à Paris : encore en service
  expect(midnight).toMatchObject({ canStart: false, canCancel: false, missing: [] });
  expect(midnight.open?.id).toBe("1");
  expect(at("2027-01-03T12:00:00Z", open)).toMatchObject({ open: undefined, missing: ["2027-01-02"], over: true }); // départ oublié
  expect(at("2027-01-03T12:00:00Z", [service()])).toMatchObject({ missing: [], canCancel: false });
  expect(at("2027-01-20T12:00:00Z")).toMatchObject({ missing: [] }); // plus de 14 jours
});

test("une coupure se pointe deux fois, une mission annulée plus du tout", () => {
  const first = [service({ startedAt: "2027-01-02T10:00:00Z", endedAt: "2027-01-02T14:00:00Z" })];
  expect(at("2027-01-02T16:00:00Z", first, { shift: "coupure" }).canStart).toBe(true);
  expect(at("2027-01-03T12:00:00Z", first, { shift: "coupure" }).missing).toEqual(["2027-01-02"]);
  expect(at("2027-01-02T16:00:00Z", first).canStart).toBe(false);
  expect(at("2027-01-02T16:00:00Z", [], {}, "2027-01-01T10:00:00Z")).toMatchObject({ canStart: false, canCancel: false, missing: [] });
});

test("une correction ne compte que si l'extra l'accepte", () => {
  const proposal = { startedAt: "2027-01-02T17:00:00Z", endedAt: "2027-01-02T22:00:00Z", breakMinutes: 0, reason: "Salle fermée" };
  expect(totalWorked([service({ proposal })])).toBe(342);
  expect(totalWorked([service({ proposal, validatedAt: "2027-01-03T10:00:00Z" })])).toBe(300);
  expect(totalWorked([service({ proposal, endedAt: null, validatedAt: "2027-01-03T10:00:00Z" })])).toBe(300);
});

test("une absence se signale une fois le service commencé, jamais avant", () => {
  expect(at("2027-01-02T16:30:00Z").absences).toEqual([]); // 17 h 30
  expect(at("2027-01-02T17:05:00Z").absences).toEqual(["2027-01-02"]);
  expect(at("2027-01-02T17:05:00Z", [], { schedule: null }).absences).toEqual([]);
  expect(at("2027-01-03T09:00:00Z", [], { schedule: null }).absences).toEqual(["2027-01-02"]);
  expect(at("2027-01-03T09:00:00Z", [service()]).absences).toEqual([]);
});
