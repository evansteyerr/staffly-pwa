import type { Metadata } from "next";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Cookies" };

export default function Page() {
  return (
    <main className="legal">
      <h1>Cookies</h1>
      <p>
        Cette version de {NOM} ne dépose aucun cookie, ne mesure pas votre navigation et n’affiche
        aucune publicité. C’est pour cela qu’aucun bandeau ne vous demande votre accord.
      </p>
      <p>Si cela change, cette page sera mise à jour et votre accord demandé quand la loi l’exige.</p>
    </main>
  );
}
