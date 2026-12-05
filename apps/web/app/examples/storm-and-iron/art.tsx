import type { ReactNode } from "react";

/**
 * Character art. By default these are original SVG figures drawn for this example.
 * To use licensed images you supply, put the files in apps/web/public/examples/storm-and-iron/ (git-ignored)
 * and set the paths here, for example: tyrant: "/examples/storm-and-iron/tyrant.png".
 */
export const LICENSED_ART: {
  tyrant?: string;
  warden?: string;
  hammer?: string;
  /** 3D models (.glb) you supply; they replace the procedural figures in the three.js scene. */
  tyrantModel?: string;
  wardenModel?: string;
  hammerModel?: string;
  /** Folder of prepared photo assets (doom.jpg, thor.jpg, plates, cut-outs, meta.json); enables the photo film. */
  photos?: string;
} = {
  // Set NEXT_PUBLIC_STORM_PHOTOS=1 in apps/web/.env.local to use the photos in public/examples/storm-and-iron.
  photos: process.env.NEXT_PUBLIC_STORM_PHOTOS ? "/examples/storm-and-iron" : undefined,
};

const STEEL = (id: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stopColor="#9aa4a8" />
    <stop offset="0.5" stopColor="#4d575c" />
    <stop offset="1" stopColor="#1b2124" />
  </linearGradient>
);

function Img({ src, alt }: { src: string; alt: string }) {
  return <img src={src} alt={alt} className="h-full w-full object-contain" draggable={false} />;
}

/** An armoured, masked sovereign in a green hood. Original design. */
export function Tyrant({ label }: { label: string }): ReactNode {
  if (LICENSED_ART.tyrant) return <Img src={LICENSED_ART.tyrant} alt={label} />;
  return (
    <svg viewBox="0 0 400 560" role="img" aria-label={label} className="h-full w-full">
      <defs>
        {STEEL("ts")}
        <linearGradient id="tc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f5b3e" />
          <stop offset="1" stopColor="#0b1a12" />
        </linearGradient>
        <filter id="tg" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <path
        d="M200 20C130 20 95 80 90 150C60 200 20 300 10 420L10 560L390 560L390 420C380 300 340 200 310 150C305 80 270 20 200 20Z"
        fill="url(#tc)"
      />
      <path
        d="M200 50C150 52 125 95 125 150L125 205C125 235 160 255 200 255C240 255 275 235 275 205L275 150C275 95 250 52 200 50Z"
        fill="#04080a"
      />
      <path
        d="M60 330C60 280 120 255 200 262C280 255 340 280 340 330L340 390L60 390Z"
        fill="url(#ts)"
      />
      {[95, 135, 265, 305].map((x) => (
        <circle key={x} cx={x} cy="330" r="6" fill="#0e1417" stroke="#8a969b" strokeWidth="1.5" />
      ))}
      <path d="M150 390L250 390L272 560L128 560Z" fill="#1d4a30" />
      <path
        d="M200 95C170 95 150 120 150 155L150 200C150 225 172 245 200 250C228 245 250 225 250 200L250 155C250 120 230 95 200 95Z"
        fill="url(#ts)"
        stroke="#c4cdd1"
        strokeOpacity="0.35"
      />
      <path d="M200 168L195 206L205 206Z" fill="#11181b" />
      <rect x="184" y="222" width="32" height="4" fill="#11181b" />
      <g filter="url(#tg)" fill="#7cff6b">
        <path d="M166 150L190 157L188 166L164 161Z" />
        <path d="M234 150L210 157L212 166L236 161Z" />
      </g>
      <g fill="#c8ffc0">
        <path d="M168 152L188 158L187 163L166 159Z" />
        <path d="M232 152L212 158L213 163L234 159Z" />
      </g>
    </svg>
  );
}

/** A long-haired storm warrior raising a hand to recall a hammer. Original design. */
export function Warden({
  label,
  eyeGlow,
}: {
  label: string;
  /** Opacity layer for the lightning eyes, driven by scroll. */
  eyeGlow: ReactNode;
}): ReactNode {
  if (LICENSED_ART.warden) return <Img src={LICENSED_ART.warden} alt={label} />;
  return (
    <svg viewBox="0 0 400 560" role="img" aria-label={label} className="h-full w-full">
      <defs>
        {STEEL("ws")}
        <linearGradient id="wc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a1d24" />
          <stop offset="1" stopColor="#25080b" />
        </linearGradient>
      </defs>
      <path d="M70 560L88 205C120 150 280 150 312 205L332 560Z" fill="url(#wc)" />
      <path d="M120 560L135 262C150 232 250 232 265 262L280 560Z" fill="url(#ws)" />
      {[
        [165, 322],
        [235, 322],
        [200, 372],
      ].map(([x, y]) => (
        <circle
          key={`${x}${y}`}
          cx={x}
          cy={y}
          r="17"
          fill="#cfd6d9"
          stroke="#3a4448"
          strokeWidth="3"
        />
      ))}
      <ellipse cx="128" cy="262" rx="40" ry="26" fill="url(#ws)" />
      <ellipse cx="272" cy="262" rx="40" ry="26" fill="url(#ws)" />
      <path
        d="M268 258L322 190L346 124"
        fill="none"
        stroke="#5d686d"
        strokeWidth="30"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="348" cy="112" r="17" fill="#d9b69a" />
      <path
        d="M132 262L118 360"
        fill="none"
        stroke="#5d686d"
        strokeWidth="28"
        strokeLinecap="round"
      />
      <path
        d="M158 140C150 90 190 70 215 78C250 85 258 120 246 150C262 190 252 262 232 296C240 232 232 202 228 172L172 172C168 202 160 232 168 296C146 262 138 190 158 140Z"
        fill="#c9a45f"
      />
      <ellipse cx="200" cy="150" rx="36" ry="44" fill="#dfbd9f" />
      <path d="M170 170C176 215 224 215 230 170C220 190 180 190 170 170Z" fill="#b08a4c" />
      <rect x="180" y="146" width="14" height="5" fill="#ecf6ff" opacity="0.55" />
      <rect x="206" y="146" width="14" height="5" fill="#ecf6ff" opacity="0.55" />
      <g>{eyeGlow}</g>
    </svg>
  );
}

/** The hammer: a heavy head on a short strapped handle. Original design. */
export function Hammer({ label }: { label: string }): ReactNode {
  if (LICENSED_ART.hammer) return <Img src={LICENSED_ART.hammer} alt={label} />;
  return (
    <svg viewBox="0 0 120 170" role="img" aria-label={label} className="h-full w-full">
      <defs>{STEEL("hs")}</defs>
      <rect x="54" y="62" width="12" height="100" rx="3" fill="#4a3426" />
      {[84, 100, 116, 132].map((y) => (
        <rect key={y} x="52" y={y} width="16" height="4" fill="#2a1d15" />
      ))}
      <rect
        x="8"
        y="8"
        width="104"
        height="62"
        rx="6"
        fill="url(#hs)"
        stroke="#c4cdd1"
        strokeOpacity="0.5"
      />
      <rect
        x="20"
        y="20"
        width="80"
        height="38"
        rx="3"
        fill="none"
        stroke="#0e1417"
        strokeWidth="3"
      />
      <path d="M60 24L50 40L58 40L52 54L70 36L61 36Z" fill="#9fd4ff" />
    </svg>
  );
}
