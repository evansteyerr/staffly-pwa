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
  "favorites", "messages", "availabilities", "notification_settings", "notifications", "push_subscriptions",
  "talent_pool", "blocked_establishments",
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
      "application_mail", "confirm_preregistration", "delete_preregistration", "drop_push", "establishment_mail",
      "hit_rate_limit", "invitation_mail", "preregister", "purge_expired", "push_targets", "release_alerts",
      "save_establishment_check", "set_candidate_position", "set_site_position", "stop_alerts", "take_alerts",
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

  it("le code postal complète l'adresse, et reste privé comme elle", async () => {
    const save = "select public.save_candidate('Sophie', 'Lyon', '3-5', array['serveur'], true, null, null, $1)";
    await expect(as(sophie, save, ["6900"])).rejects.toThrow("postcode");
    await as(sophie, save, ["69003"]);
    expect(await value(sophie, "public.my_context()")).toMatchObject({ candidate: { postcode: "69003" } });
    expect(await value(sophie, "public.export_my_data()")).toMatchObject({ coordonnees: { postcode: "69003" } });
    expect(await count(yanis, "candidate_private where postcode = '69003'")).toBe(0);
    expect(await count(marie.user, "candidate_private where postcode = '69003'")).toBe(0);

    await db.query("update public.site_private set postcode = '69001'");
    const application = await apply(sophie, await job(marie.user));
    const address = async () => (await value<{ address: string | null }[]>(sophie, "public.my_applications()"))[0].address;
    expect(await address()).toBe("1 rue du Marché, 69001 Lyon");
    await move(marie.user, application, "refusee");
    expect(await address()).toBeNull();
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

describe("disponibilités", () => {
  const free = async (day: string, shift: string | null) =>
    (await db.query<{ v: boolean | null }>("select private.is_free($1, $2, $3) as v", [sophie, day, shift])).rows[0].v;
  const week = (day: string, shift: string, on = true) =>
    as(sophie, "select public.set_week_slot(extract(isodow from $1::date)::int, $2, $3)", [day, shift, on]);
  const oneDay = (day: string, shift: string, on: boolean) =>
    as(sophie, "select public.set_day_slot($1, $2, $3)", [day, shift, on]);

  it("la date l'emporte sur la semaine, et rien d'indiqué ne veut rien dire", async () => {
    const day = inDays(3);
    expect(await free(day, "soir")).toBeNull();
    await oneDay(day, "soir", true);
    expect(await free(day, "soir")).toBe(true);
    expect(await free(day, "midi")).toBeNull();
    await week(day, "midi");
    await week(day, "midi"); // deux fois : aucun doublon
    expect(await free(day, "midi")).toBe(true);
    expect(await free(day, "coupure")).toBe(true);
    await oneDay(day, "soir", false);
    expect(await free(day, "soir")).toBe(false);
    expect(await free(day, "journee")).toBe(false);
    expect(await free(day, "autre")).toBe(true);
    expect(await free(inDays(10), "midi")).toBe(true); // même jour, semaine suivante
    await week(day, "midi", false);
    expect(await free(day, "midi")).toBeNull();
  });

  it("refuse une date passée, et personne ne lit le planning d'un autre", async () => {
    await expect(oneDay(inDays(-2), "soir", true)).rejects.toThrow("DATE_PASSEE");
    await oneDay(inDays(1), "soir", true);
    const target = await job(marie.user, { day: 1 });
    await apply(sophie, target);
    expect(await count(marie.user, "availabilities")).toBe(0);
    expect(await count(yanis, "availabilities")).toBe(0);
    await expect(as(marie.user, "select public.set_week_slot(1, 'soir', true)")).rejects.toThrow("PROFIL_REQUIS");
    await db.exec("update public.availabilities set day = current_date - 3");
    await db.exec("select public.purge_expired()");
    expect(await count(sophie, "availabilities")).toBe(0);
  });
});

describe("alertes", () => {
  type Alert = { id: string; email: string; jobs: { id: string; free: boolean | null; distance: number | null }[] };
  const night = (on: boolean) => db.exec(
    `create or replace function private.is_night() returns boolean language sql stable set search_path = '' as 'select ${on}'`);
  const settings = (user: string, offers: boolean, urgent: boolean, atNight = false, radius = 20) =>
    as(user, "select public.save_notification_settings($1, $2, $3, true, true, $4)", [offers, urgent, atNight, radius]);
  const take = async (target: string | null = null) =>
    (await db.query<{ v: Alert[] }>("select public.take_alerts($1) as v", [target])).rows[0].v;
  const urgentJob = (day = 1) => value<string>(marie.user,
    "public.save_job('serveur', 'extra', $1, null, 13.5, 'heure', 'Marie', true, p_shift => 'soir', p_service_hours => 5, p_urgent => true)", [inDays(day)]);
  beforeEach(() => night(false));

  it("rien sans l'avoir demandé, puis une seule fois par offre", async () => {
    const target = await job(marie.user);
    expect(await take()).toEqual([]);
    await settings(sophie, true, false);
    const sent = await take();
    expect(sent.map(({ email }) => email)).toEqual(["sophie@exemple.fr"]);
    expect(sent[0].jobs.map(({ id }) => id)).toEqual([target]);
    expect(await take()).toEqual([]);
    await db.query("select public.release_alerts($1, $2)", [sophie, [target]]);
    expect(await take()).toHaveLength(1);
  });

  it("une urgence part tout de suite, la nuit seulement à qui l'accepte", async () => {
    await settings(sophie, false, true);
    await settings(yanis, false, true, true);
    await settings(admin, true, false);
    await night(true);
    const target = await urgentJob();
    expect((await take(target)).map(({ id }) => id)).toEqual([yanis]);
    // Le matin, Sophie reçoit l'urgence de la nuit, et l'admin son résumé.
    expect((await take()).map(({ id }) => id).sort()).toEqual([sophie, admin].sort());
    // Une offre ordinaire ne part jamais tout de suite.
    expect(await take(await job(marie.user))).toEqual([]);
  });

  it("respecte métier, disponibilité, distance, blocage et candidature déjà faite", async () => {
    await settings(sophie, false, true, false, 10);
    const target = await urgentJob();
    const again = async () => {
      await db.exec("delete from public.notifications");
      return (await take(target)).length;
    };
    expect(await again()).toBe(1);

    await as(sophie, "select public.set_day_slot($1, 'soir', false)", [inDays(1)]);
    expect(await again()).toBe(0);
    await as(sophie, "select public.set_day_slot($1, 'soir', true)", [inDays(1)]);
    await db.exec("delete from public.notifications");
    expect((await take(target))[0].jobs[0].free).toBe(true);

    await db.query("select public.set_site_position($1, 45.76, 4.86)", [marie.id]);
    await db.query("select public.set_candidate_position($1, 45.76, 4.83)", [sophie]);
    expect(await again()).toBe(1);
    await db.query("select public.set_candidate_position($1, 45.50, 4.83)", [sophie]);
    expect(await again()).toBe(0);
    await db.query("select public.set_candidate_position($1, null, null)", [sophie]); // ville seule
    expect(await again()).toBe(1);

    await as(sophie, "select public.save_candidate('Sophie', 'Lyon', '3-5', array['barman'], true)");
    expect(await again()).toBe(0);
    await as(sophie, "select public.save_candidate('Sophie', 'Lyon', '3-5', array['serveur'], true)");
    await as(sophie, "select public.block_establishment($1, true)", [marie.id]);
    expect(await again()).toBe(0);
    await as(sophie, "select public.block_establishment($1, false)", [marie.id]);
    expect(await again()).toBe(1);
    await db.query("select public.stop_alerts($1)", [sophie]);
    expect(await again()).toBe(0);
    await settings(sophie, false, true);
    await apply(sophie, target);
    expect(await again()).toBe(0);
  });

  it("couper un réglage retire la personne des destinataires, et elle seule", async () => {
    const application = await apply(sophie, await job(marie.user));
    const mail = async (topic: string) => (await db.query<{ v: { candidate: unknown; members: unknown[] } }>(
      "select public.application_mail($1, $2) as v", [application, topic])).rows[0].v;
    expect(await mail("applications")).toMatchObject({ candidate: { email: "sophie@exemple.fr" }, members: [{ email: "marie@exemple.fr" }] });
    await as(sophie, "select public.save_notification_settings(false, false, false, false, true, 20)");
    expect((await mail("applications")).candidate).toBeNull();
    expect((await mail("messages")).candidate).not.toBeNull();
    expect((await mail("applications")).members).toHaveLength(1);
  });

  it("un appareil suit le dernier compte connecté, et son adresse reste privée", async () => {
    for (const user of [sophie, yanis]) await as(user, "select public.save_push('https://push.exemple/1', 'a', 'b')");
    expect(await count(sophie, "push_subscriptions")).toBe(0);
    expect(await count(yanis, "push_subscriptions")).toBe(1);
    expect(await count(admin, "push_subscriptions")).toBe(0);
    for (let n = 0; n < 12; n++) await as(yanis, "select public.save_push($1, 'a', 'b')", [`https://push.exemple/x${n}`]);
    expect(await count(yanis, "push_subscriptions")).toBe(10);
  });

  it("le candidat retenu confirme : l'offre urgente se ferme et les autres ont une réponse", async () => {
    const target = await urgentJob();
    const kept = await apply(sophie, target);
    const other = await apply(yanis, target);
    const confirm = (user: string) => value(user, "public.confirm_application($1)", [kept]);
    await expect(confirm(sophie)).rejects.toThrow("INTERDIT");
    await move(marie.user, kept, "retenue");
    for (const user of [yanis, marie.user]) await expect(confirm(user)).rejects.toThrow("INTERDIT");
    expect(await confirm(sophie)).toEqual([other]);
    await expect(confirm(sophie)).rejects.toThrow("INTERDIT");
    const [mine] = await value<{ status: string }[]>(marie.user, "public.my_jobs()");
    expect(mine.status).toBe("pourvue");
  });
});

describe("vivier et blocage", () => {
  type Talent = { id: string; note: string; firstName: string; jobs: { id: string; invited: boolean }[] };
  const talents = (user: string) => value<Talent[]>(user, "public.my_talents()");
  const keep = async (note: string | null = "Très bien en terrasse") => {
    const first = await job(marie.user);
    const application = await apply(sophie, first);
    await as(marie.user, "select public.save_talent($1, $2)", [application, note]);
    return application;
  };

  it("on garde seulement quelqu'un qui a postulé chez soi, sans ses coordonnées", async () => {
    const application = await keep();
    await expect(as(rival.user, "select public.save_talent($1)", [application])).rejects.toThrow("INTERDIT");
    const list = await talents(marie.user);
    expect(list).toMatchObject([{ firstName: "Sophie", note: "Très bien en terrasse", jobs: [] }]);
    expect(JSON.stringify(list)).not.toMatch(/0600000000|sophie@/);
    for (const other of [rival.user, yanis, sophie]) {
      expect(await talents(other)).toEqual([]);
      expect(await count(other, "talent_pool")).toBe(0);
      await expect(as(other, "select public.update_talent($1, 'x')", [list[0].id])).rejects.toThrow("INTERDIT");
      await expect(as(other, "select public.remove_talent($1)", [list[0].id])).rejects.toThrow("INTERDIT");
    }
    // Le vivier survit au refus : c'est son intérêt.
    await move(marie.user, application, "refusee");
    expect(await talents(marie.user)).toHaveLength(1);
  });

  it("invite une fois par offre, et seulement à ses propres offres", async () => {
    await keep();
    const [{ id }] = await talents(marie.user);
    const next = await job(marie.user);
    await as(admin, "select public.review_establishment($1, true)", [rival.id]);
    const foreign = await job(rival.user);
    const invite = (user: string, target: string) => as(user, "select public.invite_talent($1, $2)", [id, target]);
    await expect(invite(rival.user, foreign)).rejects.toThrow("INTERDIT");
    await expect(invite(marie.user, foreign)).rejects.toThrow("INTERDIT");
    await invite(marie.user, next);
    await expect(invite(marie.user, next)).rejects.toThrow("DEJA_INVITE");
    expect((await talents(marie.user))[0].jobs).toMatchObject([{ id: next, invited: true }]);
    expect(await value<{ id: string }[]>(sophie, "public.my_invitations()")).toMatchObject([{ id: next }]);
    expect(await value(yanis, "public.my_invitations()")).toEqual([]);
    await apply(sophie, next);
    expect(await value(sophie, "public.my_invitations()")).toEqual([]);
  });

  it("le candidat sait qui le garde, lit la note et peut partir", async () => {
    await keep("Ponctuelle");
    const mine = () => value<{ pools: { name: string }[] }>(sophie, "public.my_notifications()");
    expect((await mine()).pools).toMatchObject([{ name: "Le Comptoir" }]);
    expect(JSON.stringify(await value(sophie, "public.export_my_data()"))).toContain("Ponctuelle");
    await as(yanis, "select public.leave_pool($1)", [marie.id]);
    expect(await talents(marie.user)).toHaveLength(1);
    await as(sophie, "select public.leave_pool($1)", [marie.id]);
    expect(await talents(marie.user)).toEqual([]);
  });

  it("un établissement bloqué ne voit plus rien du candidat, même après un refus", async () => {
    const application = await keep();
    const target = await job(marie.user);
    const refused = await apply(sophie, target);
    await move(marie.user, refused, "refusee");
    await as(sophie, "select public.block_establishment($1, true)", [marie.id]);
    for (const table of ["applications", "candidates", "candidate_private", "talent_pool", "blocked_establishments"]) {
      expect(await count(marie.user, table), table).toBe(0);
    }
    expect(await talents(marie.user)).toEqual([]);
    await expect(as(marie.user, "select public.save_talent($1)", [application])).rejects.toThrow("INTERDIT");
    await expect(apply(sophie, await job(marie.user))).rejects.toThrow("ETABLISSEMENT_BLOQUE");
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
