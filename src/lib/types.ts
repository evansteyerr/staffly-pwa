import type { CONTRATS, EXPERIENCES } from "./metiers";

/** Formes renvoyées par les fonctions SQL de la phase 1. */
export type JobStatus = "brouillon" | "publiee" | "pourvue" | "expiree" | "retiree";
export type ApplicationStatus =
  | "envoyee" | "vue" | "contactee" | "entretien" | "retenue" | "refusee" | "retiree";

export type Job = {
  id: string;
  skill: string;
  skillId: string;
  contract: keyof typeof CONTRATS;
  startsOn: string;
  endsOn: string | null;
  schedule: string;
  weeklyHours: number | null;
  payAmount: number;
  payUnit: "heure" | "mois";
  meal: boolean;
  tips: boolean;
  housing: boolean;
  dress: string | null;
  contactName: string;
  description: string | null;
  status: JobStatus;
  publishedAt: string | null;
  expiresAt: string | null;
  establishment: string;
  cuisine: string | null;
  city: string;
  district: string | null;
};
export type JobDetail = Job & { open: boolean; mine: boolean; application: ApplicationStatus | null };
export type MyJob = Job & { applications: number; unseen: number };
export type FlaggedJob = Job & { terms: string[] };

export type MyApplication = {
  id: string;
  status: ApplicationStatus;
  sentAt: string;
  job: Job | null;
  address: string | null;
  phone: string | null;
};
export type ReceivedApplication = {
  id: string;
  status: ApplicationStatus;
  message: string | null;
  sentAt: string;
  firstName: string | null;
  city: string | null;
  experience: keyof typeof EXPERIENCES | null;
  about: string | null;
  email: string | null;
  phone: string | null;
  skills: string[];
};
export type Context = {
  role: "candidat" | "etablissement";
  firstName: string;
  suspended: boolean;
  admin: boolean;
  establishment: { id: string; name: string; status: "en_attente" | "valide" | "refuse" } | null;
  candidate: {
    city: string;
    experience: keyof typeof EXPERIENCES;
    about: string | null;
    phone: string | null;
    skills: string[];
  } | null;
};
export type EstablishmentToReview = {
  id: string;
  name: string;
  siret: string;
  createdAt: string;
  city: string;
  address: string;
  phone: string;
  result: "ouvert" | "ferme" | "introuvable" | "indisponible" | null;
  officialName: string | null;
  officialCity: string | null;
  activityCode: string | null;
};
