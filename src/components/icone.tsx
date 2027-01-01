import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { NOM } from "@/lib/marque";

/** Initiale du nom jaune sur fond bleu : suit tout seul un changement de nom. */
const font = readFile(join(process.cwd(), "node_modules/@fontsource/figtree/files/figtree-latin-800-normal.woff"));

export async function drawIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#14307a",
          color: "#ffc82e",
          fontSize: size * 0.6,
          fontWeight: 800,
          fontFamily: "Figtree",
        }}
      >
        {NOM[0]}
      </div>
    ),
    { width: size, height: size, fonts: [{ name: "Figtree", data: await font, weight: 800 }] },
  );
}
