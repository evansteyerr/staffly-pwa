import type { Metadata } from "next";
import Link from "next/link";
import { enter } from "@/app/actions-compte";
import { Ecran } from "@/components/Entete";
import { safeNext } from "@/lib/formulaires";
import { Entrer } from "./Entrer";

export const metadata: Metadata = { title: "Me connecter", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/entrer">) {
  const { jeton, type, suite } = await searchParams;
  return (
    <Ecran title="Plus qu’un clic" intro="Ce bouton ouvre la session sur cet appareil.">
      {typeof jeton === "string" && typeof type === "string" ? (
        <Entrer run={enter.bind(null, jeton, type, safeNext(suite))} />
      ) : (
        <Link href="/connexion" className="button bg-beurre text-encre">Demander un lien</Link>
      )}
    </Ecran>
  );
}
