import type { Metadata } from "next";
import { connection } from "next/server";
import { getLegal, getProduct } from "@/lib/config";
import { NOM } from "@/lib/marque";

export const metadata: Metadata = { title: "Confidentialité" };

export default async function Page() {
  await connection();
  const open = getProduct() !== null;
  const legal = getLegal();
  return (
    <main className="legal">
      <h1>Confidentialité</h1>
      {!open && <p>Cette page concerne la pré-inscription, seule partie de {NOM} ouverte aujourd’hui.</p>}
      <h2>Qui est responsable</h2>
      <p>
        {legal
          ? `${legal.LEGAL_NAME}, ${legal.LEGAL_ADDRESS}. Contact : ${legal.LEGAL_EMAIL}.`
          : "Site en préparation : aucune inscription n’est possible pour le moment."}
      </p>
      {open && (
        <>
          <h2>Compte, offres et candidatures</h2>
          <ul>
            <li>Candidats : e-mail, prénom, ville, code postal, métiers, expérience, téléphone et présentation facultatifs. Jamais de pièce d’identité ni de numéro de sécurité sociale.</li>
            <li>Un établissement voit un profil seulement après une candidature chez lui. Il voit le téléphone et l’e-mail seulement s’il contacte le candidat.</li>
            <li>Disponibilités : votre planning n’est montré à personne. Un établissement voit seulement si vous êtes libre le jour de l’extra auquel vous postulez. Les jours passés sont effacés chaque nuit.</li>
            <li>Alertes d’offres : envoyées seulement si vous les demandez, selon vos métiers, vos disponibilités et la distance depuis le centre de votre ville. Chaque e-mail d’alerte permet de les arrêter.</li>
            <li>Vivier : un établissement chez qui vous avez postulé peut garder votre prénom, ville, expérience et métiers, avec une note, pendant 2 ans au plus. La page Alertes montre lesquels et permet de vous retirer. Les notes figurent dans la copie de vos données.</li>
            <li>Vous pouvez cacher votre profil à un établissement. Il n’en est pas informé.</li>
            <li>Notifications : si vous les activez, l’adresse technique de l’appareil est enregistrée, et le message passe, chiffré, par le service de votre navigateur (Google, Apple, Mozilla ou Microsoft). Se déconnecter les coupe.</li>
            <li>Établissements : nom, SIRET, adresse, téléphone, photo des lieux, offres. Le SIRET est vérifié dans l’annuaire public des entreprises.</li>
            <li>Missions : date, annulation et raison choisie dans une liste, heures d’arrivée, de départ et de pause, corrections, absences signalées et réponses. Elles sont vues par l’extra et par l’établissement, et par nous en cas de désaccord, sans suivi de position, et effacées 3 ans après la mission.</li>
            <li>Messages : lus par les deux personnes de la conversation.</li>
            <li>« Autour de moi » : la position n’est demandée que si vous touchez ce bouton. Elle est arrondie à 1 km environ et n’est pas enregistrée dans votre compte.</li>
            <li>La carte vient de l’IGN, qui reçoit l’adresse IP de l’appareil quand elle s’affiche.</li>
            <li>Le délai de réponse d’un établissement est calculé sur ses candidatures des 6 derniers mois, sans montrer lesquelles.</li>
          </ul>
          <p>
            Ces données servent à exécuter le service demandé : mettre en relation un candidat et un
            établissement. La page Compte permet d’en télécharger une copie et de tout supprimer.
          </p>
        </>
      )}
      <h2>{open ? "Pré-inscription" : "Ce qui est demandé, et pourquoi"}</h2>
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
