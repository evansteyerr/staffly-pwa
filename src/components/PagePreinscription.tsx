import Link from "next/link";
import { getConfig } from "@/lib/config";
import type { Role } from "@/lib/preinscription";
import { Formulaire } from "./Formulaire";
import { Plateau } from "./Plateau";
import { NOM } from "@/lib/marque";

const COPY = {
  candidat: {
    title: "Le resto qui recrute, à deux pas de chez toi.",
    intro:
      `${NOM} ouvre bientôt à Vannes : des offres en restauration et hôtellerie, avec le salaire toujours affiché.`,
    points: [
      ["Le salaire d’abord", "Chaque offre affiche sa paie. Pas de surprise à l’entretien."],
      ["Une vraie réponse", "Tu vois si ta candidature est envoyée, vue, retenue ou refusée."],
      ["Gratuit, toujours", "Tu ne paies jamais rien, ni pour t’inscrire ni pour postuler."],
    ],
    closed: "Les inscriptions ouvrent très bientôt. Reviens dans quelques jours.",
  },
  etablissement: {
    title: "Il vous manque quelqu’un en salle ou en cuisine ?",
    intro:
      `${NOM} ouvre bientôt à Vannes : un site réservé à la restauration et à l’hôtellerie, avec des candidats qui indiquent leurs vraies disponibilités.`,
    points: [
      ["Que le métier", "Salle, cuisine, bar, hôtel : pas de profils hors sujet."],
      ["Vous restez l’employeur", `Vous choisissez et vous signez le contrat. ${NOM} met en relation.`],
      ["Pensé pour le téléphone", "Publiez une offre entre deux services."],
    ],
    closed: "Les inscriptions ouvrent très bientôt. Revenez dans quelques jours.",
  },
} as const;

export function PagePreinscription({ role, source }: { role: Role; source: string | null }) {
  const copy = COPY[role];
  const open = getConfig() !== null;
  const query = source ? `?source=${source}` : "";
  return (
    <main>
      <div className="bg-aubergine text-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 pt-5 sm:grid-cols-2 sm:items-end">
          <div className="sm:pb-12">
            <p className="font-display text-2xl font-extrabold">{NOM}</p>
            <h1 className="mt-6 text-[2rem] sm:mt-14 sm:text-5xl">{copy.title}</h1>
            <p className="mt-4 max-w-prose text-base/relaxed sm:text-lg/relaxed">{copy.intro}</p>
          </div>
          <Plateau className="-mt-3 ml-auto w-2/5 max-w-md sm:mt-0 sm:w-full" />
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-8 md:grid-cols-2 md:gap-16 md:py-12">
        <section aria-labelledby="inscription">
          <nav aria-label="Votre profil" className="mb-6 grid grid-cols-2 gap-2">
            {(
              [
                ["candidat", `/${query}`, "Je cherche un job"],
                ["etablissement", `/recruter${query}`, "Je recrute"],
              ] as const
            ).map(([value, href, label]) => (
              <Link
                key={value}
                href={href}
                aria-current={value === role ? "page" : undefined}
                className={`button px-2 ${value === role ? "bg-primary text-on-primary" : "border border-field"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <h2 id="inscription" className="mb-4 text-2xl">
            {role === "candidat" ? "Sois prévenu de l’ouverture" : "Soyez prévenu de l’ouverture"}
          </h2>
          {open ? (
            <Formulaire key={role} role={role} source={source} />
          ) : (
            <p className="rounded-xl bg-soft p-4">{copy.closed}</p>
          )}
        </section>

        <section aria-labelledby="pourquoi">
          <h2 id="pourquoi" className="text-2xl">
            {role === "candidat" ? "Ce que tu y trouveras" : "Ce que vous y trouverez"}
          </h2>
          <dl className="mt-2 divide-y divide-line">
            {copy.points.map(([name, text]) => (
              <div key={name} className="py-5">
                <dt className="font-display text-xl font-bold">{name}</dt>
                <dd className="mt-1 text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
