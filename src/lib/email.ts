import "server-only";
import type { LegalConfig, ServiceConfig } from "./config";
import { confirmationEmail } from "./email-modeles";
import type { Role } from "./preinscription";

export async function sendConfirmation(
  config: ServiceConfig,
  legal: LegalConfig,
  message: { to: string; role: Role; confirmUrl: string; unsubscribeUrl: string },
) {
  const content = confirmationEmail({ ...message, editor: legal.LEGAL_NAME });
  const response = await fetch(new URL("/v3/smtp/email", config.BREVO_API_URL), {
    method: "POST",
    headers: {
      "api-key": config.BREVO_API_KEY,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "Staffly", email: config.EMAIL_FROM },
      to: [{ email: message.to }],
      subject: content.subject,
      htmlContent: content.html,
      textContent: content.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Brevo a répondu ${response.status}`);
}
