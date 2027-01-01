import { createHash, timingSafeEqual } from "node:crypto";
import { openDatabase } from "@/lib/base";
import { getConfig } from "@/lib/config";

const hash = (value: string) => createHash("sha256").update(value).digest();

/** Appelée chaque nuit par Vercel, qui envoie CRON_SECRET (voir vercel.json). */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const received = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(hash(received), hash(`Bearer ${secret}`))) {
    return new Response("Non autorisé", { status: 401 });
  }
  const config = getConfig();
  if (!config) return new Response("Réglages incomplets", { status: 503 });
  try {
    return Response.json({ deleted: await openDatabase(config).purge() });
  } catch (error) {
    console.error("Purge impossible :", error);
    return new Response("Échec", { status: 500 });
  }
}
