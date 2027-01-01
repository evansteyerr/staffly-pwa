"use client";

import { useEffect, useState } from "react";
import { savePush } from "@/app/actions-alertes";
import { Notice } from "@/components/Champs";

type State = "checking" | "absent" | "off" | "waiting" | "on" | "refused" | "failed";

/** Notifications de ce téléphone ou de cet ordinateur. L'accord n'est demandé qu'après un appui. */
export function Appareil({ publicKey, candidate }: { publicKey: string; candidate: boolean }) {
  const [state, setState] = useState<State>("checking");
  useEffect(() => {
    const look = async (): Promise<State> => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "absent";
      if (Notification.permission === "denied") return "refused";
      const registration = await navigator.serviceWorker.getRegistration("/");
      return (await registration?.pushManager.getSubscription()) ? "on" : "off";
    };
    look().then(setState, () => setState("absent"));
  }, []);

  async function activate() {
    setState("waiting");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("refused");
      await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
      if (await savePush(JSON.parse(JSON.stringify(subscription)))) return setState("on");
      await subscription.unsubscribe();
      setState("failed");
    } catch (error) {
      console.error("Notifications impossibles :", error);
      setState("failed");
    }
  }
  async function stop() {
    setState("waiting");
    await removePush();
    setState("off");
  }

  return (
    <section className="mt-8">
      <h2 className="text-lg">Sur cet appareil</h2>
      <p className="mt-1 mb-3 text-[15px] text-muted">
        {candidate ? "Une notification en plus de l’e-mail." : "Une notification en plus de l’e-mail, pour répondre plus vite."}{" "}
        {"Rien entre 21\u00a0h et 8\u00a0h"}
        {candidate ? ", sauf les urgences si tu l’acceptes." : "."}
      </p>
      {state === "absent" && (
        <Notice>
          Ce navigateur ne permet pas les notifications. Sur iPhone : ouvre le menu Partager, puis « Sur l’écran d’accueil »,
          et reviens ici depuis l’icône.
        </Notice>
      )}
      {state === "refused" && <Notice>Les notifications sont refusées pour ce site. Le changement se fait dans les réglages du navigateur.</Notice>}
      {state === "failed" && <div className="mb-3"><Notice tone="danger">Les notifications ne sont pas activées. Il faut réessayer dans une minute.</Notice></div>}
      {state === "on" && <div className="mb-3"><Notice tone="ok">Notifications activées.</Notice></div>}
      {["off", "waiting", "failed"].includes(state) && (
        <button type="button" disabled={state === "waiting"} onClick={activate} className="button secondaire">
          {state === "waiting" ? "Un instant…" : "Activer les notifications"}
        </button>
      )}
      {state === "on" && <button type="button" onClick={stop} className="button secondaire">Désactiver</button>}
    </section>
  );
}

/** L'adresse de l'appareil devient morte : le serveur l'efface à l'envoi suivant. */
export async function removePush() {
  try {
    const registration = await navigator.serviceWorker?.getRegistration("/");
    await (await registration?.pushManager?.getSubscription())?.unsubscribe();
  } catch (error) {
    console.error("Notifications non arrêtées :", error);
  }
}
