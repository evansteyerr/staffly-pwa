import Link from "next/link";
import { NOM } from "@/lib/marque";
import { currentContext } from "@/lib/session";
import { Icone } from "./Icones";

export type Onglet = "offres" | "carte" | "messages" | "profil" | "plus";

const CANDIDAT = [
  ["offres", "/offres", "Offres"],
  ["carte", "/carte", "Carte"],
  ["messages", "/messages", "Messages"],
  ["profil", "/profil", "Profil"],
] as const;
const ETABLISSEMENT = [
  ["offres", "/etablissement", "Annonces"],
  ["plus", "/etablissement/offres/nouvelle", "Publier"],
  ["messages", "/messages", "Messages"],
  ["profil", "/compte", "Compte"],
] as const;

/** Menu en bas sur téléphone, en haut sur grand écran : le même élément, déplacé. */
export async function Navigation({ current }: { current?: Onglet }) {
  const context = await currentContext();
  const items = context?.role === "etablissement" ? ETABLISSEMENT : CANDIDAT;
  return (
    <header data-barre className="z-20 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t md:border-b border-line bg-white bas">
      <div className="mx-auto flex max-w-5xl items-center justify-between md:px-4">
        <Link href="/" className="hidden text-xl font-bold text-bleu md:block">{NOM}</Link>
        <nav aria-label="Menu" className="flex w-full md:w-auto">
          {items.map(([name, href, label]) => (
            <Link
              key={name}
              href={href}
              aria-current={current === name ? "page" : undefined}
              className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted aria-[current=page]:bg-bleu aria-[current=page]:text-white md:flex-row md:gap-2 md:px-5 md:text-base"
            >
              <span className="relative">
                <Icone name={name} />
                {name === "messages" && context && context.unread > 0 && (
                  <span className="absolute -top-1 -right-1.5 size-3.5 rounded-full border-2 border-white bg-rouge">
                    <span className="sr-only">{context.unread} à lire, </span>
                  </span>
                )}
              </span>
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

/** En-tête plein, commun à toutes les pages. */
export function Bandeau({ title, intro, back }: {
  title: string;
  intro?: React.ReactNode;
  back?: readonly [href: string, label: string];
}) {
  return (
    <div className="bg-bleu text-white">
      <div className="mx-auto max-w-xl px-4 pt-4 pb-5">
        {back && (
          <Link href={back[0]} className="-mt-2 -ml-2 inline-flex min-h-11 items-center gap-1 pr-2 font-semibold">
            <Icone name="retour" className="size-5" />
            {back[1]}
          </Link>
        )}
        <h1 className="text-3xl">{title}</h1>
        {intro && <p className="mt-1.5">{intro}</p>}
      </div>
    </div>
  );
}

/** Page simple : titre, retour éventuel, contenu. */
export async function Ecran({ current, title, intro, back, children }: {
  current?: Onglet;
  title: string;
  intro?: React.ReactNode;
  back?: readonly [href: string, label: string];
  children: React.ReactNode;
}) {
  return (
    <>
      <Navigation current={current} />
      <main>
        <Bandeau title={title} intro={intro} back={back} />
        <div className="mx-auto max-w-xl px-4 pt-5 pb-10">{children}</div>
      </main>
    </>
  );
}
