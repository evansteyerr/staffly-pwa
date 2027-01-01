import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Staffly",
    short_name: "Staffly",
    description: "L’emploi en restauration et hôtellerie, salaire toujours affiché.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#4a1d54",
    theme_color: "#4a1d54",
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png" },
      { src: "/icon/512", sizes: "512x512", type: "image/png" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
