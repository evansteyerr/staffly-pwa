import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Ecran } from "@/components/Navigation";
import { moment } from "@/lib/affichage";
import { callAsUser, currentContext, currentUser } from "@/lib/session";
import type { Conversation } from "@/lib/types";

export const metadata: Metadata = { title: "Messages", robots: { index: false } };

export default async function Page() {
  if (!(await currentUser())) redirect("/connexion?suite=/messages");
  const context = await currentContext();
  const conversations = context ? await callAsUser<Conversation[]>("my_conversations") : [];
  const candidate = context?.role !== "etablissement";
  return (
    <Ecran current="messages" title="Messages">
      {conversations.length === 0 && (
        <p className="text-muted">
          {candidate
            ? "Rien pour l’instant. Quand un établissement te contacte, la conversation s’ouvre ici."
            : "Rien pour l’instant. Contactez un candidat depuis votre annonce pour lui écrire."}
        </p>
      )}
      <ul className="-mx-4 -mt-5 divide-y divide-line border-b border-line empty:hidden">
        {conversations.map(({ id, job, firstName, lastBody, lastAt, unread }) => (
          <li key={id}>
            <Link href={`/messages/${id}`} className="block px-4 py-3.5 hover:bg-soft">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="truncate text-base">{candidate ? job?.establishment : firstName}</h2>
                <span className="flex-none text-sm text-muted">{moment(lastAt)}</span>
              </div>
              <p className="text-sm text-muted">{job?.skill}</p>
              <p className={`truncate ${unread ? "font-bold" : ""}`}>
                {unread > 0 && <><span className="mr-1.5 inline-block size-2.5 rounded-full bg-rouge" />{unread} à lire : </>}
                {lastBody ?? "Pas encore de message"}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </Ecran>
  );
}
