# Staffly : plan, schéma et décisions

État au 1er janvier 2027 : **phases 0, 1 et 2 codées et testées en local, rien n’est encore en ligne.**
Voir aussi la [mise en ligne](MISE-EN-LIGNE.md). La stratégie et les prix restent hors du dépôt, qui est public.

## 1. Décisions à prendre

Chaque ligne a une recommandation. Elle ne s'applique qu'après accord.

| N° | Question | Recommandation | Bloque |
|---|---|---|---|
| 1 | Où vit le projet ? | **Décidé** : dans ce dépôt, Staffly remplace le jeu. Le dépôt est public : aucune clé ni donnée personnelle dans le code. | Réglé |
| 2 | Qui édite le site (nom légal, adresse, statut) ? Les mentions légales l'exigent. | Dire si une société ou micro-entreprise existe. | Mise en ligne phase 0 |
| 3 | Nom de domaine ? Nécessaire pour envoyer des e-mails fiables. | Vérifier la disponibilité de « staffly » (domaine et marque INPI) avant d'imprimer des affiches. | Mise en ligne phase 0 |
| 4 | Quel service d'e-mails ? | Brevo, entreprise française. | Phase 0 |
| 5 | En urgence, qui choisit ? | L'établissement choisit, le candidat confirme, l'offre se ferme (voir 2.1). | Phase 2 |
| 6 | Avancer le contrôle du SIRET et une mini page admin en phase 1 ? | Oui (voir 2.2). | Phase 1 |
| 7 | Quel juriste, et quand ? | Le contacter pendant la phase 1 : une relecture prend du temps. | Lancement public |

## 2. Ce que je changerais dans la spec

1. **Urgence.** « Le premier confirmé ferme l'offre » (partie 5) peut contredire « un humain décide toujours » (partie 7). Proposition : plusieurs candidats disent « partant », l'établissement en choisit un, sa confirmation ferme l'offre.
2. **SIRET en phase 1, pas en phase 3.** Dès que n'importe qui peut publier une offre, un faux restaurant peut récolter des coordonnées de candidats. Il faut au minimum la vérification du SIRET et une validation manuelle dès la première offre.
3. **Export et suppression du compte dès la phase 1**, puisque de vraies données y entrent. La page de pré-inscription demande déjà une politique de confidentialité et un lien de désinscription.
4. **Profil masquable : insuffisant pour Sophie.** Un simple interrupteur ne protège pas si son employeur reçoit sa candidature ou la voit dans une alerte. Ajouter une liste d'établissements bloqués, vérifiée par la base de données.
5. **Réponse dans l'heure.** Sur iPhone, les notifications web ne marchent que si l'utilisateur a installé l'appli sur son écran d'accueil. Il faut l'e-mail en secours, et mesurer. Le SMS serait plus sûr mais payant : à décider en phase 2.
6. **Bilan annuel contre données minimales.** L'article R5323-8 demande un bilan au préfet avant le 31 mars, avec les candidats répartis par sexe et par âge. Or ces données ne doivent jamais servir au tri. Proposition : les stocker à part, inaccessibles aux établissements et au matching, et demander au juriste comment traiter un refus de répondre.
7. **SMIC et minima HCR.** Ils changent. Ils seront stockés en base avec une date d'effet, jamais écrits dans le code.
8. **Pointage.** L'établissement reste responsable du temps de travail. L'écran doit le dire : ce relevé aide les deux parties, il ne remplace pas le décompte de l'employeur.
9. **Parler prix tôt.** Les paiements arrivent en phase 4, mais la question « paieriez-vous, et combien ? » se pose aux restaurateurs dès la pré-inscription.

## 3. Choix techniques

