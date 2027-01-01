import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { inviteTalent, removeTalent } from "@/app/actions-alertes";
import { BoutonAction } from "@/components/BoutonAction";
import { Ecran } from "@/components/Navigation";
import { FamilleNom } from "@/components/Offre";
import { period } from "@/lib/affichage";
import { EXPERIENCES } from "@/lib/metiers";
import { callAsUser, requireRole } from "@/lib/session";
import type { Talent } from "@/lib/types";
import { Note } from "./Note";

export const metadata: Metadata = { title: "Mon vivier", robots: { index: false } };

export default async function Page() {
  const context = await requireRole("etablissement", "/etablissement/vivier");
  if (!context?.establishment) redirect("/etablissement");
  const talents = await callAsUser<Talent[]>("my_talents");
  return (
    <Ecran current="offres" back={["/etablissement", "Annonces"]} title="Mon vivier" intro="Les candidats à rappeler la prochaine fois.">
      {talents.length === 0 && (
        <p className="text-muted">Personne pour l’instant. Dans une candidature, touchez « Garder dans mon vivier ».</p>
      )}
      <ul className="flex flex-col gap-4">
        {talents.map(({ id, firstName, city, experience, skills, note, jobs }) => (
          <li key={id} className="rounded-lg border border-line p-5">
            <h2 className="text-xl">{firstName}</h2>
            <p className="mt-1">{city}, {experience === "debutant" ? "débute" : `${EXPERIENCES[experience]} d’expérience`}</p>
            <p className="mt-1 flex flex-wrap gap-x-3">{skills.map((skill) => <FamilleNom key={skill} skill={skill}>{skill}</FamilleNom>)}</p>
            <Note talent={id} name={firstName} note={note} />
            {jobs.length > 0 && <h3 className="mt-5 mb-2 font-semibold">Inviter à postuler</h3>}
            <ul className="flex flex-col gap-2">
              {jobs.map((job) => (
                <li key={job.id}>
                  {job.invited
                    ? <p className="rounded-lg bg-soft px-4 py-3">{job.skill}, {period(job).toLowerCase()} : invitation envoyée</p>
                    : <BoutonAction main run={inviteTalent.bind(null, id, job.id)} label={`${job.skill}, ${period(job).toLowerCase()}`} />}
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <BoutonAction run={removeTalent.bind(null, id)} label="Retirer du vivier" confirm={`${firstName} disparaît de votre vivier, avec votre note.`} />
            </div>
          </li>
        ))}
      </ul>
    </Ecran>
  );
}
