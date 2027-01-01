import type { Metadata } from "next";
import { connection } from "next/server";
import { getProduct } from "@/lib/config";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Cookies" };

export default async function Page() {
  await connection();
  const open = getProduct() !== null;
  return (
    <main className="legal">
      <h1>Cookies</h1>
      {open ? (
        <p>
          {NOM} dépose un seul type de cookie : celui qui garde votre connexion. Il est indispensable et
          n’est posé que si vous vous connectez. Se déconnecter l’efface. Aucune mesure de navigation,
          aucune publicité : c’est pour cela qu’aucun bandeau ne vous demande votre accord.
        </p>
      ) : (
        <p>
          Cette version de {NOM} ne dépose aucun cookie, ne mesure pas votre navigation et n’affiche
          aucune publicité. C’est pour cela qu’aucun bandeau ne vous demande votre accord.
        </p>
      )}
      <p>Si cela change, cette page sera mise à jour et votre accord demandé quand la loi l’exige.</p>
    </main>
  );
}
