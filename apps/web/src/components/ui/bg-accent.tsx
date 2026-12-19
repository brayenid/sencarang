/**
 * Aksen SVG latar belakang yang sangat halus (geometris anyaman tipis + gradasi ambient lembut).
 * Tidak mengganggu keterbacaan teks dan memakai `pointer-events-none`.
 */
export function BackgroundAccent() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* Ambient wash lembut di sudut atas (Navy & Amber hangat) */}
      <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-primary/[0.06] blur-3xl" />
      <div className="absolute -right-24 top-12 h-80 w-80 rounded-full bg-amber-500/[0.07] blur-3xl" />

      {/* Pola geometris SVG sangat tipis */}
      <svg
        className="h-full w-full text-primary opacity-[0.04]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="sencarang-lattice"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M24 0 L48 24 L24 48 L0 24 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.9"
            />
            <circle cx="24" cy="24" r="1.5" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sencarang-lattice)" />
      </svg>
    </div>
  );
}
