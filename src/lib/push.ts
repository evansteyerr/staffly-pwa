import "server-only";
import { generateRequestDetails } from "web-push";
import { getLegal, getPush } from "./config";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

/** Services de notification des navigateurs. L'adresse vient du téléphone : on n'appelle rien d'autre. */
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com))$/;

export function isPushAddress(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000 || !URL.canParse(value)) return false;
  const url = new URL(value);
  return (url.protocol === "https:" && !url.port && HOSTS.test(url.hostname)) || url.origin === process.env.PUSH_TEST_ORIGIN;
}

/** Renvoie false si l'appareil n'existe plus : son adresse est alors à effacer. */
export async function sendPush(target: PushTarget, message: { title: string; url: string }, urgent: boolean) {
  const keys = getPush();
  const legal = getLegal();
  if (!keys || !legal || !isPushAddress(target.endpoint)) return true;
  const { endpoint, headers, body } = generateRequestDetails(
    { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
    JSON.stringify(message),
    {
      vapidDetails: { subject: `mailto:${legal.LEGAL_EMAIL}`, ...keys },
      TTL: urgent ? 3 * 3600 : 24 * 3600,
      urgency: urgent ? "high" : "normal",
    },
  );
  const response = await fetch(endpoint, {
    method: "POST", headers: headers as Record<string, string>, body: new Uint8Array(body!), redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404 || response.status === 410) return false;
  if (!response.ok) throw new Error(`Notification refusée : ${response.status}`);
  return true;
}
