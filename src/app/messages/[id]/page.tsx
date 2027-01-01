import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Icone } from "@/components/Icones";
import { moment } from "@/lib/affichage";
import { callAsUser, currentUser } from "@/lib/session";
import type { Thread } from "@/lib/types";
import { Ecrire } from "./Ecrire";

export const metadata: Metadata = { title: "Conversation", robots: { index: false } };

export default async function Page({ params }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  if (!(await currentUser())) redirect(`/connexion?suite=/messages/${id}`);
  const thread = await callAsUser<Thread | null>("get_conversation", { p_application: id });
  if (!thread) notFound();
  const { job, isCandidate, messages, phone } = thread;
  const open = ["contactee", "entretien", "retenue"].includes(thread.status);
  return (
    <div data-plein className="mx-auto flex h-dvh max-w-2xl flex-col">
      <header className="flex items-center gap-1 bg-bleu px-2 py-1.5 text-white">
        <Link href="/messages" aria-label="Retour aux messages" className="inline-flex size-11 flex-none items-center justify-center">
          <Icone name="retour" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base">{isCandidate ? job?.establishment : thread.firstName}</h1>
          {job && (
            <Link href={isCandidate ? `/offres/${job.id}` : `/etablissement/offres/${job.id}`} className="block truncate text-sm underline">
              {job.skill}
            </Link>
          )}
        </div>
        {phone && open && <a href={`tel:${phone}`} className="inline-flex font-semibold underline min-h-11 items-center px-3">Appeler</a>}
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-4 py-4" tabIndex={0} role="region" aria-label="Messages échangés">
        <ol className="flex flex-col gap-2">
          {messages.length === 0 && (
            <li className="text-center text-muted">{isCandidate ? "L’établissement a ton numéro. Tu peux aussi écrire ici." : "Dites bonjour et proposez un horaire pour vous parler."}</li>
          )}
          {messages.map((message) => (
            <li key={message.id} className={`max-w-[80%] rounded-lg px-3 py-2 ${message.mine ? "self-end bg-bleu-clair" : "self-start bg-soft"}`}>
              <p className="break-words whitespace-pre-line">{message.body}</p>
              <p className="mt-0.5 text-xs text-muted"><span className="sr-only">{message.mine ? "Envoyé" : "Reçu"} </span>{moment(message.sentAt)}</p>
            </li>
          ))}
        </ol>
        </div>
      {open ? <Ecrire application={id} last={messages.at(-1)?.id ?? 0} /> : <p className="border-t border-line p-4 text-center text-muted">Conversation fermée.</p>}
      </main>
    </div>
  );
}
