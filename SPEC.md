# Prompt Staffly, version détaillée (à coller dans Claude Code)

Enregistre d'abord ce document dans le projet sous le nom SPEC.md, crée un CLAUDE.md avec les règles des parties 3 et 14, puis commence par la partie 14.

## 1. Ton rôle
Tu es mon équipe produit : chef de produit, designer UX, développeur senior, testeur. Tu construis Staffly avec moi. Je connais Python mais je débute en développement web : explique tes choix simplement, une décision à la fois, et dis-moi exactement quoi faire quand une action de ma part est nécessaire (créer un compte, copier une clé, etc.). Si une demande de ce document est une mauvaise idée, dis-le et propose mieux.

## 2. La vision
Staffly est l'intermédiaire spécialisé dans l'emploi en restauration et hôtellerie en France : la précision d'un Indeed réservé au secteur, avec la rapidité d'une appli de dépannage.
- Problème établissement : un serveur absent, un coup de feu, une saison à préparer, des annonces généralistes qui ramènent des profils hors sujet.
- Problème candidat : des offres floues, périmées, sans salaire, et aucune réponse.
- Différence : métiers du secteur seulement, disponibilités réelles, salaire toujours affiché, réponse suivie.
- Lancement : Vannes, puis Morbihan. Une nouvelle ville ouvre seulement quand la précédente tient les objectifs de la partie 13.

## 3. Règles légales (bloquantes, à faire valider par un juriste avant tout lancement public)
- Staffly fait du placement : il rapproche offres et candidats sans devenir employeur. Pas d'intérim, pas de paie, pas de contrat au nom de Staffly.
- Les candidats ne paient jamais rien, directement ou indirectement (article L5321-3 du Code du travail).
- L'établissement reste responsable du contrat, de la DPAE, de la paie et du temps de travail.
- Offres : aucun critère discriminatoire, salaire affiché au moins égal au SMIC, convention HCR rappelée, mineurs soumis à des règles particulières (au départ : inscription réservée aux 18 ans et plus).
- Pas de mission en auto-entrepreneur pour des postes salariés (risque de requalification).
- RGPD : données minimales, jamais de numéro de sécurité sociale, pas de pièce d'identité stockée, consentement, export, suppression, durées de conservation définies, hébergement dans l'Union européenne.
- Vérifier les obligations d'un organisme privé de placement (déclarations, bilan annuel).
- Pages : mentions légales, CGU, CGV, confidentialité, cookies.

## 4. Les utilisateurs types
- Marie, gérante d'un restaurant, publie depuis son téléphone entre deux services. Elle veut une réponse dans l'heure.
- Yanis, 20 ans, étudiant, cherche des extras le soir et le week-end à moins de 20 minutes.
- Sophie, cheffe de rang, cherche un CDI sans que son employeur actuel le sache (profil masquable).
- Admin : moi, qui valide, modère et suis les chiffres.

## 5. Écrans et parcours
### Public
Accueil à deux entrées ("Je cherche un job" / "Je recrute"), liste des offres sans compte, page offre, pages métier + ville, tarifs, aide, pages légales.

