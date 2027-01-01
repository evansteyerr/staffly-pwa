import type { Metadata } from "next";
import { getLegal } from "@/lib/config";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Mentions légales" };

export default function Page() {
  const legal = getLegal();
  return (
    <main className="legal">
      <h1>Mentions légales</h1>
      <h2>Éditeur</h2>
      {legal ? (
        <ul>
          <li>{legal.LEGAL_NAME}</li>
          <li>{legal.LEGAL_STATUS}</li>
          <li>{legal.LEGAL_ADDRESS}</li>
          <li>Téléphone : {legal.LEGAL_PHONE}</li>
          <li>E-mail : {legal.LEGAL_EMAIL}</li>
          <li>Responsable de la publication : {legal.LEGAL_DIRECTOR}</li>
        </ul>
      ) : (
        <p>Site en préparation : ces informations seront publiées avant l’ouverture des inscriptions.</p>
      )}
      <h2>Hébergement</h2>
      <p>
        Site : Vercel Inc., 340 S Lemon Ave #4133, Walnut, CA 91789, États-Unis (vercel.com). Base de
        données : Supabase (supabase.com), sur des serveurs situés dans l’Union européenne.
      </p>
      <h2>Activité</h2>
      <p>
        {NOM} met en relation des établissements et des candidats. {NOM} n’est pas l’employeur :
        le contrat, la déclaration d’embauche et la paie relèvent de l’établissement. Le service est
        gratuit pour les candidats.
      </p>
    </main>
  );
}
