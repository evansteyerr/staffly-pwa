import { ImageResponse } from "next/og";

/** Cloche de service sur fond aubergine : sert d'icône partout. */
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
          background: "#4a1d54",
        }}
      >
        <svg width={size * 0.64} height={size * 0.64} viewBox="0 0 64 64">
          <circle cx="32" cy="14" r="4.5" fill="#ffffff" />
          <path d="M8 44 C8 10 56 10 56 44 Z" fill="#ffd447" />
          <rect x="3" y="47" width="58" height="6" rx="3" fill="#ffffff" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
