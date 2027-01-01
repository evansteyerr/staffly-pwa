import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Ecran } from "@/components/Navigation";
import { today } from "@/lib/affichage";
import { callAsUser, requireRole } from "@/lib/session";
import type { JobDetail } from "@/lib/types";
import { NouvelleOffre } from "./NouvelleOffre";

export const metadata: Metadata = { title: "Nouvelle offre", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/etablissement/offres/nouvelle">) {
  const context = await requireRole("etablissement", "/etablissement");
  if (!context?.establishment) redirect("/etablissement");
  const { brouillon, republier } = await searchParams;
  const source = brouillon ?? republier;
  let draft: JobDetail | null = null;
  if (source !== undefined) {
    if (!z.uuid().safeParse(source).success) notFound();
    draft = await callAsUser<JobDetail | null>("get_job", { p_job: source });
    if (!draft?.mine) notFound();
    const expected = brouillon !== undefined ? ["brouillon"] : ["pourvue", "expiree", "retiree"];
    if (!expected.includes(draft.status)) redirect(`/etablissement/offres/${draft.id}`);
    // Republier crée une nouvelle offre : l'ancienne et ses candidatures ne bougent pas.
    if (brouillon === undefined) draft = { ...draft, id: "", startsOn: "", endsOn: null, urgent: false };
  }
  const smic = await callAsUser<number>("minimum_pay", { p_unit: "heure", p_weekly_hours: null, p_on: today() });
  return (
    <Ecran current="plus" title={!draft ? "Nouvelle offre" : draft.id ? "Votre brouillon" : `Republier : ${draft.skill}`}>
      <NouvelleOffre
        draft={draft} today={today()} urgentUntil={today(2)} republish={draft?.id === ""} smic={Number(smic)}
        canPublish={context.establishment.status === "valide"} firstName={context.firstName}
      />
    </Ecran>
  );
}
