/** Illustration d'accueil : une main qui porte un plateau de service. */
export function Plateau({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="100 0 290 236" className={className}>
      <circle cx="285" cy="104" r="92" fill="#ffd447" />
      <path d="M390 236 L390 178 C340 176 318 186 296 202 L262 236 Z" fill="#ffffff" />
      <path
        d="M262 236 C256 204 246 186 238 170 C232 158 250 150 258 160 L270 176 L268 148 C268 138 284 138 285 148 L288 172 L296 150 C300 141 314 145 311 155 L306 196 L318 236 Z"
        fill="#e7a37c"
      />
      <path d="M120 138 C150 156 372 156 388 138 Z" fill="#b9a8bd" />
      <rect x="112" y="130" width="278" height="10" rx="5" fill="#f4eef5" />
      <path d="M166 130 C168 84 270 84 272 130 Z" fill="#c8321f" />
      <path d="M220 96 C254 98 268 112 272 130 L238 130 C240 114 234 102 220 96 Z" fill="#a32516" />
      <circle cx="219" cy="92" r="7" fill="#f4eef5" />
      <path d="M310 78 L340 78 L336 106 C334 114 316 114 314 106 Z" fill="#ffffff" />
      <path d="M312 92 L338 92 L336 106 C334 114 316 114 314 106 Z" fill="#c8321f" />
      <rect x="323" y="110" width="4" height="18" fill="#ffffff" />
      <rect x="313" y="126" width="24" height="4" rx="2" fill="#ffffff" />
    </svg>
  );
}
