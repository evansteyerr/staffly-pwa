import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import "@fontsource-variable/public-sans/index.css";
import { siteUrl } from "@/lib/config";
import "./globals.css";
import { NOM } from "@/lib/marque";

const title = `${NOM}, l’emploi en restauration et hôtellerie`;
const description =
  `${NOM} ouvre bientôt : des offres en restauration et hôtellerie, avec le salaire toujours affiché. Gratuit pour les candidats.`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: title, template: `%s | ${NOM}` },
  description,
  openGraph: { title, description, siteName: NOM, locale: "fr_FR", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Rendu à chaque visite : nécessaire au jeton de sécurité posé par proxy.ts.
  await connection();
  return (
    <html lang="fr">
      <body className="flex min-h-dvh flex-col antialiased">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line px-5 py-4 text-sm text-muted print:hidden">
          <nav aria-label="Informations légales" className="mx-auto flex max-w-5xl flex-wrap gap-x-5">
            {[
              ["/", "Accueil"],
              ["/recruter", "Recruter"],
              ["/conditions", "Conditions"],
              ["/mentions-legales", "Mentions légales"],
              ["/confidentialite", "Confidentialité"],
              ["/cookies", "Cookies"],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="inline-flex min-h-11 items-center hover:underline">
                {label}
              </Link>
            ))}
          </nav>
        </footer>
      </body>
    </html>
  );
}
