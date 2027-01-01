# Mettre la pré-inscription en ligne

À faire une seule fois. Ne colle jamais une clé dans une conversation ou dans le code :
elles vont uniquement dans Vercel. Les menus exacts des sites peuvent avoir changé de nom.

## 1. Nom de domaine et identité
1. Vérifie que le nom est libre : domaine, puis base des marques de l'INPI.
2. Achète le domaine.
3. Rassemble les informations légales : nom, statut, adresse, téléphone, e-mail.

## 2. Supabase (la base)
1. Crée un compte sur supabase.com, puis un projet `staffly-prod` dans une région de l'Union européenne. Elle ne se change pas ensuite.
2. Ouvre **SQL Editor**, colle le contenu de `supabase/migrations/20270101120000_preinscription.sql`, exécute-le une fois.
3. Dans **Table Editor**, vérifie que `preregistrations` existe et que RLS y est activée.
4. Dans les réglages d'API, repère l'adresse du projet et la clé **secrète**.
5. Recommence avec un projet `staffly-test` pour les essais.

## 3. Brevo (les e-mails)
1. Crée un compte sur brevo.com. L'offre gratuite permet 300 e-mails par jour.
2. Authentifie ton domaine : Brevo te donne des lignes DNS à copier chez ton vendeur de domaine. Sans cela, les e-mails finissent en spam.
3. Désactive le suivi des clics et des ouvertures des e-mails transactionnels : la page de confidentialité n'annonce aucun suivi.
4. Brevo ajoute un lien « Se désabonner » à tous les e-mails, même ceux de connexion. Demande à son support de le remplacer par l'en-tête « List-Help ». Vérifie aussi qu'une personne désabonnée reçoit encore son lien de connexion.
5. Crée une clé API **restreinte** : « Emails transactionnels » sur *Tous*, tout le reste sur *Aucune*.

## 4. Vercel (le site)
1. Importe ce dépôt depuis vercel.com/new. Garde un seul projet relié : sinon chaque envoi publie plusieurs sites. La branche `main` donne le site public, les autres branches une adresse de test (*Preview*).
2. Passe à une offre payante : l'offre Hobby interdit l'usage commercial.
3. Dans **Environment Variables**, remplis toutes les lignes de `.env.example` : les valeurs de `staffly-prod` pour *Production*, celles de `staffly-test` pour *Preview*.
4. Relie ton domaine, puis mets la même adresse, avec `https://`, dans `SITE_URL`, pour *Production* seulement : en *Preview*, le site trouve son adresse tout seul.
5. Le site public suit la branche `main` : Staffly n'y remplacera le jeu qu'après fusion.

## 5. Vérifier avec un vrai téléphone
- [ ] Je m'inscris et l'e-mail arrive, hors des spams (essaie Gmail, Outlook et Orange).
- [ ] Je confirme, et `confirmed_at` est rempli dans Supabase.
- [ ] Le lien de suppression efface bien la ligne.
- [ ] Les mentions légales affichent mes vraies informations.
- [ ] La tâche `/api/cron/purge` apparaît dans Vercel.
- [ ] J'imprime `/affiche?source=affiche-gare` et le QR code s'ouvre.

## Ouvrir les offres (plus tard)

Pas avant la relecture des textes par un juriste. En attendant, essaie tout sur `staffly-test`.

1. Dans **SQL Editor**, exécute dans l'ordre les fichiers de `supabase/migrations/` qui suivent la pré-inscription. Le dossier de photos `photos` est créé par l'un d'eux.
2. Dans Vercel, ajoute `SUPABASE_PUBLISHABLE_KEY` (la clé publique), puis `OFFRES_OUVERTES` avec la valeur `oui`. Enlever `oui` referme tout.
3. Crée ton compte sur le site, puis deviens admin :
   `insert into public.admins select id from auth.users where email = 'TON-E-MAIL';`
4. Notifications du téléphone, facultatif : sur ton ordinateur, lance `npx web-push generate-vapid-keys`, puis mets les deux clés dans Vercel (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`). Ne les change plus ensuite : chaque personne devrait réactiver ses notifications.
5. Vérifie que la tâche `/api/cron/alertes` apparaît dans Vercel, à côté de la purge. Elle part vers 8 h en hiver, 9 h en été.
6. Vérifie sur un vrai téléphone : lien de connexion, photo, carte, « Autour de moi », candidature, message, alerte urgente, notification (Android, et iPhone depuis l'écran d'accueil).

## Suivre l'objectif

Dans **SQL Editor** :

```sql
select role, sum(confirmed) as confirmees, sum(pending) as en_attente
from preregistration_stats group by role;
```

`select * from preregistration_stats` détaille par ville, métier et affiche.
