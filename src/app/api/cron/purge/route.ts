import { openDatabase } from "@/lib/base";
import { getConfig } from "@/lib/config";
import { isCron } from "@/lib/cron";

/** Appelée chaque nuit : efface ce qui a dépassé sa durée de conservation. */
export async function GET(request: Request) {
  if (!isCron(request)) return new Response("Non autorisé", { status: 401 });
  const config = getConfig();
  if (!config) return new Response("Réglages incomplets", { status: 503 });
  try {
    return Response.json({ deleted: await openDatabase(config).purge() });
  } catch (error) {
    console.error("Purge impossible :", error);
    return new Response("Échec", { status: 500 });
  }
}
