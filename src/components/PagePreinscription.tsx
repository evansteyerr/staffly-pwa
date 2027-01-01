import Link from "next/link";
import { getConfig } from "@/lib/config";
import type { Role } from "@/lib/preinscription";
import { Formulaire } from "./Formulaire";
import { NOM } from "@/lib/marque";

const COPY = {
  candidat: {
    title: "Des jobs en resto et en hôtel.",
    intro:
      "On ouvre bientôt. Laisse ton e-mail, on te prévient.",
    points: [
      ["Le salaire est affiché", "Sur toutes les offres. Jamais sous le SMIC."],
      ["Tu as une réponse", "Tu vois si ta candidature est vue, retenue ou refusée."],
      ["C’est gratuit", "Tu ne paies rien, ni pour t’inscrire ni pour postuler."],
    ],
    closed: "Les inscriptions ouvrent très bientôt. Reviens dans quelques jours.",
  },
  etablissement: {
    title: "Il vous manque quelqu’un en salle ou en cuisine ?",
    intro:
      "Nous ouvrons bientôt. Laissez votre e-mail, nous vous prévenons.",
    points: [
      ["Que la restauration et l’hôtellerie", "Salle, cuisine, bar, hôtel. Rien d’autre."],
      ["Vous restez l’employeur", `Vous choisissez et vous signez le contrat. ${NOM} met en relation.`],
      ["Depuis votre téléphone", "Publiez une offre entre deux services."],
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
      <div className="bg-bleu text-white">
        <div className="mx-auto max-w-5xl px-4 pt-5 pb-7">
          <p className="text-xl font-extrabold text-jaune">{NOM}</p>
          <h1 className="mt-6 max-w-xl text-4xl">{copy.title}</h1>
          <p className="mt-3 max-w-xl text-lg">{copy.intro}</p>
        </div>
      </div>

      <div className="mx-auto grid max-w-5xl gap-10 px-4 py-8 md:grid-cols-2 md:gap-16 md:py-12">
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
                className={`button px-2 ${value === role ? "bg-bleu text-white" : "secondaire"}`}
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
            <p className="rounded-lg bg-soft p-4">{copy.closed}</p>
          )}
        </section>

        <section aria-labelledby="pourquoi">
          <h2 id="pourquoi" className="text-2xl">
            {role === "candidat" ? "Ce que tu y trouveras" : "Ce que vous y trouverez"}
          </h2>
          <dl className="mt-2 divide-y divide-line">
            {copy.points.map(([name, text]) => (
              <div key={name} className="py-5">
                <dt className="text-xl font-bold">{name}</dt>
                <dd className="mt-1 text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
