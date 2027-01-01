@AGENTS.md

# Staffly : règles de travail

La spécification complète est dans `SPEC.md`, le plan et les décisions dans `docs/PLAN.md`.
En cas de contradiction, `SPEC.md` l'emporte, sauf décision validée notée dans `docs/PLAN.md`.

L'utilisateur connaît Python et débute en développement web : expliquer simplement, une
décision à la fois, et dire exactement quoi faire quand une action de sa part est nécessaire.
Si une demande est une mauvaise idée, le dire et proposer mieux.

## Règles légales (SPEC partie 3) : bloquantes

À faire valider par un juriste avant tout lancement public.

- Staffly fait du placement : il rapproche offres et candidats sans devenir employeur. Pas d'intérim, pas de paie, pas de contrat au nom de Staffly.
- Les candidats ne paient jamais rien, directement ou indirectement (article L5321-3 du Code du travail).
- L'établissement reste responsable du contrat, de la DPAE, de la paie et du temps de travail.
- Offres : aucun critère discriminatoire, salaire affiché au moins égal au SMIC, convention HCR rappelée. Inscription réservée aux 18 ans et plus.
- Pas de mission en auto-entrepreneur pour des postes salariés (risque de requalification).
- RGPD : données minimales, jamais de numéro de sécurité sociale, pas de pièce d'identité stockée, consentement, export, suppression, durées de conservation définies, hébergement dans l'Union européenne.
- Vérifier les obligations d'un organisme privé de placement (déclarations, bilan annuel).
- Pages obligatoires : mentions légales, CGU, CGV, confidentialité, cookies.

## Méthode de travail (SPEC partie 14)

Ce dépôt est public : n’y mettre ni clé, ni donnée personnelle, ni stratégie, ni prix envisagés.

1. Avant de coder : poser les questions, puis proposer plan, schéma de base et maquettes. Attendre l'accord.
2. Phase 0 : projet, comptes, déploiement d'une page de pré-inscription.
3. Phase 1 : publier une offre, la voir, postuler, recevoir la candidature, e-mails.
4. Phase 2 : disponibilités, carte, alertes, urgence, messagerie.
5. Phase 3 : admin, SIRET, missions, pointage, évaluations, litiges.
6. Phase 4 : paiements, référencement, statistiques.

Une phase est finie quand : les parcours marchent sur téléphone, les tests passent, les règles
RLS sont testées, et ce qui manque a été listé franchement.

- Petits commits clairs.
- Ne jamais prétendre qu'une fonction marche sans l'avoir testée.
- Ne rien ajouter hors spec sans demander.

## Design (demandé par l'utilisateur)

L'appli ne doit pas avoir l'air générée par IA.

- Staffly est nationale : aucune ville, région ou référence à la mer dans les textes, le design ou le logo.
- Ne pas coder le design avant que l'utilisateur ait choisi une direction visuelle.
- Nouvelle direction en cours de validation (« le coup de feu ») : voir docs/PLAN.md.
- Une seule couleur forte, une typo choisie, jamais la police par défaut.
- Pas de dégradés violets, d'emojis, de cartes arrondies identiques partout, ni d'icônes décoratives.
- Textes courts, comme un restaurateur parle. Pas de slogans creux.
- Aucun faux avis, faux chiffre ou faux profil.
- Après chaque écran : capture, critique, correction.
