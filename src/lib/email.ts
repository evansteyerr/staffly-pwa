import "server-only";
import type { ServiceConfig } from "./config";
import type { Email } from "./email-modeles";
import { NOM } from "./marque";

export async function sendEmail(config: ServiceConfig, to: string, content: Email) {
  const response = await fetch(new URL("/v3/smtp/email", config.BREVO_API_URL), {
    method: "POST",
    headers: {
      "api-key": config.BREVO_API_KEY,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: NOM, email: config.EMAIL_FROM },
      to: [{ email: to }],
      subject: content.subject,
      htmlContent: content.html,
      textContent: content.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    // La raison va dans le journal du serveur, sans adresse e-mail.
    const reason = (await response.text().catch(() => "")).replace(/[^\s"<>]+@[^\s"<>]+/g, "[e-mail]").slice(0, 300);
    throw new Error(`Brevo a répondu ${response.status} : ${reason}`);
  }
}
