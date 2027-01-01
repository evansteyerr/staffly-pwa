import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PagePreinscription } from "@/components/PagePreinscription";
import { getProduct } from "@/lib/config";
import { cleanSource } from "@/lib/preinscription";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Page({ searchParams }: PageProps<"/">) {
  if (getProduct()) redirect("/offres");
  return <PagePreinscription role="candidat" source={cleanSource((await searchParams).source)} />;
}
