import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ecran } from "@/components/Navigation";
import { safeNext } from "@/lib/formulaires";
import { currentContext, currentUser, homeOf } from "@/lib/session";
import { Connexion } from "./Connexion";

export const metadata: Metadata = { title: "Se connecter", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/connexion">) {
  const suite = safeNext((await searchParams).suite);
  if (await currentUser()) redirect(suite ?? homeOf(await currentContext()));
  return (
    <Ecran current="profil" title="Connexion ou inscription" intro="Sans mot de passe : on envoie un lien par e-mail.">
      <Connexion suite={suite} />
    </Ecran>
  );
}
