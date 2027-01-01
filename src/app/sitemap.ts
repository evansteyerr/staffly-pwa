import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { siteUrl } from "@/lib/config";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return ["/", "/recruter", "/mentions-legales", "/confidentialite", "/cookies"].map((path) => ({
    url: `${siteUrl()}${path}`,
  }));
}
