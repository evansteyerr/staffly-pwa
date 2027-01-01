import type { Role } from "./preinscription";
import { NOM } from "./marque";
import type { ApplicationStatus } from "./types";

const COPY = {
  candidat: {
    subject: `Confirme ton inscription à ${NOM}`,
    title: "Plus qu’un clic",
    body: `Confirme ton e-mail et on te prévient dès l’ouverture de ${NOM} près de chez toi.`,
    button: "Confirmer mon e-mail",
    ignore: "Ce lien marche pendant 7 jours. Tu n’as rien demandé ? Ignore cet e-mail, ton adresse sera effacée.",
    unsubscribe: "Supprimer mon inscription",
  },
  etablissement: {
    subject: `Confirmez votre inscription à ${NOM}`,
    title: "Plus qu’un clic",
    body: `Confirmez votre e-mail et nous vous préviendrons dès l’ouverture de ${NOM} près de votre établissement.`,
    button: "Confirmer mon e-mail",
    ignore: "Ce lien marche pendant 7 jours. Vous n’avez rien demandé ? Ignorez cet e-mail, votre adresse sera effacée.",
    unsubscribe: "Supprimer mon inscription",
  },
} as const;

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

type Link = { label: string; url: string };
export type Email = { subject: string; text: string; html: string };

/** Mise en page commune. Chaque texte reçu est neutralisé ici : il peut venir d'un utilisateur. */
function layout(input: {
  subject: string;
  title: string;
  body: string;
  button?: Link;
  note?: string;
  editor: string;
  footer?: Link;
}): Email {
  const { subject, title, body, button, note, editor, footer } = input;
  const signature = `${NOM}, édité par ${editor}`;
  const text = [title, body, button && `${button.label} : ${button.url}`, note, footer && `${footer.label} : ${footer.url}`, signature];
  return {
    subject: subject.replace(/\s+/g, " "),
    text: `${text.filter(Boolean).join("\n\n")}\n`,
    html: `<!doctype html><html lang="fr"><body style="margin:0;background:#f1f3f8;font-family:Figtree,Arial,sans-serif;color:#131a2e">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="font-size:22px;font-weight:bold;color:#14307a;margin:0 0 20px">${NOM}</p>
<div style="background:#ffffff;border-radius:8px;padding:28px 24px">
<h1 style="font-size:26px;margin:0 0 12px">${escape(title)}</h1>
<p style="font-size:16px;line-height:1.5;margin:0">${escape(body)}</p>
${button ? `<a href="${escape(button.url)}" style="display:inline-block;background:#ffc82e;color:#14307a;font-weight:bold;font-size:16px;text-decoration:none;padding:15px 22px;border-radius:8px;margin:24px 0 0">${escape(button.label)}</a>` : ""}
${note ? `<p style="font-size:14px;line-height:1.5;color:#59617a;margin:24px 0 0">${escape(note)}</p>` : ""}
</div>
<p style="font-size:13px;color:#59617a;margin:20px 0 0">${escape(signature)}.${footer ? ` <a href="${escape(footer.url)}" style="color:#14307a">${escape(footer.label)}</a>` : ""}</p>
</div></body></html>`,
  };
}

export function confirmationEmail(input: {
  role: Role;
  confirmUrl: string;
  unsubscribeUrl: string;
  editor: string;
}) {
  const copy = COPY[input.role];
  return layout({
    ...copy,
    button: { label: copy.button, url: input.confirmUrl },
    note: copy.ignore,
    editor: input.editor,
    footer: { label: copy.unsubscribe, url: input.unsubscribeUrl },
  });
}

// À la connexion, on ne sait pas encore si c'est un candidat ou un établissement : ton neutre.
export const loginEmail = (input: { url: string; editor: string }) =>
  layout({
    subject: `Lien de connexion à ${NOM}`,
    title: "Lien de connexion",
    body: "Ce bouton ouvre le compte, sans mot de passe.",
    button: { label: "Me connecter", url: input.url },
    note: "Ce lien marche une seule fois, pendant une heure. Sans demande de votre part, il suffit d’ignorer cet e-mail.",
    editor: input.editor,
  });