| Besoin | Choix | En clair |
|---|---|---|
| Site et serveur | Next.js, TypeScript | Un seul projet pour les pages et le code serveur. TypeScript, c'est Python avec des annotations de type vérifiées. |
| Style | Tailwind | Le style s'écrit directement dans la page. |
| Données, connexion, fichiers | Supabase, région UE | Du PostgreSQL prêt à l'emploi. |
| Protection des données | RLS | La base refuse elle-même une ligne interdite, même si le site a un bug. |
| E-mails | Brevo | Liens de connexion et alertes. |
| Vérification SIRET | API Sirene (INSEE) | Gratuite, avec clé, limitée à 30 requêtes par minute. |
| Hébergement | Vercel | Mise en ligne à chaque changement. Choisir une région de calcul européenne. |
| Tests | Vitest, Playwright, PGlite | Règles métier, parcours sur téléphone, règles RLS. |

Vercel et Supabase sont des sociétés américaines : même hébergées en Europe, les données
supposent un contrat de sous-traitance (DPA) et un avis du juriste.

**Coûts.** Développement : gratuit. Avant l'ouverture :
- Supabase Pro, 25 $ par mois pour un premier projet, plus à partir de 10 $ pour un second. L'offre gratuite met le projet en pause après 7 jours peu actifs.
- Vercel Pro : obligatoire, l'offre gratuite Hobby interdit l'usage commercial. Le compte actuel est en Hobby. Prix à vérifier sur leur site.
- Nom de domaine et juriste : à chiffrer.

## 4. Schéma de la base

Principe : la RLS protège des **lignes**, pas des colonnes. Ce qui est confidentiel (adresse
exacte, téléphone, date de naissance) va donc dans une table séparée.
Les tables marquées + s'ajoutent à la liste de la spec.

### Phase 0
| Table | Colonnes principales | Qui peut lire |
|---|---|---|
| + `preregistrations` | email, rôle, métier ou nom de l'établissement, ville, source (QR code), consentement daté et sa version, confirmé le | Serveur seulement |
| + `rate_limits` | empreinte, fenêtre de temps, nombre d'essais | Serveur seulement |

Les liens des e-mails sont signés : aucun jeton n'est stocké.

