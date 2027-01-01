import { isCron } from "@/lib/cron";
import { sendAlerts } from "@/lib/notifier";

export const maxDuration = 60;

/** Appelée chaque matin : un seul e-mail par personne, avec les nouvelles offres qui lui vont. */
export async function GET(request: Request) {
  if (!isCron(request)) return new Response("Non autorisé", { status: 401 });
  try {
    return Response.json({ sent: await sendAlerts(null) });
  } catch (error) {
    console.error("Alertes impossibles :", error);
    return new Response("Échec", { status: 500 });
  }
}
