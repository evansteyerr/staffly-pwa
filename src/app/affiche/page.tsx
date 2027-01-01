import type { Metadata } from "next";
import { toDataURL } from "qrcode";
import { siteUrl } from "@/lib/config";
import { NOM } from "@/lib/marque";
import { cleanSource } from "@/lib/preinscription";

export const metadata: Metadata = { title: "Affiche à imprimer", robots: { index: false } };

/** À imprimer en A4. Exemple : /affiche?pour=etablissement&source=affiche-gare */
export default async function Page({ searchParams }: PageProps<"/affiche">) {
  const query = await searchParams;
  const forEmployers = query.pour === "etablissement";
  const source = cleanSource(query.source) ?? "affiche";
  const path = forEmployers ? "/recruter" : "/";
  const qr = await toDataURL(`${siteUrl()}${path}?source=${source}`, { errorCorrectionLevel: "M", margin: 0, width: 900 });
  return (
    <main className="mx-auto flex max-w-[210mm] flex-col [print-color-adjust:exact] print:h-[296mm]">
      <div className="flex-1 bg-bleu p-8 text-white sm:p-16">
        <p className="text-4xl font-extrabold text-jaune">{NOM}</p>
        <h1 className="mt-12 text-5xl text-balance sm:text-7xl">
          {forEmployers ? "Il vous manque quelqu’un en salle ou en cuisine ?" : "Tu cherches un job en resto ou en hôtel ?"}
        </h1>
        <p className="mt-6 text-2xl">
          {forEmployers
            ? "Publiez votre offre, recevez des candidats près de chez vous."
            : "Le salaire est toujours affiché. C’est gratuit."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-8 bg-jaune p-8 text-bleu sm:p-16">
        {/* eslint-disable-next-line @next/next/no-img-element -- image générée, rien à optimiser */}
        <img src={qr} alt={`QR code vers ${siteUrl()}${path}`} className="w-60 bg-white p-3" />
        <p className="text-2xl font-bold">{forEmployers ? "Scannez avec votre téléphone." : "Scanne avec ton téléphone."}</p>
      </div>
    </main>
  );
}
