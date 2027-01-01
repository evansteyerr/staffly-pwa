import type { Metadata } from "next";
import { getLegal } from "@/lib/config";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Conditions d’utilisation" };

export default function Page() {
  const legal = getLegal();
  return (
    <main className="legal">
      <h1>Conditions d’utilisation</h1>
      <h2>Le rôle de {NOM}</h2>
      <p>
        {NOM} met en relation des établissements et des candidats. {NOM} n’est ni l’employeur, ni une
        agence d’intérim : le contrat est signé entre l’établissement et le candidat.
      </p>
      <h2>Pour les candidats</h2>
      <ul>
        <li>Le service est gratuit, toujours. Personne ne doit vous demander d’argent pour un emploi.</li>
        <li>Il faut avoir 18 ans ou plus et donner des informations exactes.</li>
        <li>L’établissement où vous postulez voit votre profil. Il voit vos coordonnées seulement s’il choisit de vous contacter.</li>
      </ul>
      <h2>Pour les établissements</h2>
      <ul>
        <li>Vous représentez l’établissement inscrit et vos informations sont exactes.</li>
        <li>Chaque offre correspond à un vrai poste salarié, affiche le salaire et respecte le SMIC et la convention collective.</li>
        <li>Une offre ne contient aucun critère interdit : âge, sexe, origine, apparence, santé, situation familiale, religion, opinions.</li>
        <li>Vous établissez le contrat, la déclaration d’embauche, la paie et le suivi du temps de travail.</li>
        <li>Les informations des candidats servent uniquement à ce recrutement.</li>
      </ul>
      <h2>Ce que {NOM} peut faire</h2>
      <p>
        Nous vérifions les établissements avant leur première offre. Nous pouvons retirer une offre ou
        suspendre un compte qui ne respecte pas ces règles.
      </p>
      <h2>Arrêter</h2>
      <p>Chacun peut supprimer son compte à tout moment, depuis la page Compte.</p>
      <h2>Nous écrire</h2>
      <p>{legal ? legal.LEGAL_EMAIL : "Adresse publiée avant l’ouverture."}</p>
    </main>
  );
}
