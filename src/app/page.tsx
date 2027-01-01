import type { Metadata } from "next";
import { PagePreinscription } from "@/components/PagePreinscription";
import { cleanSource } from "@/lib/preinscription";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Page({ searchParams }: PageProps<"/">) {
  return <PagePreinscription role="candidat" source={cleanSource((await searchParams).source)} />;
}
