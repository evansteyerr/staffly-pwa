import type { Metadata } from "next";
import { Ecran } from "@/components/Entete";
import { safeNext } from "@/lib/formulaires";
import { requireRole } from "@/lib/session";
import { Profil } from "./Profil";

export const metadata: Metadata = { title: "Mon profil", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/profil">) {
  const suite = safeNext((await searchParams).suite);
  const context = await requireRole("candidat", suite ?? "/profil");
  return (
    <Ecran
      current="/profil"
      title={context ? "Mon profil" : "Crée ton profil"}
      intro={context ? "Seuls les établissements où tu postules le voient." : "Une minute, et tu peux postuler. Seuls les établissements où tu postules le verront."}
    >
      <Profil context={context} suite={suite} />
    </Ecran>
  );
}
