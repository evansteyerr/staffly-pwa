import "server-only";
import { openDatabase } from "./base";
import { getLegal, getProduct } from "./config";
import { sendEmail } from "./email";
import { alertEmail, cancelledEmail, missionEmail, statusEmail, type Email } from "./email-modeles";
import { createToken } from "./jeton";
import { sendPush } from "./push";

export type Mailer = {
  config: NonNullable<ReturnType<typeof getProduct>>;
  legal: NonNullable<ReturnType<typeof getLegal>>;
  database: ReturnType<typeof openDatabase>;
};
/** `profile` reçoit aussi une notification sur ses appareils. Absent : e-mail seul. */
export type Message = { to: string; profile?: string; content: Email; url?: string };

/** De 21 h à 8 h à Paris, comme private.is_night() dans la base. */
export function isNight(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Paris" }).formatToParts(now).find(({ type }) => type === "hour")!.value);
  return hour < 8 || hour >= 21;
}

function open(): Mailer | null {
  const config = getProduct();
  const legal = getLegal();
  return config && legal && { config, legal, database: openDatabase(config) };
}

/** Par dix : ni trop lent, ni une rafale refusée par Brevo. */
async function each<T>(list: T[], work: (item: T) => Promise<unknown>) {
  const results: PromiseSettledResult<unknown>[] = [];
  for (let start = 0; start < list.length; start += 10) {
    results.push(...(await Promise.allSettled(list.slice(start, start + 10).map(work))));
  }
  return results;
}

/** Notifications sur les appareils. Une panne est notée, l'e-mail est déjà parti. */
async function push({ database }: Mailer, messages: Message[], urgent: boolean) {
  const wanted = new Map(messages.flatMap(({ profile, content, url }) => (profile && url ? [[profile, { title: content.subject, url }]] : [])));
  if (wanted.size === 0) return;
  const targets = await database.pushTargets([...wanted.keys()]);
  const results = await each(targets, async (target) => {
    if (!(await sendPush(target, wanted.get(target.profile)!, urgent))) await database.dropPush(target.endpoint);
  });
  for (const result of results) if (result.status === "rejected") console.error("Notification non envoyée :", result.reason);
}

/** L'action est déjà enregistrée : un envoi en panne est noté, il n'annule rien. */
export async function notify(work: (mailer: Mailer) => Promise<Message[]>) {
  const mailer = open();
  if (!mailer) return;
  try {
    const messages = await work(mailer);
    for (const result of await each(messages, ({ to, content }) => sendEmail(mailer.config, to, content))) {
      if (result.status === "rejected") console.error("E-mail non envoyé :", result.reason);
    }
    // La nuit, le téléphone ne sonne pas : l'e-mail attend le réveil.
    if (!isNight()) await push(mailer, messages, false);
  } catch (error) {
    console.error("Notification impossible :", error);
  }
}

export const notifyCandidates = (applications: string[]) =>
  notify(async ({ config, legal, database }) => {
    const mails = await Promise.all(applications.map((id) => database.applicationMail(id, "applications")));
    const url = `${config.SITE_URL}/candidatures`;
    return mails.flatMap((mail) => {
      const content = mail.candidate && statusEmail({ ...mail, url, editor: legal.LEGAL_NAME });
      return content ? [{ to: mail.candidate!.email, profile: mail.candidate!.id, content, url }] : [];
    });
  });

const TO_MEMBERS: Parameters<typeof missionEmail>[0][] = ["heures", "refusees", "contesteeParExtra"];
const DISPUTES: Parameters<typeof missionEmail>[0][] = ["refusees", "contesteeParExtra", "contesteeParEtablissement"];
/** Un événement de mission, envoyé à la bonne personne. Un désaccord nous arrive aussi. */
async function missionMessages({ config, legal, database }: Mailer, id: string, kind: Parameters<typeof missionEmail>[0]): Promise<Message[]> {
  const mail = await database.applicationMail(id, "mission");
  const members = TO_MEMBERS.includes(kind);
  const url = `${config.SITE_URL}${members ? `/etablissement/offres/${mail.jobId}` : `/missions/${id}`}`;
  const content = missionEmail(kind, { ...mail, url, editor: legal.LEGAL_NAME });
  const people = members ? mail.members : mail.candidate ? [mail.candidate] : [];
  const messages: Message[] = people.map(({ id: profile, email: to }) => ({ to, profile, content, url }));
  if (DISPUTES.includes(kind)) {
    const editor = legal.LEGAL_NAME;
    messages.push({ to: legal.LEGAL_EMAIL, content: missionEmail("litige", { ...mail, url: `${config.SITE_URL}/admin`, editor }) });
  }
  return messages;
}
export const notifyMission = (id: string, kind: Parameters<typeof missionEmail>[0]) =>
  notify((mailer) => missionMessages(mailer, id, kind));

/** Chaque matin. Renvoie le nombre de rappels envoyés. */
export async function sendReminders(): Promise<number> {
  let count = 0;
  await notify(async (mailer) => {
    const messages: Message[] = [];
    await each(await mailer.database.takeReminders(), async ({ application, kind }) => {
      messages.push(...(await missionMessages(mailer, application, kind)));
    });
    count = messages.length;
    return messages;
  });
  return count;
}

/** Prépare l'e-mail d'annulation pour l'autre personne. À envoyer ensuite avec notify(). */
export async function cancelledMessages({ config, legal, database }: Mailer, id: string, reason: string, byCandidate: boolean, page = `/missions/${id}`): Promise<Message[]> {
  const mail = await database.applicationMail(id, "mission");
  const url = `${config.SITE_URL}${byCandidate ? `/etablissement/offres/${mail.jobId}` : page}`;
  const content = cancelledEmail({ ...mail, reason, byCandidate, url, editor: legal.LEGAL_NAME });
  const people = byCandidate ? mail.members : mail.candidate ? [mail.candidate] : [];
  return people.map(({ id: profile, email: to }) => ({ to, profile, content, url }));
}
/** Avant d'effacer un compte : après, on ne saurait plus qui prévenir. */
export async function messagesBeforeLeaving(missions: string[], byCandidate: boolean): Promise<Message[]> {
  const mailer = open();
  if (!mailer) return [];
  return (await Promise.all(missions.map((id) => cancelledMessages(mailer, id, "compte supprimé", byCandidate, "/missions")))).flat();
}

/** Avec une offre : l'alerte urgente, tout de suite. Sans : le résumé du matin. Renvoie le nombre d'envois. */
export async function sendAlerts(job: string | null, limit = 200): Promise<number> {
  const mailer = open();
  if (!mailer) return 0;
  const { config, legal, database } = mailer;
  const people = await database.takeAlerts(job, limit);
  const sent: Message[] = [];
  await each(people, async ({ id, email, firstName, jobs }) => {
    const content = alertEmail({
      firstName, jobs, site: config.SITE_URL, editor: legal.LEGAL_NAME,
      stopUrl: `${config.SITE_URL}/alertes/arreter/${createToken(config.APP_SECRET, "alertes", id)}`,
    });
    try {
      await sendEmail(config, email, content);
      sent.push({ to: email, profile: id, content, url: jobs.length === 1 ? `${config.SITE_URL}/offres/${jobs[0].id}` : `${config.SITE_URL}/offres` });
    } catch (error) {
      console.error("Alerte non envoyée :", error);
      await database.releaseAlerts(id, jobs.map((item) => item.id));
    }
  });
  await push(mailer, sent, job !== null);
  return sent.length;
}
