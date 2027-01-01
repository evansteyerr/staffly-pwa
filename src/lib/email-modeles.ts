import type { Role } from "./preinscription";
import { NOM } from "./marque";
import { distance, hours, pay, period, soon } from "./affichage";
import type { AlertJob, ApplicationStatus, Job } from "./types";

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
  list?: (Link & { lines: string[] })[];
  button?: Link;
  note?: string;
  editor: string;
  footer?: Link;
}): Email {
  const { subject, title, body, list = [], button, note, editor, footer } = input;
  const signature = `${NOM}, édité par ${editor}`;
  const text = [title, body, ...list.map((item) => [item.label, ...item.lines, item.url].join("\n")), button && `${button.label} : ${button.url}`, note, footer && `${footer.label} : ${footer.url}`, signature];
  return {
    subject: subject.replace(/\s+/g, " "),
    text: `${text.filter(Boolean).join("\n\n")}\n`,
    html: `<!doctype html><html lang="fr"><body style="margin:0;background:#f1f3f8;font-family:Figtree,Arial,sans-serif;color:#131a2e">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="font-size:22px;font-weight:bold;color:#14307a;margin:0 0 20px">${NOM}</p>
<div style="background:#ffffff;border-radius:8px;padding:28px 24px">
<h1 style="font-size:26px;margin:0 0 12px">${escape(title)}</h1>
<p style="font-size:16px;line-height:1.5;margin:0">${escape(body)}</p>
${list.map((item) => `<div style="border-top:1px solid #d5dae6;margin:18px 0 0;padding:16px 0 0;font-size:16px;line-height:1.5"><a href="${escape(item.url)}" style="color:#14307a;font-size:18px;font-weight:bold">${escape(item.label)}</a>${item.lines.map((line) => `<br>${escape(line)}`).join("")}</div>`).join("")}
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
  urgent?: boolean;
  contract?: Job["contract"];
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
      `${establishment} te retient pour « ${skill} ». ${input.urgent ? "C’est urgent : confirme ta venue dans tes candidatures. " : input.contract === "extra" ? "Confirme ta venue dans tes candidatures. " : ""}Avant de commencer, demande ton contrat écrit : c’est l’établissement qui t’embauche et te déclare.`,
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

/** « Proposé parce que… » : seulement des faits que la personne a donnés elle-même. */
export const reasons = (job: Pick<AlertJob, "free" | "distance" | "city">) =>
  ["c’est ton métier", job.free && "tu es libre ce jour-là", job.distance == null ? `c’est à ${job.city}` : `c’est ${distance(job.distance)}`]
    .filter(Boolean).join(", ");

export function alertEmail(input: { firstName: string; jobs: AlertJob[]; site: string; stopUrl: string; editor: string }) {
  const { firstName, jobs, site, stopUrl, editor } = input;
  const [job] = jobs;
  const alone = jobs.length === 1;
  const urgent = alone && job.urgent;
  return layout({
    subject: urgent ? `Urgent, ${soon(job.startsOn)} : ${job.skill}, ${pay(job)}`
      : alone ? `${job.skill} à ${job.city}, ${pay(job)}` : `${jobs.length} offres pour toi`,
    title: urgent ? `On a besoin de toi, ${firstName}` : alone ? `Une offre pour toi, ${firstName}` : `${jobs.length} offres pour toi, ${firstName}`,
    body: urgent ? "L’établissement choisit parmi ceux qui postulent. Réponds vite si ça te va." : "Arrivées ces derniers jours, près de chez toi.",
    list: jobs.map((item) => ({
      label: `${item.urgent ? "Urgent : " : ""}${item.skill}`,
      url: `${site}/offres/${item.id}`,
      lines: [
        `${item.establishment}, ${item.city}`, `${period(item)}, ${hours(item).toLowerCase()}`, pay(item),
        `Proposé parce que ${reasons(item)}.`,
      ],
    })),
    button: alone ? { label: "Voir l’offre", url: `${site}/offres/${job.id}` } : { label: "Voir toutes les offres", url: `${site}/offres` },
    editor,
    footer: { label: "Ne plus recevoir d’alertes", url: stopUrl },
  });
}

export const invitationEmail = (input: { firstName: string; skill: string; establishment: string; url: string; editor: string }) =>
  layout({
    subject: `${input.establishment} pense à toi : ${input.skill}`,
    title: `${input.establishment} pense à toi, ${input.firstName}`,
    body: `Tu as déjà postulé chez eux. Ils te proposent une nouvelle offre : ${input.skill}. Tu es libre de dire non.`,
    button: { label: "Voir l’offre", url: input.url },
    editor: input.editor,
  });

export const confirmedEmail = (input: { firstName: string; skill: string; urgent: boolean; url: string; editor: string }) =>
  layout({
    subject: `${input.firstName} confirme : ${input.skill}`,
    title: `${input.firstName} confirme sa venue`,
    body: `${input.urgent ? `Votre offre « ${input.skill} » est fermée et les autres candidats ont reçu une réponse.` : `Pour « ${input.skill} ». Votre offre reste en ligne tant que vous ne la fermez pas.`} Il reste à faire le contrat et la déclaration d’embauche (DPAE) avant le début du travail.`,
    button: { label: "Voir ses coordonnées", url: input.url },
    editor: input.editor,
  });

/** Part toujours, même si les autres e-mails sont coupés : quelqu'un compte sur cette mission. */
export function cancelledEmail(input: {
  firstName: string; establishment: string; skill: string; contract: Job["contract"]; startsOn: string; endsOn: string | null;
  reason: string; byCandidate: boolean; url: string; editor: string;
}) {
  const { firstName, establishment, skill, reason, byCandidate, url, editor } = input;
  const when = period(input);
  return layout(byCandidate
    ? {
        subject: `${firstName} ne vient plus : ${skill}, ${soon(input.startsOn)}`,
        title: `${firstName} ne peut plus venir`,
        body: `${skill}. ${when}. Raison donnée : ${reason}. Vous pouvez republier l’offre en changeant seulement la date, ou choisir un autre candidat si elle est encore en ligne.`,
        button: { label: "Voir l’offre", url }, editor,
      }
    : {
        subject: `Mission annulée : ${establishment}, ${soon(input.startsOn)}`,
        title: `${establishment} annule la mission`,
        body: `${skill}. ${when}. Raison donnée : ${reason}. Ne te déplace pas pour rien : en cas de doute, écris à l’établissement. Si tu as déjà signé un contrat, il te protège toujours.`,
        button: { label: "Voir la mission", url }, editor,
      });
}

type MissionMail = {
  firstName: string; establishment: string; skill: string; contract: Job["contract"]; startsOn: string; endsOn: string | null;
  url: string; editor: string;
};
/** Heures, absences, désaccords et rappels. Partent toujours, comme une annulation. */
export function missionEmail(kind: keyof typeof MISSION, mail: MissionMail) {
  const { subject, title, body, label } = MISSION[kind](mail);
  return layout({ subject, title, body: `${mail.skill}. ${period(mail)}. ${body}`, button: { label, url: mail.url }, editor: mail.editor });
}
type Copy = (mail: MissionMail) => { subject: string; title: string; body: string; label: string };
const MISSION = {
  veille: ({ establishment, skill }) => ({
    subject: `Demain : ${skill}, ${establishment}`, title: "C’est demain",
    body: `${establishment} compte sur toi. L’adresse et les horaires sont dans ta mission. Un empêchement ? Dis-le maintenant.`,
    label: "Voir ma mission",
  }),
  heures: ({ firstName }) => ({
    subject: `Les heures de ${firstName} attendent votre réponse`, title: `Validez les heures de ${firstName}`,
    body: "Un service est fini depuis plus de 2 jours. Validez les heures, ou corrigez-les. Sans réponse, elles restent notées « pas encore validées ».",
    label: "Voir les heures",
  }),
  correction: ({ establishment }) => ({
    subject: `${establishment} attend ta réponse sur tes heures`, title: "Tes heures ont été corrigées",
    body: `${establishment} a proposé d’autres heures que ton pointage. Dis si tu es d’accord. Sans réponse, rien n’est accepté à ta place.`,
    label: "Voir la correction",
  }),
  corrigees: ({ establishment }) => ({
    subject: `${establishment} a corrigé tes heures`, title: "Tes heures ont été corrigées",
    body: `${establishment} propose d’autres heures que ton pointage, et dit pourquoi. Tu peux accepter ou dire non.`,
    label: "Voir la correction",
  }),
  refusees: ({ firstName }) => ({
    subject: `${firstName} n’est pas d’accord avec vos heures`, title: `${firstName} n’est pas d’accord`,
    body: "Lisez sa réponse, puis validez son pointage ou proposez une autre correction. Le plus simple est souvent de s’appeler.",
    label: "Lire sa réponse",
  }),
  absence: ({ establishment }) => ({
    subject: `${establishment} signale ton absence`, title: "Une absence est signalée",
    body: `${establishment} a signalé ton absence au travail. C’est faux ? Écris tes heures ou réponds depuis ta mission. Rien n’est affiché sur ton profil.`,
    label: "Répondre",
  }),
  contesteeParExtra: ({ firstName }) => ({
    subject: `${firstName} n’est pas d’accord`, title: `${firstName} n’est pas d’accord`,
    body: "Cette personne conteste ce que vous avez indiqué. Lisez sa réponse. Nous lisons les deux versions.",
    label: "Lire sa réponse",
  }),
  contesteeParEtablissement: ({ establishment }) => ({
    subject: `${establishment} conteste ton annulation`, title: "Ton annulation est contestée",
    body: `${establishment} n’est pas d’accord et dit pourquoi. Nous lisons les deux versions. Rien n’est affiché sur ton profil.`,
    label: "Lire le message",
  }),
  // Pour nous.
  litige: ({ firstName, establishment }) => ({
    subject: `Désaccord à lire : ${firstName}, ${establishment}`, title: "Un désaccord est ouvert",
    body: `${firstName} et ${establishment} ne sont pas d’accord. Les deux versions sont dans la page admin.`,
    label: "Lire les deux versions",
  }),
} satisfies Record<string, Copy>;