export const newApplicationEmail = (input: { firstName: string; skill: string; url: string; editor: string }) =>
  layout({
    subject: `${input.firstName} postule : ${input.skill}`,
    title: `${input.firstName} a postulé`,
    body: `Nouvelle candidature pour votre offre « ${input.skill} ». Répondez vite : un bon candidat postule ailleurs aussi.`,
    button: { label: "Voir la candidature", url: input.url },
    editor: input.editor,
  });

/** E-mail au candidat quand sa candidature avance. Null si ce changement ne mérite pas d'e-mail. */
export function statusEmail(input: {
  status: ApplicationStatus;
  firstName: string;
  skill: string;
  establishment: string;
  url: string;
  editor: string;
}): Email | null {
  const { firstName, skill, establishment, editor } = input;
  const copy: Partial<Record<ApplicationStatus, [subject: string, title: string, body: string]>> = {
    contactee: [
      `${establishment} veut te parler`,
      `Bonne nouvelle, ${firstName}`,
      `${establishment} est intéressé par ta candidature « ${skill} » et voit maintenant ton e-mail et ton téléphone. Garde ton téléphone à portée de main.`,
    ],
    entretien: [
      `${establishment} te propose un entretien`,
      `Un entretien, ${firstName}`,
      `${establishment} veut te rencontrer pour le poste « ${skill} ». Le jour et l’heure se fixent directement entre vous.`,
    ],
    retenue: [
      `${establishment} a retenu ta candidature`,
      `C’est oui, ${firstName}`,
      `${establishment} te retient pour « ${skill} ». Avant de commencer, demande ton contrat écrit : c’est l’établissement qui t’embauche et te déclare.`,
    ],
    refusee: [
      `Ta candidature chez ${establishment}`,
      `Pas cette fois, ${firstName}`,
      `${establishment} n’a pas retenu ta candidature « ${skill} ». Merci d’avoir postulé. D’autres offres t’attendent.`,
    ],
  };
  const found = copy[input.status];
  if (!found) return null;
  const [subject, title, body] = found;
  return layout({ subject, title, body, button: { label: "Voir mes candidatures", url: input.url }, editor });
}

export const newMessageEmail = (input: { from: string; skill: string; toCandidate: boolean; url: string; editor: string }) =>
  layout({
    subject: `Message de ${input.from}`,
    title: `${input.from} ${input.toCandidate ? "t’a" : "vous a"} écrit`,
    body: `À propos de : ${input.skill}.`,
    button: { label: "Lire et répondre", url: input.url },
    editor: input.editor,
  });

export const reviewEmail = (input: { name: string; approved: boolean; url: string; contact: string; editor: string }) =>
  input.approved
    ? layout({
        subject: `${input.name} est validé`,
        title: "Votre établissement est validé",
        body: `${input.name} peut maintenant publier des offres. Un brouillon déjà prêt ? Il ne reste qu’à le publier.`,
        button: { label: "Publier une offre", url: input.url },
        editor: input.editor,
      })
    : layout({
        subject: `Inscription de ${input.name}`,
        title: "Nous n’avons pas pu valider votre établissement",
        body: `Les informations de ${input.name} n’ont pas pu être vérifiées. Si c’est une erreur, écrivez-nous à ${input.contact}.`,
        editor: input.editor,
      });

export const toReviewEmail = (input: { name: string; url: string; editor: string }) =>
  layout({
    subject: `À valider : ${input.name}`,
    title: "Un établissement attend votre validation",
    body: `${input.name} vient de s’inscrire.`,
    button: { label: "Ouvrir les validations", url: input.url },
    editor: input.editor,
  });
