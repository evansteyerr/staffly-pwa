import { ImageResponse } from "next/og";
import { NOM } from "@/lib/marque";

/** Initiale du nom sur fond vert : suit tout seul un changement de nom. */
export function drawIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b6b47",
          color: "#ffffff",
          fontSize: size * 0.6,
          fontWeight: 700,
        }}
      >
        {NOM[0]}
      </div>
    ),
    { width: size, height: size },
  );
}