### Phase 1
| Table | Colonnes principales | Qui peut lire |
|---|---|---|
| `profiles` | id (= compte), rôle, prénom, créé le, suspendu le | Soi, admin |
| `candidates` | profil, ville, rayon, expérience, langues, transport, visible ou masqué | Soi ; établissement ayant reçu sa candidature |
| + `candidate_private` | nom, téléphone, date de naissance, chemin du CV | Soi ; contact partagé à l'étape prévue |
| + `candidate_statistics` | sexe (facultatif), pour le bilan annuel | Soi, admin en total seulement |
| `skills` | nom du métier, famille | Tous |
| + `candidate_skills` | candidat, métier, niveau | Comme `candidates` |
| + `candidate_certificates` | candidat, type (HACCP, permis d'exploitation), expire le | Comme `candidates` |
| + `blocked_establishments` | candidat, établissement | Soi |
| `establishments` | SIRET unique, nom, cuisine, avantages, statut de validation | Tous si validé |
| `members` | établissement, profil, rôle (gérant, équipe) | Membres |
| `sites` | établissement, ville, position arrondie | Tous si validé |
| + `site_private` | adresse exacte, téléphone | Membres ; candidat ayant postulé |
| `jobs` | site, métier, contrat, dates, horaires, salaire, unité, avantages, statut, expire le | Tous si publiée |
| `applications` | offre, candidat, message, statut, dates de chaque étape | Le candidat, les membres |
| `notifications` | destinataire, type, contenu, canal, envoyée le, lue le | Soi |
| + `notification_settings` | profil, type, canal, activé | Soi |
| + `legal_minimums` | type (SMIC, HCR), niveau, échelon, montant, en vigueur le | Tous |
| `reports` | auteur, cible, motif, statut | Auteur, admin |
| `audit_log` | acteur, action, cible, date (ajout seul) | Admin |

### Phases 2 à 4
| Table | Phase | Rôle |
|---|---|---|
| `availabilities` | 2 | Créneaux, récurrence, « ce soir » avec heure d'expiration |
| + `talent_pool` | 2 | Vivier : favoris et notes privées de l'établissement. Le candidat peut demander à voir ces notes (RGPD), l'écran doit prévenir. |
| `conversations`, `messages` | 2 | Une conversation par candidature |
| `missions`, `clockings` | 3 | Mission confirmée, arrivées et départs, validation des deux côtés |
| `reviews`, `disputes` | 3 | Évaluations, réponses, litiges |
| `plans`, `payments` | 4 | Tarifs modifiables, paiements Stripe |

### Règles garanties par la base elle-même
- Une seule candidature par offre et par candidat (contrainte unique).
- Impossible de publier une offre sans salaire, sous le SMIC en vigueur, ou depuis un établissement non validé.
- Un établissement bloqué ne voit jamais le candidat.
- Changements de statut limités aux passages autorisés :
  - Offre : brouillon → publiée → pourvue, expirée ou retirée.
  - Candidature : envoyée → vue → contactée → retenue, refusée ou retirée.

**Point à trancher en phase 1.** La spec liste 6 statuts de candidature (partie 6) et des
colonnes un peu différentes côté établissement (partie 5 : « nouveau », « entretien »).
Proposition : un seul jeu de statuts, « nouveau » étant l'affichage de « envoyée », et
« entretien » une étape en plus visible des deux côtés.

### Durées de conservation proposées (à valider par le juriste)
| Donnée | Durée |
|---|---|
| Pré-inscription | Ouverture + 3 mois, ou désinscription |
| Compte candidat inactif | 2 ans après le dernier contact, maximum indiqué par la CNIL pour un candidat non retenu et consentant |
| Missions et heures pointées | 3 ans après la mission, le temps de réclamer un salaire (article L3245-1 du Code du travail) |
| CV | Supprimé avec le compte, ou à la demande |
| Journal des actions | 1 an |

## 5. Plan par phase

**Phase 0 : pré-inscription**
1. Projet vierge, tests et vérification automatique à chaque envoi de code.
2. Base de test et base de production séparées.
3. Page de pré-inscription candidats et établissements, confirmation par e-mail, désinscription.
4. Mentions légales et confidentialité, affiches avec QR code.

Fini quand : une inscription faite depuis un vrai téléphone arrive en base, est confirmée par e-mail et peut être supprimée.

**Ce qui manque encore à la phase 0**
- Essayé le 1er janvier 2027 avec les vrais Supabase, Brevo et Vercel, sur un iPhone : connexion, inscription et validation d'un établissement, offre, candidature, contact, message. Le reste (photo, urgence, alertes, notifications, tâches du matin) ne l'a été qu'avec des remplaçants locaux.
- Testé sur un téléphone Android simulé, pas sur un vrai téléphone ni sur Safari.
- Les pages légales sont une base de travail, à faire relire par le juriste.
- L'adresse de Vercel dans les mentions légales est à vérifier.
- Pas de suivi des erreurs : elles sont seulement dans les journaux de Vercel.
- L'e-mail d'annonce de l'ouverture et l'effacement 3 mois après restent à faire avant l'ouverture.

**Phase 1 : le cœur**
1. Connexion par lien magique, profils.
2. Établissement : SIRET, validation manuelle.
3. Offre en 4 étapes, avec contrôle du SMIC et alerte discrimination.
4. Liste et page offre publiques, filtres de base.
5. Candidature en 1 clic, suivi, refus poli, e-mails.
6. Export et suppression du compte.

Fini quand : le parcours complet (publier, postuler, retenir) passe sur téléphone et qu'un test prouve, pour chaque table, qu'un inconnu n'y lit rien d'interdit.

**Avancé à la demande de l'utilisateur** : carte, messagerie, favoris, photo de l'établissement,
offre urgente, « Republier », horaires en boutons, total estimé d'un extra, délai de réponse.

Décisions prises :
- Staffly est nationale (décision du 1er janvier 2027, l'emporte sur la spec) : aucune ville ni région dans les textes, le design ou le logo. La ville est celle que la personne choisit.
- Design « le coup de feu » (validé) : fond blanc, pas de thème sombre, Figtree partout (gras pour titres et salaires). Bleu #14307A : en-têtes, navigation active. Jaune #FFC82E : bouton principal et étiquette prix. Rouge #E4473A : alertes et messages non lus seulement, jamais pour du texte. Urgent : fond bleu, texte jaune. Une couleur par famille de métiers, toujours avec son nom. Pas de marinière.
- Urgent : début aujourd'hui, demain ou après-demain. L'offre passe devant, puis l'étiquette disparaît seule.
- Total d'un extra : heures payées × salaire brut, arrondi à l'euro, hors congés payés.
- Délai de réponse : médiane sur 6 mois, à partir de 5 candidatures. Une candidature ignorée plus de 7 jours compte contre l'établissement. Sinon, rien ne s'affiche. Un refus envoyé à la fermeture de l'offre compte comme une réponse.
- Republier crée une nouvelle offre : l'ancienne et ses candidatures restent intactes.
- Position des offres arrondie à environ 500 m ; adresse exacte après candidature.
- Messages : ouverts quand l'établissement contacte le candidat, relus toutes les 10 secondes.

**Ce qui manque encore à la phase 1**
- Rien n'a été essayé avec le vrai Supabase (connexion, photos), ni sur un vrai téléphone, ni sur Safari.
- CV, langues, date de naissance et certificats ne sont pas faits : postuler ne demande aucun CV.
- Le minimum de la convention HCR n'est pas contrôlé, seulement le SMIC.
- Pas de blocage ni de signalement dans les messages.
- Textes légaux à relire par le juriste avant d'ouvrir.

**Phase 2 : disponibilités, alertes, vivier**

Décisions prises (à revoir si elles ne conviennent pas) :
- Disponibilités : midi ou soir, par jour de la semaine, avec des exceptions datées. « Dispo ce soir » ne vaut que pour aujourd'hui. Le planning reste privé : l'établissement voit seulement si la personne est libre le jour de l'extra auquel elle postule. Sans rien d'indiqué, on ne dit rien.
- Alertes d'offres : jamais sans l'avoir demandé. Critères : métier, distance depuis le centre de la ville, et pour un extra, disponibilité. Aucun score. Chaque alerte dit pourquoi elle est proposée.
- Une urgence part tout de suite, à 100 personnes au plus. De 21 h à 8 h, seulement à qui l'accepte ; les autres la reçoivent le matin. Les autres offres : un seul e-mail le matin, dix offres au plus.
- Urgence : l'établissement choisit, le candidat confirme sa venue, l'offre se ferme et les autres reçoivent une réponse.
- E-mail toujours, notification du téléphone en plus si la personne l'active. Pas de SMS, payant.
- Vivier : seulement des gens qui ont postulé dans l'établissement, sans leurs coordonnées. Le candidat voit qui le garde, peut se retirer, et trouve les notes dans la copie de ses données. Effacé après 2 ans.
- Bloquer un établissement retire ses candidatures chez lui et lui cache le profil. Il n'est pas prévenu.

**Ce qui manque encore à la phase 2**
- Les notifications n'ont jamais traversé les vrais services de Google ou d'Apple : l'envoi chiffré est testé jusqu'à un faux service, et l'affichage dans Chromium. À essayer sur un vrai Android et un vrai iPhone.
- Sur iPhone, il faut d'abord ajouter le site à l'écran d'accueil.
- Un candidat retenu qui ne confirme pas n'est pas relancé, et l'établissement n'a pas de délai affiché.
- Une urgence au-delà de 100 personnes : les suivantes la reçoivent le matin, pas avant.
- Une recherche par nom de ville seul (« Saint-Denis ») peut tomber sur une autre ville du même nom : on peut y écrire le code postal.
- Brevo gratuit s'arrête à 300 e-mails par jour, connexions comprises : passer à une offre payante avant d'avoir beaucoup d'alertes.
- On ne peut bloquer qu'un établissement qui a une offre sur le site. Bloquer à l'avance par nom ou SIRET reste à faire.
- L'établissement ne peut pas chercher dans les profils : il reçoit des candidatures ou invite son vivier.
- Essais réels reportés, à faire avant le lancement : code postal, urgence jusqu'à la confirmation de venue, photo, carte et « Autour de moi », notifications, résumé du matin.

**Phase 3** : admin complet, missions, pointage, évaluations, litiges.

Décisions validées :
- L'extra pointe, l'établissement valide. Pas de GPS, pas de code à scanner.
- Mission créée quand la personne retenue pour un extra confirme sa venue, urgent ou pas. Pas de mission pour un CDI, un CDD ou une saison.
- Un pointage par jour, deux pour une coupure. Un oubli s'écrit après coup pendant 14 jours, et l'établissement le voit.
- Annulation : raison choisie dans une liste, jamais de texte libre, pour ne pas récolter de données de santé. Rien de public, pas de sanction sans décision humaine.
- Heures sans réponse de l'établissement : rappel après 2 jours, jamais acceptées en silence.
- Un litige ne change ni la paie ni le contrat.

Ordre : 1. missions et pointage (**fait**), 2. validation des heures et désaccords (**fait**), 3. avis et droit de réponse, 4. espace admin.

Règles de l'étape 2 :
- La correction de l'établissement se range à côté du pointage, qui n'est jamais écrasé. Elle ne compte que si l'extra l'accepte.
- Une absence se signale une fois le service commencé, et s'efface si la personne est bien venue. L'extra peut répondre.
- Une annulation se conteste une seule fois, par celui qui ne l'a pas décidée.
- Chaque désaccord nous arrive par e-mail et s'affiche dans la page admin. Rien n'est public.
- Rappels du matin : la veille d'une mission, et après 2 jours sans réponse sur des heures. Un seul envoi.

**Ce qui manque encore après l'étape 2**
- La page admin montre les désaccords, mais on ne peut pas encore y écrire une conclusion (étape 4).
- Les rappels ont besoin de `CRON_SECRET` et de la version de production : Vercel ne lance rien tout seul sur l'adresse de test.
- Une mission confirmée la veille, après l'envoi du matin, n'a pas de rappel.
- Supprimer un compte efface aussi ses heures pointées chez l'autre : à trancher avec le juriste.
**Phase 4** : paiements, référencement, statistiques par ville.

## 6. Questions pour le juriste

1. Une déclaration préalable est-elle encore exigée pour un organisme privé de placement ? **Je n'ai pas pu le confirmer.**
2. Comment produire le bilan annuel (sexe, âge) avec un minimum de données ?
3. Le mode urgence, le score, les évaluations et le comptage des absences font-ils courir un risque de requalification, ou relèvent-ils de la décision automatisée ou du règlement européen sur l'IA ?
4. Quels contrats et mentions pour les extras (CDD d'usage) ? Que doit dire Staffly, que doit-il éviter de dire ?
5. Faut-il une analyse d'impact (AIPD) avant l'ouverture ?

## 7. Sources consultées le 1er janvier 2027

- SMIC à 12,51 € brut depuis le 1er décembre 2026, inchangé au 1er janvier 2027 : [blog-rh.com](https://www.blog-rh.com/smic/smic-2027/), [fiche-paie.fr](https://fiche-paie.fr/blog/smic-1er-janvier-2027). Sites secondaires : à confirmer sur Légifrance.
- Grille HCR, avenant n° 36, premier niveau sous le SMIC : [lexpertise-droit-social.fr](https://www.lexpertise-droit-social.fr/veille/hcr-grille-salaires-2027-avenant-36/). À confirmer aussi.
- Gratuité pour les candidats, L5321-3 : [Légifrance](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006072050/LEGISCTA000006178151/2021-06-01/) (version de 2021).
- Bilan annuel, R5323-8 : [Code du travail numérique](https://code.travail.gouv.fr/code-du-travail/r5323-8).
- Conservation des données de candidats : [guide de la CNIL](https://www.cnil.fr/le-guide-du-recrutement). Un [référentiel d'avril 2026](https://www.cnil.fr/referentiel-durees-conservation-donnees-rh) reste à lire en détail.
- API Sirene : [data.gouv.fr](https://www.data.gouv.fr/fr/dataservices/api-sirene-open-data/).
- Hébergement : [usage de Vercel Hobby](https://vercel.com/docs/limits/fair-use-guidelines), [prix Supabase](https://supabase.com/pricing), [mise en pause Supabase](https://supabase.com/docs/guides/platform/free-project-pausing).
