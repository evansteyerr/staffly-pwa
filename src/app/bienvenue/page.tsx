import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Ecran } from "@/components/Entete";
import { currentContext, currentUser, homeOf } from "@/lib/session";

export const metadata: Metadata = { title: "Bienvenue", robots: { index: false } };

export default async function Page() {
  if (!(await currentUser())) redirect("/connexion");
  const context = await currentContext();
  if (context) redirect(homeOf(context));
  return (
    <Ecran title="Bienvenue" intro="Un compte sert soit à chercher, soit à recruter.">
      <div className="flex flex-col gap-3">
        <Link href="/profil" className="button bg-beurre text-encre">Je cherche un job</Link>
        <Link href="/etablissement" className="button border border-field">Je recrute</Link>
      </div>
    </Ecran>
  );
}
