/**
 * Remplace Supabase et Brevo en local, pour la démo et les tests. Jamais en production.
 * La base est une vraie PostgreSQL avec nos vraies migrations ; les e-mails ne partent pas,
 * ils se lisent sur http://localhost:4010/emails.
 */
import { createServer } from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { createDatabase } from "./base-test.mjs";
import { addExamples } from "./exemples.mjs";

const PORT = Number(process.env.FAUX_PORT ?? 4010);
const KEY = "cle-locale-de-test";
const PUBLIC_KEY = "cle-publique-de-test";
const db = await createDatabase();
if (process.env.DEMO) await addExamples(db);
// Les tests passent à toute heure : ici, il fait toujours jour.
await db.exec("create or replace function private.is_night() returns boolean language sql stable set search_path = '' as 'select false'");
const emails = [];
const pushes = [];
let emailsDown = false;

const loginTokens = new Map(); // jeton de connexion -> compte
const refreshTokens = new Map();
const photos = new Map();

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function session(user) {
  const expires_at = Math.floor(Date.now() / 1000) + 3600;
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, email: user.email, role: "authenticated", exp: expires_at })}`;
  const access_token = `${body}.${createHmac("sha256", KEY).update(body).digest("base64url")}`;
  const refresh_token = randomUUID();
  refreshTokens.set(refresh_token, user);
  return { access_token, refresh_token, token_type: "bearer", expires_in: 3600, expires_at, user };
}
/** Compte désigné par le jeton d'accès, ou null si la signature est fausse. */
function bearer(request) {
  const [head, body, signature] = (request.headers.authorization ?? "").replace("Bearer ", "").split(".");
  if (!signature || createHmac("sha256", KEY).update(`${head}.${body}`).digest("base64url") !== signature) return null;
  return JSON.parse(Buffer.from(body, "base64url"));
}
const account = async (id) => {
  const { rows } = await db.query("select id, email, created_at from auth.users where id = $1", [id]);
  return rows[0] && { ...rows[0], aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} };
};

/** Comptes de Supabase, réduits à ce que le site utilise. */
async function auth(path, request, send) {
  if (path === "/admin/generate_link") {
    if (request.headers.apikey !== KEY) return send(401, { message: "Clé refusée" });
    const { email } = await read(request);
    const known = await db.query("select id from auth.users where email = $1", [email]);
    const id = known.rows[0]?.id
      ?? (await db.query("insert into auth.users (email) values ($1) returning id", [email])).rows[0].id;
    const hashed_token = randomUUID();
    loginTokens.set(hashed_token, id);
    return send(200, {
      ...(await account(id)), hashed_token, action_link: "", email_otp: "", redirect_to: "",
      verification_type: known.rows[0] ? "magiclink" : "signup",
    });
  }
  if (path === "/verify") {
    const { token_hash } = await read(request);
    const id = loginTokens.get(token_hash);
    loginTokens.delete(token_hash); // un lien ne sert qu'une fois
    if (!id) return send(403, { code: 403, error_code: "otp_expired", msg: "Email link is invalid or has expired" });
    return send(200, session(await account(id)));
  }
  if (path === "/token") {
    const { refresh_token } = await read(request);
    const user = refreshTokens.get(refresh_token);
    return user ? send(200, session(user)) : send(400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
  }
  const claims = bearer(request);
  const user = claims && (await account(claims.sub));
  if (!user) return send(403, { error_code: "user_not_found", msg: "Compte inconnu" });
  if (path === "/user") return send(200, user);
  if (path === "/logout") return send(204);
  return send(404, { msg: "Inconnu" });
}

const read = async (request) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body ? JSON.parse(body) : {};
};

createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  const send = (status, value) => {
    response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
    response.end(value === undefined ? "" : JSON.stringify(value));
  };
  try {
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
    if (rpc && request.method === "POST") {
      const { apikey } = request.headers;
      if (apikey !== KEY && apikey !== PUBLIC_KEY) return send(401, { message: "Clé refusée" });
      const claims = bearer(request);
      const role = apikey === KEY ? "service_role" : claims ? "authenticated" : "anon";
      const args = await read(request);
      const names = Object.keys(args);
      if (!names.every((name) => /^[a-z0-9_]+$/.test(name))) return send(400, { message: "Argument" });
      const { rows, setof } = await db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true)", [claims ? JSON.stringify(claims) : ""]);
        const list = names.map((name, index) => `${name} => $${index + 1}`).join(", ");
        const kind = await tx.query("select proretset from pg_proc where proname = $1", [rpc[1]]);
        await tx.exec(`set local role ${role}`);
        const result = await tx.query(`select * from public.${rpc[1]}(${list})`, Object.values(args));
        return { rows: result.rows, setof: kind.rows[0]?.proretset };
      });
      return send(200, setof ? rows : Object.values(rows[0] ?? {})[0] ?? null);
    }
    if (url.pathname.startsWith("/auth/v1/")) return await auth(url.pathname.slice(8), request, send);
    if (url.pathname.startsWith("/storage/v1/object/")) {
      const path = url.pathname.slice(19);
      if (request.method === "GET" && photos.has(path.replace("public/photos/", ""))) {
        response.writeHead(200, { "content-type": "image/jpeg" });
        return response.end(photos.get(path.replace("public/photos/", "")));
      }
      if (request.headers.apikey !== KEY) return send(403, { message: "Interdit" });
      if (request.method === "POST") {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        photos.set(path.replace("photos/", ""), Buffer.concat(chunks));
        return send(200, { Key: path, Id: randomUUID() });
      }
      if (request.method === "DELETE") {
        for (const name of (await read(request)).prefixes) photos.delete(name);
        return send(200, []);
      }
      return send(404, { message: "Inconnu" });
    }
    // Annuaire des entreprises et recherche de lieux : quelques réponses fixes.
    if (url.pathname === "/annuaire/search") {
      const siret = url.searchParams.get("q");
      return send(200, { results: [{ nom_complet: "ENTREPRISE D'EXEMPLE", matching_etablissements: [
        { siret, etat_administratif: "A", libelle_commune: "LYON", activite_principale: "56.10A" }] }] });
    }
    if (url.pathname === "/geocodage/search") {
      const query = url.searchParams.get("q").toLowerCase();
      const postcode = url.searchParams.get("postcode");
      const places = [["lille", 3.06, 50.63, "Lille", "59"], ["lyon", 4.83, 45.76, "Lyon", "69"]];
      const found = places.find(([name, , , , department]) =>
        (query.includes(name) || query === postcode) && (!postcode || postcode.startsWith(department)));
      return send(200, { features: found ? [{ geometry: { coordinates: [found[1], found[2]] }, properties: { score: 0.95, city: found[3] } }] : [] });
    }
    if (url.pathname === "/v3/smtp/email" && request.method === "POST") {
      const message = await read(request);
      if (request.headers["api-key"] !== KEY) return send(401, { message: "Clé refusée" });
      if (emailsDown) return send(503, { message: "Panne simulée" });
      emails.push(message);
      const link = message.textContent.match(/https?:\S+/)?.[0];
      console.log(`E-mail pour ${message.to[0].email} : ${link}`);
      return send(201, { messageId: String(emails.length) });
    }
    // Service de notification : garde le message chiffré, ou répond que l'appareil n'existe plus.
    if (url.pathname.startsWith("/push/")) {
      if (request.method === "GET") return send(200, pushes);
      if (url.pathname === "/push/mort") return send(410, {});
      if (!/^vapid t=\S+, ?k=\S+$/.test(request.headers.authorization ?? "")) return send(403, {});
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      pushes.push({ to: url.pathname, urgency: request.headers.urgency, body: Buffer.concat(chunks).toString("base64") });
      return send(201, {});
    }
    if (url.pathname === "/emails") return send(200, emails);
    // Réservé aux tests : lire la base et simuler une panne d'e-mail.
    if (url.pathname === "/test/inscriptions") {
      return send(200, (await db.query("select * from public.preregistrations")).rows);
    }
    if (url.pathname === "/test/admin") {
      await db.query("insert into public.admins select id from auth.users where email = $1", [url.searchParams.get("email")]);
      return send(200, {});
    }
    if (url.pathname === "/test/decaler") {
      // Change le jour de la dernière offre publiée, sans attendre demain.
      await db.query(`update public.jobs set starts_on = starts_on + $1::int, ends_on = ends_on + $1::int
        where id = (select id from public.jobs order by created_at desc limit 1)`, [Number(url.searchParams.get("jours"))]);
      return send(200, {});
    }
    if (url.pathname === "/test/photos") return send(200, [...photos.keys()]);
    if (url.pathname === "/test/panne") {
      emailsDown = url.searchParams.get("active") === "1";
      return send(200, { emailsDown });
    }
    if (url.pathname === "/test/vieillir") {
      await db.exec("update public.preregistrations set created_at = now() - interval '8 days'");
      return send(200, {});
    }
    send(404, { message: "Inconnu" });
  } catch (error) {
    send(400, { message: error.message });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Faux services prêts sur http://localhost:${PORT}`));
