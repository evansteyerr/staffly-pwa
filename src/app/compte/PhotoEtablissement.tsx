"use client";

import Image from "next/image";
import { startTransition, useActionState, useState } from "react";
import { savePhoto } from "@/app/actions-offres";
import { Notice } from "@/components/Champs";

/** Réduit la photo sur le téléphone : elle part vite, même avec peu de réseau. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail()), "image/jpeg", 0.85));
}

export function PhotoEtablissement({ name, photo, base }: { name: string; photo: string | null; base: string }) {
  const [state, action, pending] = useActionState(savePhoto, { status: "idle" });
  const [unreadable, setUnreadable] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      {photo && (
        <div className="relative h-44 overflow-hidden rounded-lg bg-soft">
          <Image src={base + photo} alt={`Photo : ${name}`} fill unoptimized sizes="576px" className="size-full object-cover" />
        </div>
      )}
      <p className="text-[15px] text-muted">Une vraie photo de chez vous : la salle ou la façade. Sans client ni salarié reconnaissable.</p>
      {(state.status === "failed" || unreadable) && (
        <Notice tone="danger">{unreadable ? "Ce fichier n’est pas une photo lisible. Essayez en JPEG ou PNG." : state.message}</Notice>
      )}
      <label className={`button secondaire has-focus-visible:outline-3 has-focus-visible:outline-bleu ${pending ? "opacity-60" : ""}`}>
        {pending ? "Envoi…" : photo ? "Changer la photo" : "Ajouter une photo"}
        <input
          type="file" accept="image/*" disabled={pending} className="sr-only"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setUnreadable(false);
            try {
              const data = new FormData();
              data.set("photo", await shrink(file), "photo.jpg");
              startTransition(() => action(data));
            } catch {
              setUnreadable(true);
            }
          }}
        />
      </label>
    </div>
  );
}
