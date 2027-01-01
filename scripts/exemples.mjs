/** Offres d'exemple pour la démo locale. Établissements inventés, et nommés comme tels. Jamais en production. */
const PLACES = [
  // nom, cuisine, ville, quartier, latitude, longitude
  ["Brasserie (exemple)", "brasserie", "Lyon", "Part-Dieu", 45.76, 4.86],
  ["Crêperie (exemple)", "crêperie", "Lyon", "Croix-Rousse", 45.775, 4.83],
  ["Hôtel (exemple)", null, "Lyon", "Gerland", 45.73, 4.835],
  ["Bar (exemple)", null, "Lyon", "Guillotière", 45.755, 4.845],
  ["Restaurant (exemple)", "bistrot", "Lille", "Wazemmes", 50.625, 3.05],
  ["Camping (exemple)", null, "Annecy", null, 45.9, 6.13],
];
const JOBS = [
  // lieu, métier, contrat, début dans n jours, durée, service, horaires, heures (par service pour un extra, sinon par semaine), salaire, unité, repas, pourboires, logement, urgent
  [0, "serveur", "extra", 1, 0, "soir", "18 h à 23 h 30", 5.5, 13.5, "heure", true, true, false, true],
  [1, "cuisinier", "cdi", 12, null, "coupure", "10 h à 15 h et 18 h 30 à 22 h", 39, 2350, "mois", true, false, false],
  [2, "receptionniste", "cdd", 9, 90, "journee", "7 h à 15 h, un week-end sur deux", 35, 2050, "mois", false, false, false],
  [3, "barman", "extra", 2, 1, "soir", "19 h à 1 h", 6, 14, "heure", true, true, false],
  [0, "plongeur", "cdd", 5, 60, "midi", "11 h à 15 h", 20, 12.6, "heure", true, false, false],
  [4, "chef-de-partie", "cdi", 20, null, "coupure", "9 h à 14 h 30 et 18 h à 22 h", 39, 2600, "mois", true, true, false],
  [5, "agent-etages", "saison", 95, 150, "journee", "9 h à 16 h", 35, 1980, "mois", true, false, true],
];

export async function addExamples(db) {
  const sites = [];
  for (const [index, [name, cuisine, city, district, lat, lng]] of PLACES.entries()) {
    const { rows: [{ id }] } = await db.query(
      "insert into public.establishments (name, siret, cuisine, status) values ($1, $2, $3, 'valide') returning id",
      [name, String(index + 1).padStart(14, "0"), cuisine],
    );
    const { rows: [site] } = await db.query(
      "insert into public.sites (establishment_id, city, district, lat, lng) values ($1, $2, $3, $4, $5) returning id",
      [id, city, district, lat, lng],
    );
    sites.push({ id, site: site.id });
  }
  for (const [place, skill, contract, start, days, shift, schedule, hours, pay, unit, meal, tips, housing, urgent = false] of JOBS) {
    await db.query(
      `insert into public.jobs (establishment_id, site_id, skill_id, contract, starts_on, ends_on, schedule, weekly_hours, service_hours, shift, urgent,
         pay_amount, pay_unit, meal, tips, housing, contact_name, status, published_at, expires_at)
       values ($1, $2, $3, $4, current_date + $5::int, current_date + $5::int + $6::int, $7,
         case when $4 <> 'extra' then $8::numeric end, case when $4 = 'extra' then $8::numeric end, $14, $15, $9, $10, $11, $12, $13,
         'Contact (exemple)', 'publiee', now(), now() + interval '30 days')`,
      [sites[place].id, sites[place].site, skill, contract, start, days, schedule, hours, pay, unit, meal, tips, housing, shift, urgent],
    );
  }
}
