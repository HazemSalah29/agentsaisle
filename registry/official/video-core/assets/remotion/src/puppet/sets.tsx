// Flat backgrounds for the puppet scenes, drawn from code in layers so a camera move gives parallax.
// Stage space is 1080 x 1920; the ground line (where feet stand) is y = 1500.
import React from "react";

export type SetName = "street" | "cafe" | "restaurant" | "kitchen";
export const GROUND = 1500;

const INK = "#3a2218";

/** Deterministic pseudo-random in 0..1 from an integer, so a set looks the same on every frame. */
export const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const Window: React.FC<{ x: number; y: number; w: number; h: number; shade?: string }> = ({
  x,
  y,
  w,
  h,
  shade = "#f6d98a",
}) => (
  <g>
    <rect x={x} y={y} width={w} height={h} fill={shade} stroke={INK} strokeWidth={5} />
    <path
      d={`M${x} ${y + h * 0.5} H${x + w} M${x + w / 2} ${y} V${y + h}`}
      stroke={INK}
      strokeWidth={3}
    />
  </g>
);

function Building({
  x,
  w,
  h,
  color,
  trim,
  seed,
  balcony,
}: {
  x: number;
  w: number;
  h: number;
  color: string;
  trim: string;
  seed: number;
  balcony?: boolean;
}) {
  const rows = Math.floor(h / 190);
  const cols = Math.max(2, Math.floor(w / 150));
  const top = GROUND - h;
  return (
    <g>
      <rect x={x} y={top} width={w} height={h} fill={color} stroke={INK} strokeWidth={6} />
      <rect
        x={x - 8}
        y={top - 22}
        width={w + 16}
        height={26}
        fill={trim}
        stroke={INK}
        strokeWidth={5}
      />
      {Array.from({ length: rows }).map((_, r) =>
        Array.from({ length: cols }).map((__, c) => {
          const wx = x + 24 + c * ((w - 48) / cols);
          const ww = (w - 48) / cols - 26;
          const wy = top + 40 + r * 190;
          const lit = rnd(seed + r * 7 + c) > 0.45;
          return (
            <g key={`${r}-${c}`}>
              <Window x={wx} y={wy} w={ww} h={120} shade={lit ? "#f6d98a" : "#a9c9d6"} />
              {balcony && r === 1 ? (
                <rect
                  x={wx - 8}
                  y={wy + 120}
                  width={ww + 16}
                  height={16}
                  fill={trim}
                  stroke={INK}
                  strokeWidth={4}
                />
              ) : null}
            </g>
          );
        }),
      )}
    </g>
  );
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity={0.92}>
      <ellipse cx={0} cy={0} rx={90} ry={34} />
      <ellipse cx={-40} cy={-22} rx={50} ry={34} />
      <ellipse cx={30} cy={-30} rx={56} ry={40} />
    </g>
  );
}

/** Things drawn in front of the actors (a table that hides seated legs, a counter). */
export function foregroundOf(name: SetName): React.ReactNode {
  if (name === "restaurant")
    return (
      <g>
        <rect
          x={-200}
          y={1290}
          width={1480}
          height={40}
          fill="#c0392b"
          stroke={INK}
          strokeWidth={7}
        />
        {Array.from({ length: 16 }).map((_, i) => (
          <rect
            key={i}
            x={-200 + i * 100}
            y={1330}
            width={50}
            height={700}
            fill={i % 2 ? "#e9e3cf" : "#f6f0dc"}
          />
        ))}
        <rect
          x={-200}
          y={1330}
          width={1480}
          height={700}
          fill="none"
          stroke={INK}
          strokeWidth={7}
        />
        {/* plates, glasses, a candle */}
        <ellipse cx={330} cy={1285} rx={96} ry={22} fill="#fff" stroke={INK} strokeWidth={5} />
        <ellipse cx={760} cy={1285} rx={96} ry={22} fill="#fff" stroke={INK} strokeWidth={5} />
        <path d="M520 1285 h46 l-8 -70 h-30z" fill="#bfe3ef" stroke={INK} strokeWidth={5} />
        <rect x={546} y={1230} width={20} height={56} fill="#f6d98a" stroke={INK} strokeWidth={4} />
      </g>
    );
  if (name === "kitchen")
    return (
      <g>
        <rect
          x={-200}
          y={1280}
          width={1480}
          height={60}
          fill="#cfd6db"
          stroke={INK}
          strokeWidth={7}
        />
        <rect
          x={-200}
          y={1340}
          width={1480}
          height={700}
          fill="#9aa5ad"
          stroke={INK}
          strokeWidth={7}
        />
        {Array.from({ length: 5 }).map((_, i) => (
          <rect
            key={i}
            x={-120 + i * 320}
            y={1380}
            width={250}
            height={260}
            rx={10}
            fill="#aeb8bf"
            stroke={INK}
            strokeWidth={5}
          />
        ))}
      </g>
    );
  return null;
}

