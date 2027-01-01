import Link from "next/link";
import { leave } from "@/app/actions-compte";
import { NOM } from "@/lib/marque";
import { currentContext, currentUser } from "@/lib/session";

const MENUS = {
  candidat: [["/offres", "Offres"], ["/candidatures", "Mes candidatures"], ["/profil", "Profil"]],
  etablissement: [["/etablissement", "Mes offres"]],
} as const;

export async function Entete({ current }: { current?: string }) {
  const connected = (await currentUser()) !== null;
  const context = await currentContext();
  const links: (readonly [string, string])[] = context ? [...MENUS[context.role]] : [["/offres", "Offres"]];
  if (context?.admin) links.push(["/admin", "Admin"]);
  links.push(connected ? ["/compte", "Compte"] : ["/connexion", "Se connecter"]);
  return (
    <header className="bg-aubergine text-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 px-5 py-2">
        <Link href="/" className="inline-flex min-h-11 items-center font-display text-2xl font-extrabold">
          {NOM}
        </Link>
        <nav aria-label="Menu" className="flex flex-wrap items-center gap-x-5">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              aria-current={current === href ? "page" : undefined}
              className="inline-flex min-h-11 items-center font-semibold aria-[current=page]:text-beurre aria-[current=page]:underline aria-[current=page]:underline-offset-4"
            >
              {label}
            </Link>
          ))}
          {connected && !context && (
            <form action={leave}>
              <button className="min-h-11 cursor-pointer font-semibold">Se déconnecter</button>
            </form>
          )}
        </nav>
      </div>
    </header>
  );
}

export async function Ecran({ current, title, intro, wide, children }: {
  current?: string;
  title: string;
  intro?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <Entete current={current} />
      <main className={`mx-auto px-5 py-8 ${wide ? "max-w-4xl" : "max-w-xl"}`}>
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        {intro && <p className="mt-3 text-lg text-muted">{intro}</p>}
        <div className="mt-6">{children}</div>
      </main>
    </>
  );
}
