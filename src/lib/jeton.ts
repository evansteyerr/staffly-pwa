import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Jetons signés placés dans les liens des e-mails.
 * La signature prouve que Staffly a fabriqué le lien : rien à stocker en base,
 * et un lien de confirmation ne peut pas servir à une désinscription.
 */
export type Usage = "confirmer" | "desinscrire" | "alertes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function sign(secret: string, payload: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createToken(secret: string, usage: Usage, id: string, expiresAt?: Date) {
  const expiry = expiresAt ? Math.floor(expiresAt.getTime() / 1000).toString(36) : "0";
  return `${id}.${expiry}.${sign(secret, `${usage}.${id}.${expiry}`)}`;
}

/** Renvoie l'identifiant si le jeton est authentique et encore valable, sinon null. */
export function readToken(secret: string, usage: Usage, token: string, now = new Date()) {
  const [id, expiry, signature, ...rest] = token.split(".");
  if (!id || !expiry || !signature || rest.length > 0 || !UUID.test(id)) return null;

  const expected = Buffer.from(sign(secret, `${usage}.${id}.${expiry}`));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  if (expiry !== "0" && parseInt(expiry, 36) * 1000 < now.getTime()) return null;
  return id;
}

/** Empreinte non réversible sans le secret, pour compter les essais sans stocker l'IP. */
export function fingerprint(secret: string, kind: string, value: string) {
  return `${kind}:${sign(secret, `empreinte.${kind}.${value}`)}`;
}
