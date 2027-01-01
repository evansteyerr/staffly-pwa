import Form from "next/form";
import Link from "next/link";
import { CONTRATS, FAMILLES, METIERS } from "@/lib/metiers";
import type { Search } from "@/lib/recherche";
import { AutourDeMoi } from "./AutourDeMoi";
import { Icone } from "./Icones";

/** Barre métier + lieu, puis filtres en un geste. Tout est dans l'adresse : on peut partager sa recherche. */
export function Recherche({ path, params }: { path: "/offres" | "/carte"; params: Search["params"] }) {
  const { metier = "", lieu = "", ...filters } = params;
  const toggle = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (params[name] === value) next.delete(name);
    else next.set(name, value);
    return `${path}?${next}`;
  };
  const chips: [string, string, string][] = [
    ["quand", "semaine", "Cette semaine"],
    ...Object.entries(CONTRATS).map(([value, label]) => ["contrat", value, label] as [string, string, string]),
    ...Object.entries(FAMILLES).map(([value, label]) => ["famille", value, label] as [string, string, string]),
    ["repas", "1", "Repas fourni"],
    ["logement", "1", "Logement"],
  ];
  // Les filtres actifs passent devant : on les voit sans faire défiler.
  chips.sort((a, b) => Number(params[b[0]] === b[1]) - Number(params[a[0]] === a[1]));
  const input = "h-12 w-full min-w-0 bg-transparent px-3 text-base placeholder:text-muted focus-visible:outline-none";
  return (
    <search className="block border-b border-line bg-white pt-3">
      <div className="mx-auto max-w-5xl">
        <Form action={path} className="mx-4 flex items-center rounded-lg border border-field has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-vert">
          {Object.entries(filters).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <label htmlFor="metier" className="sr-only">Métier</label>
          <input key={`m${metier}`} id="metier" name="metier" list="metiers" defaultValue={metier} placeholder="Métier" maxLength={80} autoComplete="off" className={input} />
          <datalist id="metiers">{METIERS.map(({ id, name }) => <option key={id} value={name} />)}</datalist>
          <span className="h-7 w-px flex-none bg-line" />
          <label htmlFor="lieu" className="sr-only">Lieu</label>
          <input key={`l${lieu}${filters.autour}`} id="lieu" name="lieu" defaultValue={lieu} placeholder={filters.autour ? "Autour de moi" : "Ville"} maxLength={80} autoComplete="off" className={input} />
          <button aria-label="Chercher" className="m-1 flex size-11 flex-none cursor-pointer items-center justify-center rounded-md bg-vert text-white">
            <Icone name="chercher" className="size-5" />
          </button>
        </Form>
        {/* Nouvelle clé = la bande revient au début, où sont les filtres actifs. */}
        <nav key={JSON.stringify(params)} aria-label="Filtres" className="defile px-4 py-3">
          <AutourDeMoi path={path} params={params} />
          {chips.map(([name, value, label]) => {
            const active = params[name] === value;
            return (
              <Link key={name + value} href={toggle(name, value)} scroll={false} aria-current={active || undefined} className={`puce ${active ? "puce-active" : ""}`}>
                {label}{active && <span className="sr-only">, filtre actif, toucher pour l’enlever</span>}
              </Link>
            );
          })}
        </nav>
      </div>
    </search>
  );
}
