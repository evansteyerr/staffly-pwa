import type { Metadata } from "next";
import Link from "next/link";
import { Ecran } from "@/components/Navigation";
import { PagePreinscription } from "@/components/PagePreinscription";
import { getProduct } from "@/lib/config";
import { cleanSource } from "@/lib/preinscription";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = {
  title: "Recruter en restauration et hôtellerie",
  description:
    `Restaurants et hôtels : inscrivez-vous pour recruter avec ${NOM} dès l’ouverture.`,
  alternates: { canonical: "/recruter" },
};

export default async function Page({ searchParams }: PageProps<"/recruter">) {
  if (getProduct()) {
    return (
      <Ecran title="Vous recrutez ?" intro="Restaurants, bars et hôtels, partout en France.">
        <ol className="mb-6 list-decimal space-y-2 pl-5">
          <li>Inscrivez votre établissement avec son SIRET.</li>
          <li>Nous le vérifions.</li>
          <li>Publiez une offre, avec le salaire.</li>
          <li>Choisissez parmi les candidats et appelez-les.</li>
        </ol>
        <Link href="/connexion?suite=/etablissement" className="button principal">Inscrire mon établissement</Link>
        <p className="mt-4 text-sm text-muted">Le contrat se signe entre vous et le salarié. Nous faisons la mise en relation.</p>
      </Ecran>
    );
  }
  return (
    <PagePreinscription role="etablissement" source={cleanSource((await searchParams).source)} />
  );
}
