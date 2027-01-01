import type { CONTRATS, EXPERIENCES, SERVICES } from "./metiers";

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
  shift: keyof typeof SERVICES | null;
  schedule: string | null;
  /** Heures payées pour un service, pour un extra. */
  serviceHours: number | null;
  urgent: boolean;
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
  photo: string | null;
  lat: number | null;
  lng: number | null;
  favorite: boolean;
  /** En km, seulement après une recherche autour d'un lieu. */
  distance?: number | null;
};
export type JobDetail = Job & {
  open: boolean; mine: boolean; application: ApplicationStatus | null;
  /** Délai médian de réponse. Null s'il n'y a pas assez de candidatures pour le mesurer. */
  replyHours: number | null;
  /** Absents pour un visiteur. */
  establishmentId?: string;
  blocked?: boolean;
};
/** Offre proposée par une alerte. `free` : null si la personne n'a pas indiqué ses disponibilités. */
export type AlertJob = Job & { free: boolean | null };
export type MyJob = Job & { applications: number; unseen: number; toCheck: number };
export type FlaggedJob = Job & { terms: string[] };

export type MyApplication = {
  id: string;
  status: ApplicationStatus;
  sentAt: string;
  job: Job | null;
  address: string | null;
  phone: string | null;
  confirmedAt: string | null;
  toConfirm: boolean;
  /** Extra confirmé : la suite est dans Mes missions. */
  mission: boolean;
};
/** Un service pointé. `manual` : écrit après coup, au moins en partie. */
export type Clocking = { id: string; day: string; startedAt: string; endedAt: string | null; breakMinutes: number; manual: boolean;
  validatedAt: string | null;
  /** Correction de l'établissement. Le pointage d'origine reste à côté. */
  proposal: { startedAt: string; endedAt: string; breakMinutes: number; reason: string } | null;
};
export type Dispute = {
  kind: "heures" | "absence" | "annulation"; clocking: string | null; by: "candidat" | "etablissement"; note: string;
  openedAt: string; closedAt: string | null;
};
export type OpenDispute = Omit<Dispute, "clocking" | "closedAt"> & {
  id: string; firstName: string; establishment: string; skill: string; contract: Job["contract"];
  startsOn: string; endsOn: string | null; absentDay: string | null; reason: string | null;
  clocking: Omit<Clocking, "id" | "validatedAt"> | null;
};
type MissionState = {
  cancelledAt: string | null; cancelledBy: "candidat" | "etablissement" | null; reason: string | null; clockings: Clocking[];
  absentDay: string | null; disputes: Dispute[];
};
export type Mission = MissionState & { id: string; job: Job; address: string | null; phone: string | null };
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
  confirmedAt: string | null;
  mission: MissionState | null;
  /** Pour un extra : libre ce jour-là ? Null si le candidat n'a rien indiqué. */
  free: boolean | null;
  kept: boolean;
};
export type Availability = { week: string[]; days: { day: string; midi: boolean; soir: boolean }[] };
type Named = { id: string; name: string };
export type NotificationSettings = {
  offers: boolean; urgent: boolean; night: boolean; applications: boolean; messages: boolean;
  radius: number; blocked: Named[]; pools: Named[];
};
export type Talent = {
  id: string;
  note: string | null;
  firstName: string;
  city: string;
  experience: keyof typeof EXPERIENCES;
  skills: string[];
  jobs: (Pick<Job, "id" | "skill" | "startsOn" | "endsOn" | "contract"> & { invited: boolean })[];
};
export type Context = {
  role: "candidat" | "etablissement";
  firstName: string;
  suspended: boolean;
  admin: boolean;
  unread: number;
  establishment: { id: string; name: string; status: "en_attente" | "valide" | "refuse"; photo: string | null } | null;
  candidate: {
    city: string;
    experience: keyof typeof EXPERIENCES;
    about: string | null;
    phone: string | null;
    postcode: string | null;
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
export type Conversation = {
  id: string;
  status: ApplicationStatus;
  job: Job | null;
  firstName: string | null;
  lastBody: string | null;
  lastAt: string;
  unread: number;
};
export type Thread = Pick<Conversation, "id" | "status" | "job" | "firstName"> & {
  isCandidate: boolean;
  phone: string | null;
  messages: { id: number; body: string; sentAt: string; mine: boolean }[];
};
