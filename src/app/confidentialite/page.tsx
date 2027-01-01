import type { Metadata } from "next";
import { getLegal } from "@/lib/config";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Confidentialité" };

export default function Page() {
  const legal = getLegal();
  return (
    <main className="legal">
      <h1>Confidentialité</h1>
      <p>Cette page concerne la pré-inscription, seule partie de {NOM} ouverte aujourd’hui.</p>
      <h2>Qui est responsable</h2>
      <p>
        {legal
          ? `${legal.LEGAL_NAME}, ${legal.LEGAL_ADDRESS}. Contact : ${legal.LEGAL_EMAIL}.`
          : "Site en préparation : aucune inscription n’est possible pour le moment."}
      </p>
      <h2>Ce qui est demandé, et pourquoi</h2>
      <ul>
        <li>Candidats : e-mail, ville, métier, et confirmation d’avoir 18 ans ou plus.</li>
        <li>Établissements : e-mail, ville, nom de l’établissement.</li>
        <li>L’affiche ou le lien qui vous a amené ici, quand il est connu.</li>
      </ul>
      <p>
        Ces informations servent à vous prévenir de l’ouverture et à savoir dans quelle ville ouvrir.
        Elles ne sont ni vendues, ni transmises à un employeur. Tous les champs du formulaire sont
        nécessaires à l’inscription.
      </p>
      <p>
        La base légale est votre consentement, que vous pouvez retirer à tout moment. Pour éviter les
        abus, une empreinte chiffrée de votre adresse IP est gardée environ une journée, sur la base de notre
        intérêt légitime à protéger le service.
      </p>
      <h2>Combien de temps</h2>
      <ul>
        <li>Inscription non confirmée : effacée après 7 jours environ.</li>
        <li>Inscription confirmée : jusqu’à 3 mois après l’ouverture, ou dès votre demande.</li>
      </ul>
      <h2>Qui y a accès</h2>
      <p>
        L’éditeur de {NOM} et ses prestataires techniques : Supabase (base de données, hébergée dans
        l’Union européenne), Brevo (envoi des e-mails) et Vercel (hébergement du site). Certains sont
        des sociétés américaines : un transfert hors de l’Union européenne est donc possible, encadré
        par leurs contrats de sous-traitance.
      </p>
      <h2>Vos droits</h2>
      <p>
        Chaque e-mail contient un lien qui efface votre inscription immédiatement. Vous pouvez aussi
        demander l’accès à vos données, leur correction, leur copie, leur effacement ou la limitation
        de leur usage{legal ? ` en écrivant à ${legal.LEGAL_EMAIL}` : ""}. En cas de désaccord, vous
        pouvez saisir la <a href="https://www.cnil.fr/fr/plaintes">CNIL</a>.
      </p>
    </main>
  );
}
