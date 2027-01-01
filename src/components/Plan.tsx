"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { shortPay } from "@/lib/affichage";
import type { Job } from "@/lib/types";
import { CarteOffre } from "./Offre";

/** Sans offre à montrer : la France entière. */
const FRANCE: [number, number] = [46.6, 2.5];

/** Plan de l'IGN avec le salaire en repère. Les offres d'une même position partagent un repère. */
export function Plan({ jobs, fixed, canSave = false, photos }: { jobs: Job[]; fixed?: boolean; canSave?: boolean; photos?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<Job[]>([]);

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    // Leaflet a besoin du navigateur : chargé ici seulement.
    void import("leaflet").then(({ default: L }) => {
      if (cancelled || !box.current) return;
      const map = L.map(box.current, {
        zoomControl: !fixed, dragging: !fixed, scrollWheelZoom: !fixed, doubleClickZoom: !fixed, touchZoom: !fixed, keyboard: !fixed,
      }).setView(FRANCE, 5);
      cleanup = () => map.remove();
      map.attributionControl.setPrefix(false);
      L.tileLayer(
        "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
        { attribution: "© IGN", maxZoom: fixed ? 15 : 17, minZoom: 5 },
      ).addTo(map);

      const groups = new Map<string, Job[]>();
      for (const job of jobs) {
        if (job.lat === null || job.lng === null) continue;
        const key = `${job.lat},${job.lng}`;
        groups.set(key, [...(groups.get(key) ?? []), job]);
      }
      const points: [number, number][] = [];
      for (const group of groups.values()) {
        const point: [number, number] = [Number(group[0].lat), Number(group[0].lng)];
        points.push(point);
        const label = document.createElement("span");
        label.className = "prix";
        label.textContent = group.length > 1 ? `${group.length} offres` : shortPay(group[0]);
        const marker = L.marker(point, {
          icon: L.divIcon({ html: label, className: "repere", iconSize: [88, 44] }),
          interactive: !fixed, keyboard: !fixed,
          title: group.length > 1 ? `${group.length} offres, ${group[0].establishment}` : `${group[0].skill}, ${group[0].establishment}`,
        }).addTo(map);
        marker.on("click", () => {
          box.current?.querySelectorAll("[data-choisi]").forEach((item) => item.removeAttribute("data-choisi"));
          label.dataset.choisi = "";
          setChosen(group);
        });
      }
      if (points.length > 0) map.fitBounds(points, { maxZoom: 14, padding: [60, 60], animate: false });
      map.on("click", () => {
        box.current?.querySelectorAll("[data-choisi]").forEach((item) => item.removeAttribute("data-choisi"));
        setChosen([]);
      });
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [jobs, fixed]);

  return (
    <div className="relative isolate h-full">
      <div ref={box} className="h-full" role="region" aria-label="Plan" />
      {chosen.length > 0 && (
        <ul aria-live="polite" className="absolute inset-x-3 bottom-3 z-[1000] mx-auto flex max-h-[45%] max-w-md flex-col gap-2 overflow-y-auto">
          {chosen.map((job) => <CarteOffre key={job.id} job={job} canSave={canSave} photos={photos} />)}
        </ul>
      )}
    </div>
  );
}
