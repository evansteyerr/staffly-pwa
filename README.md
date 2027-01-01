# Staffly

L'emploi en restauration et hôtellerie, en commençant par Vannes.
État : **phase 0, page de pré-inscription**. Rien n'est encore en ligne.

## Essayer sans créer de compte

```bash
npm install
npm run demo
```

- Le site : http://localhost:3100
- Les e-mails fictifs, avec leurs liens : http://localhost:4010/emails

La base est une vraie PostgreSQL embarquée, vidée à chaque arrêt.

## Commandes

| Commande | Effet |
|---|---|
| `npm run demo` | Site complet avec faux Supabase et faux Brevo |
| `npm test` | Règles de validation, jetons, base de données et droits d'accès |
| `npm run build` puis `npm run e2e` | Parcours complets sur un téléphone simulé |
| `npm run lint` et `npm run typecheck` | Qualité du code |

## Où trouver quoi

- `src/app/` : une page par dossier. `actions.ts` contient ce que fait le serveur quand on envoie un formulaire.
- `src/components/` : morceaux de page réutilisables.
- `src/lib/` : règles de validation, accès à la base, e-mails, jetons, réglages.
- `supabase/migrations/` : structure de la base. On ajoute un fichier, on ne modifie jamais un ancien.
- `docs/` : [plan et décisions](docs/PLAN.md), [mise en ligne](docs/MISE-EN-LIGNE.md).
- `SPEC.md` : la spécification d'origine.
