import type { Metadata } from "next";
import { toDataURL } from "qrcode";
import { Plateau } from "@/components/Plateau";
import { siteUrl } from "@/lib/config";
import { cleanSource } from "@/lib/preinscription";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Affiche à imprimer", robots: { index: false } };

/** À imprimer en A4. Exemple : /affiche?pour=etablissement&source=affiche-port */
export default async function Page({ searchParams }: PageProps<"/affiche">) {
  const query = await searchParams;
  const forEmployers = query.pour === "etablissement";
  const source = cleanSource(query.source) ?? "affiche";
  const path = forEmployers ? "/recruter" : "/";
  const qr = await toDataURL(`${siteUrl()}${path}?source=${source}`, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 900,
    color: { dark: "#2a1230", light: "#ffffff" },
  });
  return (
    <main className="mx-auto flex max-w-[210mm] flex-col bg-aubergine text-white [print-color-adjust:exact] print:h-[296mm]">
      <div className="px-10 pt-10">
        <p className="font-display text-4xl font-extrabold">{NOM}</p>
        <h1 className="mt-10 text-5xl sm:text-6xl">
          {forEmployers ? "Il vous manque quelqu’un ce soir ?" : "Un job en resto, près de chez toi."}
        </h1>
        <p className="mt-5 text-2xl">
          {forEmployers
            ? `${NOM} ouvre bientôt à Vannes, pour la restauration et l’hôtellerie.`
            : "Le salaire toujours affiché. Gratuit pour les candidats. Bientôt à Vannes."}
        </p>
      </div>
      <Plateau className="ml-auto w-2/3" />
      <div className="mt-auto flex flex-wrap items-center gap-8 bg-beurre p-10 sm:flex-nowrap text-encre">
        {/* eslint-disable-next-line @next/next/no-img-element -- image générée, rien à optimiser */}
        <img src={qr} alt={`QR code vers ${siteUrl()}${path}`} className="w-52 rounded-xl" />
        <p className="font-display text-3xl font-bold sm:text-4xl">
          {forEmployers ? "Scannez pour être prévenu." : "Scanne pour être prévenu."}
        </p>
      </div>
    </main>
  );
}
