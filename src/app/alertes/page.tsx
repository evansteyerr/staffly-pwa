import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { blockEstablishment, leavePool } from "@/app/actions-alertes";
import { BoutonAction } from "@/components/BoutonAction";
import { Ecran } from "@/components/Navigation";
import { getPush } from "@/lib/config";
import { callAsUser, currentContext, currentUser } from "@/lib/session";
import type { NotificationSettings } from "@/lib/types";
import { Appareil } from "./Appareil";
import { Reglages } from "./Reglages";

export const metadata: Metadata = { title: "Alertes", robots: { index: false } };

export default async function Page() {
  if (!(await currentUser())) redirect("/connexion?suite=/alertes");
  const context = await currentContext();
  if (!context) redirect("/bienvenue");
  const candidate = context.role === "candidat";
  const settings = await callAsUser<NotificationSettings>("my_notifications");
  const keys = getPush();
  return (
    <Ecran
      current="profil" back={candidate ? ["/profil", "Profil"] : ["/compte", "Compte"]} title={candidate ? "Mes alertes" : "Alertes"}
      intro={candidate ? "Tu choisis ce qu’on t’envoie." : "Vous choisissez ce que nous vous envoyons."}
    >
      <Reglages settings={settings} candidate={candidate} city={context.candidate?.city ?? null} />
      {keys && <Appareil publicKey={keys.publicKey} candidate={candidate} />}
      {candidate && (
        <>
          <p className="mt-8">
            Pour les extras, on regarde aussi <Link href="/disponibilites" className="lien">tes disponibilités</Link>.
          </p>
          {settings.pools.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg">Ils gardent ton profil</h2>
              <p className="mt-1 text-[15px] text-muted">
                Ils voient ton prénom, ta ville, ton expérience et tes métiers, et peuvent noter quelque chose sur toi.
                Leurs notes sont dans <Link href="/compte" className="text-bleu underline">la copie de tes données</Link>.
              </p>
              <ul className="mt-3 flex flex-col gap-3">
                {settings.pools.map(({ id, name }) => (
                  <li key={id} className="rounded-lg border border-line p-4">
                    <p className="mb-3 font-semibold">{name}</p>
                    <BoutonAction run={leavePool.bind(null, id)} label="Me retirer" />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="mt-8">
            <h2 className="text-lg">Établissements bloqués</h2>
            <p className="mt-1 text-[15px] text-muted">
              {settings.blocked.length === 0
                ? "Aucun. Pour cacher ton profil à un employeur, ouvre une de ses offres et touche « Cacher mon profil »."
                : "Ils ne voient plus ton profil et ne savent pas que tu les as bloqués."}
            </p>
            <ul className="mt-3 flex flex-col gap-3">
              {settings.blocked.map(({ id, name }) => (
                <li key={id} className="rounded-lg border border-line p-4">
                  <p className="mb-3 font-semibold">{name}</p>
                  <BoutonAction run={blockEstablishment.bind(null, id, false)} label="Débloquer" />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Ecran>
  );
}
