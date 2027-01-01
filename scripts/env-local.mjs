/** Réglages fictifs partagés par la démo et les tests. Aucun n'est secret. */
export const localEnv = {
  SITE_URL: "http://localhost:3100",
  APP_SECRET: "secret-local-uniquement-pour-les-tests",
  SUPABASE_URL: "http://localhost:4010",
  SUPABASE_SECRET_KEY: "cle-locale-de-test",
  BREVO_API_KEY: "cle-locale-de-test",
  BREVO_API_URL: "http://localhost:4010",
  EMAIL_FROM: "bonjour@exemple.fr",
  CRON_SECRET: "cron-local",
  LEGAL_NAME: "Éditeur de démonstration",
  LEGAL_STATUS: "Entreprise fictive",
  LEGAL_ADDRESS: "1 rue de l’Exemple, 56000 Vannes",
  LEGAL_EMAIL: "contact@exemple.fr",
  LEGAL_PHONE: "00 00 00 00 00",
  LEGAL_DIRECTOR: "Nom Fictif",
};
