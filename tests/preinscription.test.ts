import { describe, expect, it } from "vitest";
import { confirmationEmail } from "@/lib/email-modeles";
import { createToken, fingerprint, readToken } from "@/lib/jeton";
import { cleanSource, parsePreinscription } from "@/lib/preinscription";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const candidat = {
  role: "candidat", email: " Yanis@Exemple.FR ", city: " Vannes ", trade: "salle", adult: "on", consent: "on",
};
const etablissement = {
  role: "etablissement", email: "marie@exemple.fr", city: "Vannes", establishmentName: "Chez Marie", consent: "on",
};

describe("validation", () => {
  it("accepte un candidat et nettoie ses réponses", () => {
    expect(parsePreinscription(form(candidat))).toMatchObject({
      ok: true, value: { email: "yanis@exemple.fr", city: "Vannes" },
    });
  });
  it("accepte un établissement", () => {
    expect(parsePreinscription(form(etablissement))).toMatchObject({ ok: true });
  });
  it.each([
    ["email", "pas-un-email"], ["city", ""], ["trade", "pilote"], ["adult", ""], ["consent", ""],
  ])("refuse un candidat dont %s vaut « %s »", (field, value) => {
    const result = parsePreinscription(form({ ...candidat, [field]: value }));
    expect(result.ok === false && Object.keys(result.errors)).toEqual([field]);
  });
  it("tutoie les candidats et vouvoie les établissements", () => {
    const a = parsePreinscription(form({ ...candidat, email: "x" }));
    const b = parsePreinscription(form({ ...etablissement, email: "x" }));
    expect(a.ok === false && a.errors.email).toMatch(/^Vérifie ton/);
    expect(b.ok === false && b.errors.email).toMatch(/^Vérifiez votre/);
  });
  it("refuse un rôle inventé", () => {
    expect(parsePreinscription(form({ ...candidat, role: "admin" })).ok).toBe(false);
  });
  it("ignore une source inattendue", () => {
    expect(cleanSource("affiche-port")).toBe("affiche-port");
    expect(cleanSource("<script>")).toBeNull();
    expect(cleanSource(["a", "b"])).toBeNull();
  });
});

describe("jetons des liens", () => {
  const secret = "un-secret-de-test-assez-long-pour-hmac";
  const id = "3f1c2b4a-0d5e-4f6a-8b7c-9d0e1f2a3b4c";
  const now = new Date("2027-01-10T12:00:00Z");
  const later = new Date("2027-01-17T12:00:00Z");

  it("se relit avant la date limite, plus après", () => {
    const token = createToken(secret, "confirmer", id, later);
    expect(readToken(secret, "confirmer", token, now)).toBe(id);
    expect(readToken(secret, "confirmer", token, new Date("2027-01-17T12:00:01Z"))).toBeNull();
  });
  it("refuse un jeton détourné, modifié ou signé par un autre", () => {
    const token = createToken(secret, "confirmer", id, later);
    const [, expiry, signature] = token.split(".");
    expect(readToken(secret, "desinscrire", token, now)).toBeNull();
    expect(readToken("autre-secret", "confirmer", token, now)).toBeNull();
    expect(readToken(secret, "confirmer", `${id}.0.${signature}`, now)).toBeNull();
    expect(readToken(secret, "confirmer", `${id.replace("3", "4")}.${expiry}.${signature}`, now)).toBeNull();
    expect(readToken(secret, "confirmer", "", now)).toBeNull();
  });
  it("l'empreinte ne contient pas l'adresse IP", () => {
    expect(fingerprint(secret, "ip", "203.0.113.7")).not.toContain("203.0.113.7");
  });
});

it("l'e-mail contient les deux liens et échappe le HTML", () => {
  const email = confirmationEmail({
    role: "candidat", confirmUrl: "https://s.fr/confirmer/a", unsubscribeUrl: "https://s.fr/desinscription/b",
    editor: "<b>Moi</b>",
  });
  for (const body of [email.html, email.text]) {
    expect(body).toContain("https://s.fr/confirmer/a");
    expect(body).toContain("https://s.fr/desinscription/b");
  }
  expect(email.html).not.toContain("<b>Moi");
});
