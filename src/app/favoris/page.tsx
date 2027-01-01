import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ecran } from "@/components/Navigation";
import { CarteOffre } from "@/components/Offre";
import { callAsUser, requireRole } from "@/lib/session";
import type { Job } from "@/lib/types";

export const metadata: Metadata = { title: "Mes favoris", robots: { index: false } };

export default async function Page() {
  if (!(await requireRole("candidat", "/profil"))) redirect("/profil/modifier");
  const jobs = (await callAsUser<(Job | null)[]>("my_favorites")).filter((job) => job !== null);
  return (
    <Ecran current="profil" back={["/profil", "Profil"]} title="Mes favoris">
      {jobs.length === 0 && <p className="text-muted">Touche le cœur d’une offre pour la garder ici.</p>}
      <ul className="grid gap-3">{jobs.map((job) => <CarteOffre key={job.id} job={job} canSave />)}</ul>
    </Ecran>
  );
}
