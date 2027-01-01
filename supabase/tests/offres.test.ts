import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "../../scripts/base-test.mjs";

let db: PGlite;
beforeAll(async () => {
  db = await createDatabase();
});

const TABLES = [
  "profiles", "admins", "candidates", "candidate_private", "candidate_skills", "establishments",
  "establishment_checks", "members", "sites", "site_private", "jobs", "applications", "audit_log",
  "favorites", "messages",
];

/** Exécute une requête comme le ferait Supabase pour cette personne (null = visiteur). */
async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      user ? JSON.stringify({ sub: user }) : "",
    ]);
    await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
const value = async <T>(user: string | null, sql: string, params: unknown[] = []) =>
  (await as<{ v: T }>(user, `select ${sql} as v`, params))[0].v;
const count = async (user: string | null, table: string) =>
  value<number>(user, `(select count(*)::int from public.${table})`);

async function account(email: string) {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id", [email]);
  return rows[0].id;
}
const candidate = async (email: string, name: string) => {
  const id = await account(email);
  await as(id, "select public.save_candidate($1, 'Lyon', '3-5', array['serveur'], true, '0600000000')", [name]);
  return id;
};
const establishment = async (email: string, name: string, siret: string) => {
  const user = await account(email);
  const id = await value<string>(user,
    "public.create_establishment('Marie', $1, $2, 'Lyon', '1 rue du Marché', '0297000000')", [name, siret]);
  return { user, id };
};
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const job = (user: string, options: { pay?: number; publish?: boolean; id?: string | null; day?: number } = {}) =>
  value<string>(user,
    "public.save_job('serveur', 'extra', $1, '18 h à 23 h', $2, 'heure', 'Marie', $3, $4)",
    [inDays(options.day ?? 7), options.pay ?? 13.5, options.publish ?? true, options.id ?? null]);

const SIRETS = ["73282932000074", "55208131766522"];
let admin: string, sophie: string, yanis: string;
let marie: { user: string; id: string }, rival: { user: string; id: string };

beforeEach(async () => {
  await db.exec("truncate auth.users, public.establishments, public.audit_log cascade");
  admin = await candidate("admin@exemple.fr", "Admin");
  await db.query("insert into public.admins values ($1)", [admin]);
  sophie = await candidate("sophie@exemple.fr", "Sophie");
  yanis = await candidate("yanis@exemple.fr", "Yanis");
  marie = await establishment("marie@exemple.fr", "Le Comptoir", SIRETS[0]);
  rival = await establishment("rival@exemple.fr", "Le Rival", SIRETS[1]);
  await as(admin, "select public.review_establishment($1, true)", [marie.id]);
});
const apply = (user: string, target: string) =>
  value<string>(user, "public.apply_to_job($1, 'Bonjour')", [target]);
const move = (user: string, application: string, status: string) =>
  as(user, "select public.move_application($1, $2)", [application, status]);

