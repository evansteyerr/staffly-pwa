import type { Metadata } from "next";
import { Ecran } from "@/components/Navigation";
import { safeNext } from "@/lib/formulaires";
import { requireRole } from "@/lib/session";
import { Profil } from "./Profil";

export const metadata: Metadata = { title: "Mon profil", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/profil">) {
  const suite = safeNext((await searchParams).suite);
  const context = await requireRole("candidat", suite ?? "/profil");
  return (
    <Ecran
      current="profil"
      back={context ? ["/profil", "Profil"] : undefined}
      title={context ? "Mes informations" : "Ton profil"}
      intro={context ? "Seuls les établissements où tu postules le voient." : "Une fois rempli, tu postules en un geste. Seuls les établissements où tu postules le voient."}
    >
      <Profil context={context} suite={suite} />
    </Ecran>
  );
}
