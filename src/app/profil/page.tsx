import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Ecran } from "@/components/Navigation";
import { EXPERIENCES } from "@/lib/metiers";
import { currentContext, currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Profil", robots: { index: false } };

export default async function Page() {
  const connected = (await currentUser()) !== null;
  const context = await currentContext();
  if (context?.role === "etablissement") redirect("/compte");
  if (connected && !context) redirect("/bienvenue");
  if (!context) {
    return (
      <Ecran current="profil" title="Profil" intro="Connecte-toi pour postuler, garder des offres et suivre tes candidatures.">
        <div className="flex flex-col gap-3">
          <Link href="/connexion" className="button principal">Se connecter ou s’inscrire</Link>
          <Link href="/recruter" className="button secondaire">Je recrute</Link>
        </div>
      </Ecran>
    );
  }
  const links = [
    ["/missions", "Mes missions"],
    ["/candidatures", "Mes candidatures"],
    ["/disponibilites", "Mes disponibilités"],
    ["/alertes", "Mes alertes"],
    ["/favoris", "Mes favoris"],
    ["/profil/modifier", "Mes informations"],
    ["/compte", "Compte et données"],
    ...(context.admin ? [["/admin", "Admin"]] : []),
  ];
  const { candidate } = context;
  return (
    <Ecran
      current="profil" title={context.firstName}
      intro={candidate && `${candidate.city}, ${candidate.experience === "debutant" ? "débutant" : `${EXPERIENCES[candidate.experience]} d’expérience`}`}
    >
      <ul className="-mt-5 divide-y divide-line border-b border-line">
        {links.map(([href, label]) => (
          <li key={href}><Link href={href} className="flex min-h-14 items-center font-medium hover:bg-soft">{label}</Link></li>
        ))}
      </ul>
    </Ecran>
  );
}