/** Layers from far (0) to near (1): the scene moves each by `depth` of the camera. */
export function layersOf(name: SetName): Array<{ depth: number; node: React.ReactNode }> {
  if (name === "restaurant") {
    return [
      {
        depth: 0.15,
        node: (
          <g>
            <rect x={-300} y={-300} width={1680} height={2300} fill="#d9a77a" />
            <rect x={-300} y={1000} width={1680} height={14} fill={INK} />
            <rect x={-300} y={1014} width={1680} height={1000} fill="#8a5a36" />
          </g>
        ),
      },
      {
        depth: 0.4,
        node: (
          <g>
            {/* windows with evening sky, string lights */}
            {[80, 700].map((x) => (
              <g key={x}>
                <rect
                  x={x}
                  y={300}
                  width={300}
                  height={420}
                  fill="#2f3f6b"
                  stroke={INK}
                  strokeWidth={8}
                />
                <path
                  d={`M${x + 150} 300 V720 M${x} 510 H${x + 300}`}
                  stroke={INK}
                  strokeWidth={6}
                />
                <circle cx={x + 80} cy={400} r={6} fill="#fff" />
                <circle cx={x + 210} cy={450} r={5} fill="#fff" />
              </g>
            ))}
            <path
              d="M-100 150 Q300 260 540 150 T1180 150"
              fill="none"
              stroke={INK}
              strokeWidth={4}
            />
            {Array.from({ length: 12 }).map((_, i) => (
              <circle
                key={i}
                cx={-60 + i * 110}
                cy={190 + Math.sin(i * 0.9) * 40}
                r={14}
                fill="#f6d98a"
                stroke={INK}
                strokeWidth={3}
              />
            ))}
            <rect
              x={400}
              y={120}
              width={280}
              height={110}
              rx={14}
              fill="#0f766e"
              stroke={INK}
              strokeWidth={7}
            />
            <rect x={440} y={160} width={200} height={14} rx={7} fill="#f3ead2" />
            <rect x={470} y={190} width={140} height={14} rx={7} fill="#f3ead2" opacity={0.7} />
          </g>
        ),
      },
    ];
  }
  if (name === "kitchen") {
    return [
      {
        depth: 0.15,
        node: (
          <g>
            <rect x={-300} y={-300} width={1680} height={2300} fill="#e8efe9" />
            {Array.from({ length: 16 }).map((_, c) =>
              Array.from({ length: 14 }).map((__, r) => (
                <rect
                  key={`${c}-${r}`}
                  x={-300 + c * 110}
                  y={-100 + r * 100}
                  width={106}
                  height={96}
                  fill="none"
                  stroke="#c4cfc7"
                  strokeWidth={3}
                />
              )),
            )}
            <rect x={-300} y={1100} width={1680} height={900} fill="#b3bcc2" />
          </g>
        ),
      },
      {
        depth: 0.5,
        node: (
          <g>
            {/* hanging pans and a shelf */}
            <path d="M80 160 H1000" stroke={INK} strokeWidth={8} />
            {[160, 300, 440, 580, 720, 860].map((x, i) => (
              <g key={x}>
                <path d={`M${x} 160 V${230 + (i % 2) * 40}`} stroke={INK} strokeWidth={6} />
                <ellipse
                  cx={x}
                  cy={290 + (i % 2) * 40}
                  rx={62}
                  ry={62}
                  fill="#7b868e"
                  stroke={INK}
                  strokeWidth={6}
                />
                <circle cx={x} cy={290 + (i % 2) * 40} r={44} fill="#a6b1b8" />
              </g>
            ))}
            {/* stove with a steaming pot */}
            <rect
              x={620}
              y={860}
              width={360}
              height={240}
              rx={10}
              fill="#4a5258"
              stroke={INK}
              strokeWidth={8}
            />
            <rect
              x={670}
              y={780}
              width={220}
              height={90}
              rx={12}
              fill="#b9c2c8"
              stroke={INK}
              strokeWidth={7}
            />
            <path
              d="M720 760 q-20 -50 0 -90 M780 760 q-20 -50 0 -90 M840 760 q-20 -50 0 -90"
              fill="none"
              stroke="#fff"
              strokeWidth={10}
              strokeLinecap="round"
              opacity={0.8}
            />
          </g>
        ),
      },
    ];
  }
  if (name === "cafe") {
    return [
      {
        depth: 0.15,
        node: (
          <g>
            <rect x={-300} y={-300} width={1680} height={2300} fill="#f0d2a8" />
            <rect x={-300} y={1180} width={1680} height={900} fill="#c98f5c" />
            <rect x={-300} y={1180} width={1680} height={14} fill={INK} />
            {Array.from({ length: 6 }).map((_, i) => (
              <rect key={i} x={-300 + i * 300} y={0} width={14} height={1180} fill="#e5bf8e" />
            ))}
          </g>
        ),
      },
      {
        depth: 0.45,
        node: (
          <g>
            {/* shelves with cups */}
            {[420, 700].map((y, r) => (
              <g key={y}>
                <rect
                  x={60}
                  y={y}
                  width={960}
                  height={20}
                  fill="#8a5a36"
                  stroke={INK}
                  strokeWidth={5}
                />
                {Array.from({ length: 8 }).map((_, i) => (
                  <g key={i} transform={`translate(${110 + i * 112} ${y - 56})`}>
                    <path
                      d="M0 0 H70 L62 52 H8Z"
                      fill={["#fff", "#f6d98a", "#8fc9b8", "#f2a68e"][(i + r) % 4]}
                      stroke={INK}
                      strokeWidth={4}
                    />
                    <path
                      d="M70 12 q26 0 22 24 q-4 14 -22 12"
                      fill="none"
                      stroke={INK}
                      strokeWidth={4}
                    />
                  </g>
                ))}
              </g>
            ))}
            {/* menu board */}
            <rect
              x={300}
              y={90}
              width={480}
              height={240}
              rx={14}
              fill="#2f4a40"
              stroke={INK}
              strokeWidth={8}
            />
            {Array.from({ length: 5 }).map((_, i) => (
              <rect
                key={i}
                x={340}
                y={130 + i * 38}
                width={240 + (i % 3) * 60}
                height={14}
                rx={7}
                fill="#f3ead2"
                opacity={0.85}
              />
            ))}
          </g>
        ),
      },
      {
        depth: 0.8,
        node: (
          <g>
            {/* counter and espresso machine */}
            <rect
              x={-60}
              y={1050}
              width={1200}
              height={460}
              fill="#9a5f36"
              stroke={INK}
              strokeWidth={8}
            />
            <rect
              x={-60}
              y={1020}
              width={1200}
              height={46}
              fill="#d9a066"
              stroke={INK}
              strokeWidth={8}
            />
            <rect
              x={640}
              y={820}
              width={300}
              height={200}
              rx={16}
              fill="#c9ced2"
              stroke={INK}
              strokeWidth={8}
            />
            <rect x={670} y={850} width={110} height={60} rx={8} fill="#2c3a44" />
            <circle cx={850} cy={880} r={22} fill="#e5604a" stroke={INK} strokeWidth={5} />
            <rect
              x={110}
              y={900}
              width={150}
              height={120}
              rx={14}
              fill="#fff"
              stroke={INK}
              strokeWidth={6}
            />
          </g>
        ),
      },
    ];
  }
  return [
    {
      depth: 0.05,
      node: (
        <g>
          <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8fd3c4" />
              <stop offset="1" stopColor="#f6e6b4" />
            </linearGradient>
          </defs>
          <rect x={-400} y={-400} width={1900} height={2400} fill="url(#sky)" />
          <Cloud x={220} y={240} s={1.3} />
          <Cloud x={760} y={160} s={1} />
          <Cloud x={1000} y={420} s={0.8} />
        </g>
      ),
    },
    {
      depth: 0.3,
      node: (
        <g>
          <Building x={-120} w={420} h={780} color="#e9b98a" trim="#c9764a" seed={1} />
          <Building x={330} w={380} h={940} color="#d9a07a" trim="#a85a3a" seed={5} balcony />
          <Building x={740} w={460} h={820} color="#efd09a" trim="#c98a4a" seed={9} />
        </g>
      ),
    },
    {
      depth: 0.65,
      node: (
        <g>
          <rect
            x={-300}
            y={GROUND - 20}
            width={1900}
            height={140}
            fill="#b8b2a4"
            stroke={INK}
            strokeWidth={6}
          />
          <rect x={-300} y={GROUND + 120} width={1900} height={800} fill="#6a6c72" />
          {Array.from({ length: 6 }).map((_, i) => (
            <rect
              key={i}
              x={-200 + i * 300}
              y={GROUND + 400}
              width={150}
              height={22}
              fill="#e9e3cf"
            />
          ))}
        </g>
      ),
    },
  ];
}
