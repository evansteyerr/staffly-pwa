import { generateVAPIDKeys } from "web-push";

/** Réglages fictifs partagés par la démo et les tests. Aucun n'est secret. */
export const localEnv = {
  SITE_URL: "http://localhost:3100",
  APP_SECRET: "secret-local-uniquement-pour-les-tests",
  SUPABASE_URL: "http://localhost:4010",
  SUPABASE_SECRET_KEY: "cle-locale-de-test",
  SUPABASE_PUBLISHABLE_KEY: "cle-publique-de-test",
  SIRENE_API_URL: "http://localhost:4010/annuaire",
  GEO_API_URL: "http://localhost:4010",
  BREVO_API_KEY: "cle-locale-de-test",
  BREVO_API_URL: "http://localhost:4010",
  EMAIL_FROM: "bonjour@exemple.fr",
  CRON_SECRET: "cron-local",
  LEGAL_NAME: "Éditeur de démonstration",
  LEGAL_STATUS: "Entreprise fictive",
  LEGAL_ADDRESS: "1 rue de l’Exemple, 69000 Lyon",
  LEGAL_EMAIL: "contact@exemple.fr",
  LEGAL_PHONE: "00 00 00 00 00",
  LEGAL_DIRECTOR: "Nom Fictif",
};

// Tirées au hasard à chaque lancement : aucune clé dans le dépôt.
const keys = generateVAPIDKeys();

/** Mêmes réglages, avec les offres ouvertes et ses propres faux services, pour ne rien partager. */
const FAUX = "http://localhost:4011";
export const openEnv = {
  ...localEnv,
  SITE_URL: "http://localhost:3200",
  OFFRES_OUVERTES: "oui",
  FAUX_PORT: "4011",
  SUPABASE_URL: FAUX,
  SIRENE_API_URL: `${FAUX}/annuaire`,
  GEO_API_URL: FAUX,
  BREVO_API_URL: FAUX,
  VAPID_PUBLIC_KEY: keys.publicKey,
  VAPID_PRIVATE_KEY: keys.privateKey,
  PUSH_TEST_ORIGIN: FAUX,
};