describe("droits généraux", () => {
  it("personne n'écrit directement dans une table", async () => {
    const { rows } = await db.query(
      `select table_name, privilege_type, grantee from information_schema.role_table_grants
       where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
         and privilege_type <> 'SELECT'`);
    expect(rows).toEqual([]);
  });

  it("un visiteur n'appelle que les fonctions publiques", async () => {
    const { rows } = await db.query<{ proname: string }>(
      `select proname from pg_proc where pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', oid, 'execute') order by proname`);
    expect(rows.map((row) => row.proname)).toEqual(["get_public_job", "minimum_pay", "search_jobs"]);
  });

  it("un compte connecté n'appelle pas les fonctions du serveur", async () => {
    const { rows } = await db.query<{ proname: string }>(
      `select proname from pg_proc where pronamespace = 'public'::regnamespace
       and not has_function_privilege('authenticated', oid, 'execute') order by proname`);
    expect(rows.map((row) => row.proname)).toEqual([
      "application_mail", "confirm_preregistration", "delete_preregistration", "establishment_mail",
      "hit_rate_limit", "preregister", "purge_expired", "save_establishment_check", "set_site_position",
    ]);
    for (const call of ["private.ensure_profile('candidat', 'X')", "private.log('x', null)"]) {
      await expect(as(sophie, `select ${call}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("un visiteur ne lit que ce qui est public", async () => {
    await apply(sophie, await job(marie.user));
    await job(marie.user, { publish: false });
    const open = ["establishments", "sites", "jobs"];
    for (const table of TABLES.filter((name) => !open.includes(name))) {
      await expect(as(null, `select * from public.${table}`), table).rejects.toThrow(/permission denied/);
    }
    for (const table of open) expect(await count(null, table), table).toBe(1);
  });

  it("un compte sans lien ne voit rien des autres", async () => {
    await apply(sophie, await job(marie.user));
    const stranger = await account("inconnu@exemple.fr");
    const open = ["establishments", "sites", "jobs"];
    for (const table of TABLES) {
      expect(await count(stranger, table), table).toBe(open.includes(table) ? 1 : 0);
    }
  });

  it("personne ne peut se nommer admin ni changer de rôle", async () => {
    await expect(as(sophie, "insert into public.admins values ($1)", [sophie])).rejects.toThrow(/permission/);
    await expect(as(sophie, "select public.review_establishment($1, true)", [rival.id])).rejects.toThrow("INTERDIT");
    await expect(
      as(marie.user, "select public.save_candidate('M', 'Lyon', '1-2', array['serveur'], true)"),
    ).rejects.toThrow("AUTRE_ROLE");
    expect(await value(marie.user, "public.establishments_to_review()")).toEqual([]);
    expect(await value<unknown[]>(admin, "public.establishments_to_review()")).toHaveLength(1);
  });

  it("un compte suspendu perd ses droits", async () => {
    const target = await job(marie.user);
    await apply(sophie, target);
    await db.query("update public.profiles set suspended_at = now() where id = any($1)", [[yanis, marie.user]]);
    await expect(apply(yanis, target)).rejects.toThrow("PROFIL_REQUIS");
    await expect(job(marie.user)).rejects.toThrow("INTERDIT");
    expect(await count(marie.user, "applications")).toBe(0);
  });
});

describe("offres", () => {
  it("refuse un salaire sous le SMIC et accepte le minimum exact", async () => {
    await expect(job(marie.user, { pay: 12.5 })).rejects.toThrow("SALAIRE_TROP_BAS");
    await expect(job(marie.user, { pay: 12.51 })).resolves.toBeTruthy();
  });

  it("calcule le minimum mensuel avec les majorations HCR", async () => {
    const at = async (hours: number) =>
      Number(await value(null, "public.minimum_pay('mois', $1, current_date)", [hours]));
    expect(await at(35)).toBeCloseTo(1897.35, 2);
    expect(await at(39)).toBeCloseTo(2135.87, 2);
    expect(await at(43)).toBeGreaterThan(await at(42));
  });

  it("un établissement non validé garde son offre en brouillon", async () => {
    await expect(job(rival.user)).rejects.toThrow("ETABLISSEMENT_NON_VALIDE");
    await expect(job(rival.user, { publish: false })).resolves.toBeTruthy();
    expect(await value(null, "public.search_jobs()")).toEqual([]);
  });

  it("on ne touche ni à l'offre d'un autre ni à une offre publiée", async () => {
    const draft = await job(marie.user, { publish: false });
    await expect(job(rival.user, { publish: false, id: draft })).rejects.toThrow("INTERDIT");
    await expect(job(marie.user, { id: draft })).resolves.toBe(draft);
    await expect(job(marie.user, { id: draft, pay: 20 })).rejects.toThrow("OFFRE_FIGEE");
    await expect(as(rival.user, "select public.close_job($1, 'retiree')", [draft])).rejects.toThrow("INTERDIT");
  });

  it("refuse une date passée, et cache une offre expirée", async () => {
    await expect(job(marie.user, { day: -2 })).rejects.toThrow("DATE_PASSEE");
    const target = await job(marie.user);
    expect(await value<unknown[]>(null, "public.search_jobs('lyon', p_family => 'salle', p_contract => 'extra')")).toHaveLength(1);
    expect(await value(null, "public.search_jobs('Lille')")).toEqual([]);
    await db.exec("update public.jobs set expires_at = now() - interval '1 minute'");
    expect(await value(null, "public.search_jobs()")).toEqual([]);
    await expect(apply(sophie, target)).rejects.toThrow("OFFRE_FERMEE");
  });

  it("l'admin retire une offre signalée, pas un autre établissement", async () => {
    const target = await job(marie.user);
    await db.exec("update public.jobs set flagged_terms = '{jeune}'");
    expect(await value(marie.user, "public.flagged_jobs()")).toEqual([]);
    expect(await value<unknown[]>(admin, "public.flagged_jobs()")).toHaveLength(1);
    await as(admin, "select public.close_job($1, 'retiree')", [target]);
    expect(await value(null, "public.search_jobs()")).toEqual([]);
  });

  it("refuse un SIRET faux ou déjà pris", async () => {
    await expect(establishment("x@exemple.fr", "Faux", "12345678901234")).rejects.toThrow("SIRET_INVALIDE");
    await expect(establishment("y@exemple.fr", "Copie", SIRETS[0])).rejects.toThrow("SIRET_DEJA_INSCRIT");
  });
});

describe("candidatures et vie privée", () => {
  it("une seule candidature par offre", async () => {
    const target = await job(marie.user);
    await apply(sophie, target);
    await expect(apply(sophie, target)).rejects.toThrow("DEJA_POSTULE");
    await expect(apply(marie.user, target)).rejects.toThrow("PROFIL_REQUIS");
  });

  it("le téléphone du candidat n'apparaît qu'après la prise de contact", async () => {
    const target = await job(marie.user);
    const application = await apply(sophie, target);
    const seen = async (user: string) =>
      value<{ phone: string | null; firstName: string }[]>(user, "public.job_applications($1)", [target]);
    expect((await seen(marie.user))[0]).toMatchObject({ firstName: "Sophie", phone: null, email: null });
    expect(await count(marie.user, "candidate_private")).toBe(0);
    await move(marie.user, application, "contactee");
    expect((await seen(marie.user))[0]).toMatchObject({ phone: "0600000000", email: "sophie@exemple.fr" });
    expect(await seen(rival.user)).toEqual([]);
    expect(await count(rival.user, "candidate_private")).toBe(0);
    await move(marie.user, application, "refusee");
    expect(await count(marie.user, "candidate_private")).toBe(0);
  });

  it("l'adresse exacte n'apparaît qu'après avoir postulé, et disparaît après un refus", async () => {
    const target = await job(marie.user);
    expect(await count(sophie, "site_private")).toBe(0);
    const application = await apply(sophie, target);
    expect(await count(sophie, "site_private")).toBe(1);
    expect(await count(yanis, "site_private")).toBe(0);
    await move(marie.user, application, "refusee");
    expect(await count(sophie, "site_private")).toBe(0);
  });

  it("chacun ne change que ce qui le concerne, dans l'ordre prévu", async () => {
    const application = await apply(sophie, await job(marie.user));
    await expect(move(sophie, application, "retenue")).rejects.toThrow("INTERDIT");
    await expect(move(rival.user, application, "vue")).rejects.toThrow("INTERDIT");
    await expect(as(yanis, "select public.withdraw_application($1)", [application])).rejects.toThrow("INTERDIT");
    await move(marie.user, application, "refusee");
    await expect(move(marie.user, application, "retenue")).rejects.toThrow("STATUT_INTERDIT");
  });

  it("une candidature retirée disparaît chez l'établissement", async () => {
    const application = await apply(sophie, await job(marie.user));
    await as(sophie, "select public.withdraw_application($1)", [application]);
    for (const table of ["applications", "candidates", "candidate_private"]) {
      expect(await count(marie.user, table), table).toBe(0);
    }
  });

  it("fermer une offre répond à ceux qui attendent, pas à la personne retenue", async () => {
    const target = await job(marie.user);
    const kept = await apply(sophie, target);
    const waiting = await apply(yanis, target);
    await move(marie.user, kept, "retenue");
    expect(await value(marie.user, "public.close_job($1, 'pourvue')", [target])).toEqual([waiting]);
    const mine = await value<{ status: string }[]>(yanis, "public.my_applications()");
    expect(mine[0].status).toBe("refusee");
  });
});

describe("messages, favoris, photo et distance", () => {
  const send = (user: string, application: string, body = "Bonjour") =>
    value<boolean>(user, "public.send_message($1, $2)", [application, body]);

  it("on n'écrit qu'une fois le contact pris, et seulement dans sa conversation", async () => {
    const application = await apply(sophie, await job(marie.user));
    await expect(send(sophie, application)).rejects.toThrow("CONVERSATION_FERMEE");
    await move(marie.user, application, "contactee");
    expect(await send(marie.user, application)).toBe(true);
    // Un seul e-mail tant que la personne n'a pas lu.
    expect(await send(marie.user, application)).toBe(false);
    for (const stranger of [yanis, rival.user]) {
      await expect(send(stranger, application)).rejects.toThrow("INTERDIT");
      expect(await count(stranger, "messages")).toBe(0);
      expect(await value(stranger, "public.get_conversation($1)", [application])).toBeNull();
      expect(await value(stranger, "public.my_conversations()")).toEqual([]);
      await as(stranger, "select public.read_messages($1)", [application]);
    }
    const unread = async (user: string) => (await value<{ unread: number }>(user, "public.my_context()")).unread;
    expect(await unread(sophie)).toBe(2);
    expect(await unread(marie.user)).toBe(0);
    await as(sophie, "select public.read_messages($1)", [application]);
    expect(await unread(sophie)).toBe(0);
    expect(await send(sophie, application, "Merci")).toBe(true);
    await move(marie.user, application, "refusee");
    await expect(send(sophie, application)).rejects.toThrow("CONVERSATION_FERMEE");
  });

  it("les favoris sont personnels", async () => {
    const target = await job(marie.user);
    await as(sophie, "select public.set_favorite($1, true)", [target]);
    expect(await value<unknown[]>(sophie, "public.my_favorites()")).toHaveLength(1);
    expect(await value(yanis, "public.my_favorites()")).toEqual([]);
    await as(sophie, "select public.set_favorite($1, false)", [target]);
    expect(await value(sophie, "public.my_favorites()")).toEqual([]);
  });

  it("on ne peut pas désigner la photo d'un autre établissement", async () => {
    const file = "11111111-1111-4111-8111-111111111111.jpg";
    await as(marie.user, "select public.set_photo($1)", [`${marie.id}/${file}`]);
    await expect(as(marie.user, "select public.set_photo($1)", [`${rival.id}/${file}`])).rejects.toThrow(/check/);
    await expect(as(sophie, "select public.set_photo($1)", [`${marie.id}/${file}`])).rejects.toThrow("INTERDIT");
  });

  it("cherche dans un rayon, avec une position arrondie", async () => {
    await job(marie.user);
    await db.query("select public.set_site_position($1, 47.654321, -2.759876)", [marie.id]);
    const search = (lat: number, lng: number) =>
      value<{ lat: number; lng: number; distance: number }[]>(null, "public.search_jobs(p_lat => $1, p_lng => $2)", [lat, lng]);
    const [found] = await search(47.655, -2.76);
    expect(found).toMatchObject({ lat: 47.655, lng: -2.76, distance: 0 });
    expect((await search(47.747, -2.76))[0].distance).toBeCloseTo(10.2, 1); // 0,092 degré de latitude
    expect(await search(48.8566, 2.3522)).toEqual([]);
  });
});

describe("RGPD", () => {
  it("l'export ne contient que ses propres données", async () => {
    await apply(sophie, await job(marie.user));
    const text = JSON.stringify(await value(sophie, "public.export_my_data()"));
    expect(text).toContain("sophie@exemple.fr");
    expect(text).not.toMatch(/yanis|marie@|1 rue du Marché/);
    expect(JSON.stringify(await value(marie.user, "public.export_my_data()"))).not.toMatch(/Sophie|sophie/);
  });

  it("supprimer son compte efface tout, sans toucher aux autres", async () => {
    await apply(sophie, await job(marie.user));
    await as(sophie, "select public.delete_my_account()");
    const { rows } = await db.query("select 1 from public.candidate_private where email = 'sophie@exemple.fr'");
    expect(rows).toEqual([]);
    await as(marie.user, "select public.delete_my_account()");
    const left = await db.query<{ name: string }>("select name from public.establishments");
    expect(left.rows).toEqual([{ name: "Le Rival" }]);
    expect(await count(yanis, "profiles")).toBe(1);
  });
});

const withOptions = (user: string, day: number, urgent: boolean) =>
  value<string>(user, `public.save_job(p_skill => 'serveur', p_contract => 'extra', p_starts_on => $1, p_schedule => null,
    p_pay_amount => 13.5, p_pay_unit => 'heure', p_contact_name => 'Marie', p_publish => true,
    p_shift => 'soir', p_service_hours => 5.5, p_urgent => $2)`, [inDays(day), urgent]);

it("une offre urgente passe devant, mais seulement si elle commence sous 48 h", async () => {
  const sooner = await withOptions(marie.user, 0, false);
  const late = await withOptions(marie.user, 10, true);
  const urgent = await withOptions(marie.user, 1, true);
  const found = await value<{ id: string; urgent: boolean; serviceHours: number }[]>(null, "public.search_jobs()");
  expect(found.map(({ id, urgent: flag }) => [id, flag])).toEqual([[urgent, true], [sooner, false], [late, false]]);
  expect(found[0].serviceHours).toBe(5.5);
  // Le début passé, elle n'est plus urgente.
  await db.query("update public.jobs set starts_on = starts_on - 5, expires_at = now() + interval '1 day' where id = $1", [urgent]);
  expect(await value<{ urgent: boolean }>(null, "public.get_public_job($1)", [urgent])).toMatchObject({ urgent: false });
  // « Autre » sans précision ne dit rien au candidat.
  await expect(value(marie.user, `public.save_job(p_skill => 'serveur', p_contract => 'extra', p_starts_on => $1,
    p_schedule => ' ', p_pay_amount => 13.5, p_pay_unit => 'heure', p_contact_name => 'Marie', p_publish => true,
    p_shift => 'autre')`, [inDays(1)])).rejects.toThrow("horaires_connus");
});

it("le délai de réponse attend 5 vraies candidatures et compte celles ignorées", async () => {
  const id = await job(marie.user);
  const delay = async () => (await value<{ replyHours: number | null }>(null, "public.get_public_job($1)", [id])).replyHours;
  const received = async (name: string, answer: string | null, sent = "1 day") => {
    const person = await candidate(`${name}@exemple.fr`, name);
    await db.query(`insert into public.applications (job_id, candidate_id, sent_at, answered_at)
      values ($1, $2, now() - $3::interval, now() - $3::interval + $4::interval)`, [id, person, sent, answer]);
  };
  for (const [index, hours] of [1, 2, 3, 40].entries()) await received(`c${index}`, `${hours} hours`);
  expect(await delay()).toBeNull();
  await received("attente", null); // encore récente : ne compte pas
  expect(await delay()).toBeNull();
  await received("c5", "4 hours");
  expect(await delay()).toBe(3);
  // Six personnes ignorées depuis 8 jours : plus aucun délai à afficher.
  for (let index = 0; index < 6; index++) await received(`oubli${index}`, null, "8 days");
  expect(await delay()).toBeNull();
});
