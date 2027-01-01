import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createDatabase } from "../../scripts/base-test.mjs";

let db: PGlite;
beforeAll(async () => {
  db = await createDatabase();
});
beforeEach(async () => {
  await db.exec("truncate public.preregistrations, public.rate_limits");
});

const ADD = `select * from public.preregister('candidat', 'yanis@exemple.fr', $1, 'v1', 'salle', null, true, 'affiche')`;
type Row = { id: string; already_confirmed: boolean };

async function as<T>(role: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

describe("sécurité : un visiteur ou un compte connecté n'accède à rien", () => {
  const forbidden = [
    "select * from public.preregistrations",
    "insert into public.preregistrations (role, email, city, consent_version) values ('etablissement', 'a@b.fr', 'Vannes', 'v1')",
    "update public.preregistrations set city = 'x'",
    "delete from public.preregistrations",
    "select * from public.rate_limits",
    "select * from public.preregistration_stats",
    "select * from public.preregister('candidat', 'a@b.fr', 'Vannes', 'v1', 'salle', null, true, null)",
    "select public.confirm_preregistration(gen_random_uuid())",
    "select public.delete_preregistration(gen_random_uuid())",
    "select public.purge_expired()",
    "select public.hit_rate_limit('x', 1, 60)",
  ];
  for (const role of ["anon", "authenticated"]) {
    it.each(forbidden)(`${role} : %s`, async (sql) => {
      await expect(as(role, sql)).rejects.toThrow(/permission denied/);
    });
  }

  it("RLS est active sur toutes les tables du schéma public", async () => {
    const { rows } = await db.query(
      `select relname from pg_class where relnamespace = 'public'::regnamespace
       and relkind = 'r' and not relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it("même si un droit était donné par erreur, RLS cacherait les lignes", async () => {
    await as("service_role", ADD, ["Vannes"]);
    await db.exec("grant select on public.preregistrations to anon");
    try {
      expect(await as("anon", "select * from public.preregistrations")).toEqual([]);
    } finally {
      await db.exec("revoke select on public.preregistrations from anon");
    }
  });
});

describe("inscription", () => {
  it("se crée, se corrige avant confirmation, puis ne bouge plus", async () => {
    const [first] = await as<Row>("service_role", ADD, ["Vannes"]);
    expect(first.already_confirmed).toBe(false);

    const [second] = await as<Row>("service_role", ADD, ["Auray"]);
    expect(second.id).toBe(first.id);

    const confirm = `select public.confirm_preregistration('${first.id}') as role`;
    expect(await as("service_role", confirm)).toEqual([{ role: "candidat" }]);
    expect(await as("service_role", confirm)).toEqual([{ role: "candidat" }]);

    const [third] = await as<Row>("service_role", ADD, ["Lorient"]);
    expect(third).toEqual({ id: first.id, already_confirmed: true });
    expect((await db.query("select city from public.preregistrations")).rows).toEqual([
      { city: "Auray" },
    ]);
  });

  it("refuse un candidat sans attestation de majorité, et un établissement sans nom", async () => {
    await expect(
      db.query("select * from public.preregister('candidat', 'a@b.fr', 'Vannes', 'v1', 'salle', null, false, null)"),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query("select * from public.preregister('etablissement', 'a@b.fr', 'Vannes', 'v1')"),
    ).rejects.toThrow(/check constraint/);
  });

  it("la suppression efface vraiment la ligne", async () => {
    const [{ id }] = await as<Row>("service_role", ADD, ["Vannes"]);
    await as("service_role", `select public.delete_preregistration('${id}')`);
    expect((await db.query("select * from public.preregistrations")).rows).toEqual([]);
    expect(await as("service_role", `select public.confirm_preregistration('${id}') as role`)).toEqual([
      { role: null },
    ]);
  });
});

it("la purge efface les non confirmées de plus de 7 jours, et seulement elles", async () => {
  await db.exec(`
    insert into public.preregistrations (role, email, city, trade, is_adult, consent_version, created_at, confirmed_at) values
      ('candidat', 'vieux@exemple.fr', 'Vannes', 'bar', true, 'v1', now() - interval '8 days', null),
      ('candidat', 'recent@exemple.fr', 'Vannes', 'bar', true, 'v1', now() - interval '6 days', null),
      ('candidat', 'confirme@exemple.fr', 'Vannes', 'bar', true, 'v1', now() - interval '90 days', now())`);
  expect(await as("service_role", "select public.purge_expired() as deleted")).toEqual([{ deleted: 1 }]);
  const { rows } = await db.query("select email from public.preregistrations order by email");
  expect(rows).toEqual([{ email: "confirme@exemple.fr" }, { email: "recent@exemple.fr" }]);
});

it("la limite bloque après le maximum, séparément pour chaque clé", async () => {
  const hit = async (key: string) =>
    (await as<{ ok: boolean }>("service_role", "select public.hit_rate_limit($1, 2, 86400) as ok", [key]))[0].ok;
  expect([await hit("a"), await hit("a"), await hit("a"), await hit("b")]).toEqual([true, true, false, true]);
});
