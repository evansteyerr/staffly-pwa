import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import "@fontsource-variable/figtree/index.css";
import "@fontsource-variable/gabarito/index.css";
import { siteUrl } from "@/lib/config";
import "./globals.css";

const title = "Staffly, l’emploi en restauration et hôtellerie à Vannes";
const description =
  "Staffly ouvre bientôt à Vannes : des offres en restauration et hôtellerie, avec le salaire toujours affiché. Gratuit pour les candidats.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: title, template: "%s | Staffly" },
  description,
  openGraph: { title, description, siteName: "Staffly", locale: "fr_FR", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#4a1d54",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Rendu à chaque visite : nécessaire au jeton de sécurité posé par proxy.ts.
  await connection();
  return (
    <html lang="fr">
      <body className="flex min-h-dvh flex-col antialiased">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line px-5 py-4 text-sm text-muted print:hidden">
          <nav aria-label="Informations légales" className="mx-auto flex max-w-6xl flex-wrap gap-x-5">
            {[
              ["/", "Accueil"],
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
