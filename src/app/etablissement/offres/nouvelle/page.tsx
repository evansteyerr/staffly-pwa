import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Ecran } from "@/components/Entete";
import { today } from "@/lib/affichage";
import { callAsUser, requireRole } from "@/lib/session";
import type { JobDetail } from "@/lib/types";
import { NouvelleOffre } from "./NouvelleOffre";

export const metadata: Metadata = { title: "Nouvelle offre", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/etablissement/offres/nouvelle">) {
  const context = await requireRole("etablissement", "/etablissement");
  if (!context?.establishment) redirect("/etablissement");
  const { brouillon } = await searchParams;
  let draft: JobDetail | null = null;
  if (brouillon !== undefined) {
    if (!z.uuid().safeParse(brouillon).success) notFound();
    draft = await callAsUser<JobDetail | null>("get_job", { p_job: brouillon });
    if (!draft?.mine) notFound();
    if (draft.status !== "brouillon") redirect(`/etablissement/offres/${draft.id}`);
  }
  const smic = await callAsUser<number>("minimum_pay", { p_unit: "heure", p_weekly_hours: null, p_on: today() });
  return (
    <Ecran current="/etablissement" title={draft ? "Votre brouillon" : "Nouvelle offre"}>
      <NouvelleOffre
        draft={draft} today={today()} smic={Number(smic)}
        canPublish={context.establishment.status === "valide"} firstName={context.firstName}
      />
    </Ecran>
  );
}
