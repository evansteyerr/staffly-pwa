/**
 * Remplace Supabase et Brevo en local, pour la démo et les tests. Jamais en production.
 * La base est une vraie PostgreSQL avec nos vraies migrations ; les e-mails ne partent pas,
 * ils se lisent sur http://localhost:4010/emails.
 */
import { createServer } from "node:http";
import { createDatabase } from "./base-test.mjs";

const PORT = Number(process.env.FAUX_PORT ?? 4010);
const KEY = "cle-locale-de-test";
const db = await createDatabase();
const emails = [];
let emailsDown = false;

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
      if (request.headers.apikey !== KEY) return send(401, { message: "Clé refusée" });
      const args = await read(request);
      const names = Object.keys(args);
      if (!names.every((name) => /^[a-z_]+$/.test(name))) return send(400, { message: "Argument" });
      const { rows, setof } = await db.transaction(async (tx) => {
        await tx.exec("set local role service_role");
        const list = names.map((name, index) => `${name} => $${index + 1}`).join(", ");
        const kind = await tx.query("select proretset from pg_proc where proname = $1", [rpc[1]]);
        const result = await tx.query(`select * from public.${rpc[1]}(${list})`, Object.values(args));
        return { rows: result.rows, setof: kind.rows[0]?.proretset };
      });
      return send(200, setof ? rows : Object.values(rows[0] ?? {})[0] ?? null);
    }
    if (url.pathname === "/v3/smtp/email" && request.method === "POST") {
      const message = await read(request);
      if (request.headers["api-key"] !== KEY) return send(401, { message: "Clé refusée" });
      if (emailsDown) return send(503, { message: "Panne simulée" });
      emails.push(message);
      const link = message.textContent.match(/https?:\S+\/confirmer\/\S+/)?.[0];
      console.log(`E-mail pour ${message.to[0].email} : ${link}`);
      return send(201, { messageId: String(emails.length) });
    }
    if (url.pathname === "/emails") return send(200, emails);
    // Réservé aux tests : lire la base et simuler une panne d'e-mail.
    if (url.pathname === "/test/inscriptions") {
      return send(200, (await db.query("select * from public.preregistrations")).rows);
    }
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
