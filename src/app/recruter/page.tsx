import type { Metadata } from "next";
import { PagePreinscription } from "@/components/PagePreinscription";
import { cleanSource } from "@/lib/preinscription";

export const metadata: Metadata = {
  title: "Recruter en restauration et hôtellerie à Vannes",
  description:
    "Restaurants et hôtels de Vannes : inscrivez-vous pour recruter avec Staffly dès l’ouverture.",
  alternates: { canonical: "/recruter" },
};

export default async function Page({ searchParams }: PageProps<"/recruter">) {
  return (
    <PagePreinscription role="etablissement" source={cleanSource((await searchParams).source)} />
  );
}