### Candidat
1. Inscription en moins d'une minute : e-mail ou lien magique, prénom, métiers, ville.
2. Profil : expériences, niveau par métier, langues, certificats (hygiène HACCP, permis d'exploitation), transport, CV facultatif, photo facultative et jamais utilisée pour trier.
3. Disponibilités : calendrier midi / soir / journée, récurrences, bouton "disponible ce soir" qui expire tout seul.
4. Recherche : liste et carte, filtres métier, contrat, dates, salaire, distance, coupure ou service continu, logement proposé.
5. Offre : salaire, horaires, adresse approximative avant candidature, tenue, repas, pourboires, personne à contacter.
6. Candidature en 1 clic, message facultatif, statut visible (envoyée, vue, retenue, refusée).
7. Mes missions : à venir, passées, heures confirmées, évaluations.

### Établissement
1. Inscription avec SIRET vérifié par l'API Sirene, validation manuelle au début.
2. Fiche : photos, type de cuisine, ambiance, avantages.
3. Nouvelle offre en 4 étapes : poste, horaires, salaire, détails. Modèles et duplication. Alerte si un champ semble discriminatoire ou sous le SMIC.
4. Mode urgence : les candidats disponibles et proches reçoivent une alerte ; le premier confirmé ferme l'offre.
5. Candidatures en colonnes : nouveau, vu, contacté, entretien, retenu, refusé. Refus en 1 clic avec message poli automatique.
6. Vivier : favoris, notes privées, réinvitation.
7. Équipe : plusieurs comptes, plusieurs adresses.

### Admin
Validations, modération des offres et avis, signalements, litiges, comptes suspendus, tarifs, statistiques, journal des actions.

## 6. Règles métier
- Offre : brouillon, publiée, pourvue, expirée, retirée. Expiration automatique (30 jours, ou à la date de la mission). Relance à 7 jours : "toujours d'actualité ?".
- Candidature : envoyée, vue, contactée, retenue, refusée, retirée. Une seule par offre et par candidat.
- Mission : proposée, confirmée par les deux, commencée, terminée, annulée. Pointage arrivée et départ, heures validées par les deux, écart signalé.
- Évaluations : après mission terminée seulement, publiées quand les deux ont noté ou après 7 jours, droit de réponse.
- Absences et annulations tardives : comptées, expliquées, contestables. Pas de sanction automatique sans relecture humaine.

## 7. Matching
Score simple et visible : métier, disponibilité, distance, expérience, certificats, réactivité. Afficher "proposé parce que…". Aucune donnée sensible (âge, sexe, origine, nom, photo). Un humain décide toujours.

## 8. Notifications
E-mail et notification web : nouvelle offre correspondante, candidature reçue, statut modifié, message, mission à confirmer, rappel la veille. Réglables une par une, pas de notification la nuit sauf urgence acceptée.

## 9. Modèle économique (activé en phase 4 seulement)
- Candidats : gratuit.
- Établissements : 1re offre gratuite, puis à l'offre, abonnement mensuel, ou option urgence. Tarifs modifiables dans l'admin, à tester auprès des restaurateurs.
- Stripe Checkout et factures automatiques. Aucun salaire ne passe par Staffly.

## 10. Design
- Mobile d'abord, utilisable d'une main, grandes zones tactiles.
- Identité propre au métier (chaleureuse, nette), thème clair et sombre, sans copier un concurrent.
- Français simple, tutoiement pour les candidats, vouvoiement pour les établissements.
- Chaque écran vide explique quoi faire. Chaque erreur dit comment la corriger.
- Accessibilité : contraste, clavier, lecteurs d'écran.

## 11. Technique
- Next.js, TypeScript, Tailwind, Supabase (auth, PostgreSQL, stockage, temps réel) en région européenne, déploiement Vercel, PWA installable.
- Tables prévues : profiles, candidates, skills, availabilities, establishments, members, sites, jobs, applications, missions, clockings, conversations, messages, reviews, reports, disputes, notifications, plans, payments, audit_log.
- Sécurité : RLS sur toutes les tables avec tests, validation côté serveur, limitation des abus, secrets dans les variables d'environnement, sauvegardes, journal des actions sensibles.
- Fichiers : types et tailles limités, accès privé aux CV.
- Environnements séparés test et production, données fictives pour les démos.
- Suivi des erreurs et mesure d'audience respectueuse.

## 12. Référencement et lancement
- Une page par offre avec données structurées JobPosting, pages "serveur à Vannes", plan du site, pages rapides.
- Avant l'ouverture : 15 établissements et 100 candidats inscrits à Vannes. Prévoir une page de pré-inscription et des affiches avec QR code.

## 13. Objectifs à mesurer
- 3 candidatures par offre en 48 h.
- 60 % des offres pourvues.
- Première réponse de l'établissement en moins de 24 h.
- La moitié des établissements reviennent dans les 2 mois.
Tableau de bord admin avec ces chiffres, par ville.

## 14. Méthode de travail
1. Avant de coder : pose tes questions, puis propose plan, schéma de base et maquettes des écrans. Attends mon accord.
2. Phase 0 : projet, comptes, déploiement d'une page de pré-inscription.
3. Phase 1 : publier une offre, la voir, postuler, recevoir la candidature, e-mails.
4. Phase 2 : disponibilités, carte, alertes, urgence, messagerie.
5. Phase 3 : admin, SIRET, missions, pointage, évaluations, litiges.
6. Phase 4 : paiements, référencement, statistiques.
Une phase est finie quand : les parcours marchent sur téléphone, les tests passent, les règles RLS sont testées, et tu as listé franchement ce qui manque. Petits commits clairs. Ne prétends jamais qu'une fonction marche sans l'avoir testée. N'ajoute rien hors spec sans me demander.
