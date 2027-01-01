/** Icônes d'action seulement : naviguer, chercher, garder. Toujours avec un texte, visible ou lu. */
const PATHS = {
  offres: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  carte: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  messages: "M4 5h16v11H10l-4 4v-4H4z",
  profil: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.8 3.8-5.5 7.5-5.5s6.7 1.7 7.5 5.5",
  plus: "M12 5v14M5 12h14",
  chercher: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5",
  position: "M12 3v3M12 18v3M3 12h3M18 12h3M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  coeur: "M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20z",
  retour: "M15 5l-7 7 7 7",
} as const;

export function Icone({ name, filled, className = "size-6" }: {
  name: keyof typeof PATHS;
  filled?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24" aria-hidden="true" className={className} fill={filled ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
