import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const hash = (value: string) => createHash("sha256").update(value).digest();

/** Vrai si l'appel vient de Vercel, qui envoie CRON_SECRET (voir vercel.json). */
export function isCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  const received = request.headers.get("authorization") ?? "";
  return Boolean(secret) && timingSafeEqual(hash(received), hash(`Bearer ${secret}`));
}
