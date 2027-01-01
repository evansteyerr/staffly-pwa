import type { Role } from "./preinscription";

const COPY = {
  candidat: {
    subject: "Confirme ton inscription à Staffly",
    title: "Plus qu’un clic",
    body: "Confirme ton e-mail et on te prévient dès l’ouverture de Staffly près de chez toi.",
    button: "Confirmer mon e-mail",
    ignore: "Ce lien marche pendant 7 jours. Tu n’as rien demandé ? Ignore cet e-mail, ton adresse sera effacée.",
    unsubscribe: "Supprimer mon inscription",
  },
  etablissement: {
    subject: "Confirmez votre inscription à Staffly",
    title: "Plus qu’un clic",
    body: "Confirmez votre e-mail et nous vous préviendrons dès l’ouverture de Staffly près de votre établissement.",
    button: "Confirmer mon e-mail",
    ignore: "Ce lien marche pendant 7 jours. Vous n’avez rien demandé ? Ignorez cet e-mail, votre adresse sera effacée.",
    unsubscribe: "Supprimer mon inscription",
  },
} as const;

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function confirmationEmail(input: {
  role: Role;
  confirmUrl: string;
  unsubscribeUrl: string;
  editor: string;
}) {
  const copy = COPY[input.role];
  const confirmUrl = escape(input.confirmUrl);
  const unsubscribeUrl = escape(input.unsubscribeUrl);
  return {
    subject: copy.subject,
    text: `${copy.title}\n\n${copy.body}\n\n${copy.button} : ${input.confirmUrl}\n\n${copy.ignore}\n\n${copy.unsubscribe} : ${input.unsubscribeUrl}\n\nStaffly, édité par ${input.editor}\n`,
    html: `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f0f7;font-family:Arial,sans-serif;color:#2a1230">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="font-size:22px;font-weight:bold;color:#4a1d54;margin:0 0 20px">Staffly</p>
<div style="background:#ffffff;border-radius:16px;padding:28px 24px">
<h1 style="font-size:26px;margin:0 0 12px">${copy.title}</h1>
<p style="font-size:16px;line-height:1.5;margin:0 0 24px">${copy.body}</p>
<a href="${confirmUrl}" style="display:inline-block;background:#4a1d54;color:#ffffff;font-weight:bold;font-size:16px;text-decoration:none;padding:15px 22px;border-radius:12px">${copy.button}</a>
<p style="font-size:14px;line-height:1.5;color:#6a5870;margin:24px 0 0">${copy.ignore}</p>
</div>
<p style="font-size:13px;color:#6a5870;margin:20px 0 0">Staffly, édité par ${escape(input.editor)}. <a href="${unsubscribeUrl}" style="color:#4a1d54">${copy.unsubscribe}</a></p>
</div></body></html>`,
  };
}
