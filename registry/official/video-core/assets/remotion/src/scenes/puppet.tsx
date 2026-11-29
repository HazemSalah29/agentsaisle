// The puppet scene: flat 2D characters acting in front of a set, with a camera that pushes, pans and cuts.
// Everything is a pure function of time (seconds from the scene's start) and of the scene's data, so a frame
// never depends on the one before it. Keyframes: { t, ...values }; numbers blend smoothly between them.
import React from "react";
import { AbsoluteFill } from "remotion";
import { EASE_IN_OUT, useScene } from "../lib/motion";
import { EMOTIONS, Look, POSES, Person, type Face, type Pose } from "../puppet/rig";
import { GROUND, foregroundOf, layersOf, rnd, type SetName } from "../puppet/sets";

type Key = { t: number } & Record<string, unknown>;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The two keyframes around `t` and how far between them (0..1, eased). */
function around(keys: Key[], t: number): [Key, Key, number] {
  const ks = keys.length ? keys : [{ t: 0 }];
  if (t <= ks[0]!.t) return [ks[0]!, ks[0]!, 0];
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i]!;
    const b = ks[i + 1]!;
    if (t <= b.t) {
      const span = Math.max(1e-6, b.t - a.t);
      const hold = b.cut === true; // a cut jumps instead of gliding
      return [a, b, hold ? (t >= b.t ? 1 : 0) : EASE_IN_OUT(clamp01((t - a.t) / span))];
    }
  }
  const last = ks[ks.length - 1]!;
  return [last, last, 0];
}

const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);

function blendPose(a: Pose, b: Pose, k: number): Pose {
  const arm = (x: [number, number], y: [number, number]): [number, number] => [
    mix(x[0], y[0], k),
    mix(x[1], y[1], k),
  ];
  return { l: arm(a.l, b.l), r: arm(a.r, b.r) };
}
function blendFace(a: Face, b: Face, k: number): Face {
  return {
    brow: mix(a.brow, b.brow, k),
    browY: mix(a.browY, b.browY, k),
    lid: mix(a.lid, b.lid, k),
    smile: mix(a.smile, b.smile, k),
    open: mix(a.open, b.open, k),
  };
}

/** Sweat drops running down and question marks wobbling around a head (local units, head at about y = -640). */
function PanicFx({ t }: { t: number }) {
  return (
    <g>
      {[0, 1, 2].map((i) => {
        const ph = (t * 1.4 + i * 0.37) % 1;
        const x = i === 1 ? 128 : i === 0 ? -128 : 110;
        const y = -760 + ph * 150 + i * 14;
        return (
          <path
            key={i}
            d={`M${x} ${y} q-18 30 0 44 q18 -14 0 -44z`}
            fill="#8fd3f4"
            stroke={INK}
            strokeWidth={5}
            opacity={1 - ph * 0.6}
          />
        );
      })}
      {[0, 1].map((i) => (
        <text
          key={i}
          x={i ? 150 : -160}
          y={-780 + Math.sin(t * 6 + i * 2) * 14}
          fontSize={i ? 96 : 120}
          fontWeight={900}
          fill="#ffd166"
          stroke={INK}
          strokeWidth={5}
          paintOrder="stroke"
          textAnchor="middle"
          transform={`rotate(${i ? 14 : -14} ${i ? 150 : -160} -800)`}
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          ?
        </text>
      ))}
    </g>
  );
}

type Actor = {
  id: string;
  look: Look;
  x: number;
  y?: number;
  scale?: number;
  flip?: boolean;
  keys?: Key[];
  /** Seconds when this actor talks: [[from, to], ...]. The mouth flaps in time. */
  speak?: Array<[number, number]>;
  visible?: Array<[number, number]>;
};

function ActorView({ a, t }: { a: Actor; t: number }) {
  if (a.visible && !a.visible.some(([f, to]) => t >= f && t <= to)) return null;
  const [k0, k1, k] = around(a.keys ?? [{ t: 0 }], t);
  const pose = blendPose(
    POSES[String(k0.pose ?? "idle")] ?? POSES.idle!,
    POSES[String(k1.pose ?? "idle")] ?? POSES.idle!,
    k,
  );
  let face = blendFace(
    EMOTIONS[String(k0.emotion ?? "neutral")] ?? EMOTIONS.neutral!,
    EMOTIONS[String(k1.emotion ?? "neutral")] ?? EMOTIONS.neutral!,
    k,
  );
  const talking = (a.speak ?? []).some(([f, to]) => t >= f && t <= to);
  if (talking) {
    const flap = 0.5 + 0.5 * Math.sin(t * 22 + a.x);
    face = { ...face, open: Math.max(face.open, 0.25 + 0.6 * flap) };
  }
  const seed = a.x * 0.013 + a.id.length;
  if (talking) {
    // Hands move while a person talks: a slow swing of the shoulders and a quicker one at the elbows.
    const sw = (ph: number) => Math.sin(t * 4.6 + seed + ph);
    pose.r = [pose.r[0] + 9 * sw(0), pose.r[1] + 16 * sw(1.3)];
    pose.l = [pose.l[0] + 6 * sw(2.1), pose.l[1] + 12 * sw(0.4)];
  }
  const phase = (t + seed) % 3.4;
  const blink = phase < 0.14 ? Math.sin((phase / 0.14) * Math.PI) : 0;
  const bob = Math.sin((t + seed) * 2.2) * 5;
  const gaze: [number, number] = [
    mix(num(k0.gx, 0), num(k1.gx, 0), k),
    mix(num(k0.gy, 0), num(k1.gy, 0), k),
  ];
  const lean = mix(num(k0.lean, 0), num(k1.lean, 0), k) + Math.sin((t + seed) * 1.7) * 1.2;
  const tilt = mix(num(k0.tilt, 0), num(k1.tilt, 0), k);
  const hop = mix(num(k0.hop, 0), num(k1.hop, 0), k);
  const squash = mix(num(k0.sq, 1), num(k1.sq, 1), k);
  const panic = String(k0.fx ?? "") === "panic" && t >= k0.t;
  const sc = a.scale ?? 1.6;
  const dx = mix(num(k0.dx, 0), num(k1.dx, 0), k);
  return (
    <g transform={`translate(${a.x + dx} ${(a.y ?? GROUND) + bob * 0.5 - hop}) scale(${sc})`}>
      <ellipse cx={0} cy={4} rx={110} ry={16} fill="#000" opacity={0.18} />
      <Person
        look={a.look}
        pose={pose}
        face={face}
        gaze={gaze}
        lean={lean}
        tilt={tilt}
        blink={blink}
        flip={a.flip}
        squash={squash}
      />
      {panic ? <PanicFx t={t - num(k0.t, 0)} /> : null}
    </g>
  );
}

type Crowd = {
  x0: number;
  x1: number;
  rows: Array<{ y: number; scale: number; count: number; tone: string }>;
  keys?: Key[];
};

function CrowdView({ c, t }: { c: Crowd; t: number }) {
  const [k0, k1, k] = around(c.keys ?? [{ t: 0 }], t);
  const shout = mix(num(k0.shout, 0.3), num(k1.shout, 0.3), k);
  const rage = mix(num(k0.rage, 0), num(k1.rage, 0), k);
  return (
    <g>
      {c.rows.map((row, ri) =>
        Array.from({ length: row.count }).map((_, i) => {
          const seed = ri * 31 + i;
          const x = mix(c.x0, c.x1, (i + 0.5 * rnd(seed)) / row.count) + (rnd(seed + 3) - 0.5) * 40;
          const h = 0.86 + rnd(seed + 5) * 0.3;
          const beat = Math.sin(t * (6 + rnd(seed) * 4) + seed);
          const open = clamp01(shout * (0.45 + 0.55 * Math.max(0, beat)));
          const face: Face = { brow: 6 + 20 * rage, browY: -2, lid: 0.1, smile: -0.5, open };
          const raise = rnd(seed + 9) < 0.45 * shout;
          const pose = raise ? POSES.up! : POSES[rnd(seed + 11) < 0.5 ? "idle" : "hips"]!;
          const tone = row.tone;
          return (
            <g
              key={`${ri}-${i}`}
              transform={`translate(${x} ${row.y + Math.sin(t * 3 + seed) * 5}) scale(${row.scale * h})`}
            >
              <Person
                look={{
                  skin: tone,
                  hair: tone,
                  hairStyle: "bald",
                  shirt: tone,
                  pants: tone,
                  flat: tone,
                  build: 1 + rnd(seed + 2) * 0.25,
                }}
                pose={pose}
                face={face}
                gaze={[0, 0]}
                lean={Math.sin(t * 4 + seed) * 3}
              />
            </g>
          );
        }),
      )}
    </g>
  );
}

type Item = {
  id: string;
  type: "menu" | "qr" | "phone" | "paper" | "tablet" | "dashboard" | "card";
  icon?: string;
  label?: string;
  sub?: string;
  pro?: boolean;
  x: number;
  y: number;
  size?: number;
  rot?: number;
  text?: string;
  keys?: Key[];
};

function QR({ s }: { s: number }) {
  const n = 9;
  const c = s / n;
  return (
    <g>
      <rect
        x={-s / 2 - 10}
        y={-s / 2 - 10}
        width={s + 20}
        height={s + 20}
        rx={10}
        fill="#fff"
        stroke={INK}
        strokeWidth={6}
      />
      {Array.from({ length: n * n }).map((_, i) => {
        const r = Math.floor(i / n);
        const col = i % n;
        const finder = (r < 3 && col < 3) || (r < 3 && col >= n - 3) || (r >= n - 3 && col < 3);
        return finder || rnd(i + 4) > 0.5 ? (
          <rect
            key={i}
            x={-s / 2 + col * c}
            y={-s / 2 + r * c}
            width={c * 0.92}
            height={c * 0.92}
            fill="#0f766e"
          />
        ) : null;
      })}
    </g>
  );
}
const INK = "#3a2218";
/** Greedy word wrap to at most `max` characters per line. */
const wrap = (text: string, max: number): string[] => {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if (cur && (cur + " " + w).length > max) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + " " + w : w;
  }
  if (cur) out.push(cur);
  return out;
};
/** Small flat icons for the feature cards, drawn in a 100 x 100 box. */
function Icon({ name }: { name: string }) {
  const f = {
    fill: "#fff",
    stroke: INK,
    strokeWidth: 6,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };
  switch (name) {
    case "globe":
      return (
        <g {...f} fill="#bfe3ef">
          <circle cx={50} cy={50} r={34} />
          <ellipse cx={50} cy={50} rx={14} ry={34} fill="none" />
          <path d="M16 50 H84 M24 30 H76 M24 70 H76" fill="none" />
        </g>
      );
    case "chart":
      return (
        <g {...f}>
          <rect x={18} y={54} width={16} height={28} fill="#f6d98a" />
          <rect x={42} y={36} width={16} height={46} fill="#34d399" />
          <rect x={66} y={18} width={16} height={64} fill="#0f766e" />
        </g>
      );
    case "bag":
      return (
        <g {...f}>
          <path d="M24 38 H76 L82 82 H18Z" fill="#f2a68e" />
          <path d="M38 38 V30 a12 12 0 0 1 24 0 V38" fill="none" />
        </g>
      );
    case "scooter":
      return (
        <g {...f}>
          <circle cx={26} cy={72} r={11} fill="#cfd8dc" />
          <circle cx={78} cy={72} r={11} fill="#cfd8dc" />
          <path d="M26 72 H60 L52 40 H38 M60 72 L74 44 H84 M70 44 L66 34" fill="none" />
          <rect x={30} y={22} width={24} height={20} rx={4} fill="#34d399" />
        </g>
      );
    case "chat":
      return (
        <g {...f}>
          <path d="M18 26 H82 V66 H48 L30 82 V66 H18Z" fill="#7be0a1" />
          <path
            d="M38 40 q4 12 18 16 l6 -6 -8 -4 -4 4 q-6 -4 -8 -10 l4 -4 -4 -8z"
            fill="#fff"
            strokeWidth={4}
          />
        </g>
      );
    case "users":
      return (
        <g {...f}>
          <circle cx={36} cy={36} r={12} fill="#f4c89a" />
          <path d="M14 78 q0 -26 22 -26 q22 0 22 26Z" fill="#6fa8dc" />
          <circle cx={68} cy={40} r={10} fill="#f4c89a" />
          <path d="M52 78 q2 -20 18 -20 q16 0 16 20Z" fill="#e0647f" />
        </g>
      );
    case "kitchen":
      return (
        <g {...f}>
          <path d="M26 44 C14 40 18 22 34 26 C38 14 62 14 66 26 C82 22 86 40 74 44Z" fill="#fff" />
          <rect x={28} y={44} width={44} height={36} rx={4} fill="#fff" />
        </g>
      );
    default:
      return (
        <g {...f}>
          <circle cx={50} cy={50} r={30} fill="#34d399" />
        </g>
      );
  }
}

/** A feature card: icon on the right (the film reads right to left), label, optional PRO tag. */
function CardItem({ it, w, since }: { it: Item; w: number; since: number }) {
  const h = w * 0.3;
  const pop = EASE_IN_OUT(clamp01(since / 0.25));
  return (
    <g transform={`scale(${0.85 + 0.15 * pop})`}>
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={h * 0.28}
        fill="#fff"
        stroke={INK}
        strokeWidth={8}
      />
      <circle
        cx={w / 2 - h * 0.62}
        cy={0}
        r={h * 0.38}
        fill="#d1fae5"
        stroke={INK}
        strokeWidth={6}
      />
      <g
        transform={`translate(${w / 2 - h * 0.62 - h * 0.3} ${-h * 0.3}) scale(${(h * 0.6) / 100})`}
      >
        <Icon name={it.icon ?? ""} />
      </g>
      <text
        x={w / 2 - h * 1.2}
        y={it.sub ? -h * 0.04 : h * 0.1}
        textAnchor="start"
        fontSize={Math.min(
          h * 0.3,
          (w - h * 1.2 - 30) / (Math.max(1, (it.label ?? "").length) * 0.56),
        )}
        fontWeight={800}
        fill={INK}
        direction="rtl"
        style={{ fontFamily: "'IBM Plex Sans Arabic','Geeza Pro',Inter,sans-serif" }}
      >
        {it.label}
      </text>
      {it.sub ? (
        <text
          x={w / 2 - h * 1.2}
          y={h * 0.3}
          textAnchor="start"
          fontSize={h * 0.19}
          fontWeight={600}
          fill="#5b6b66"
          direction="rtl"
          style={{ fontFamily: "'IBM Plex Sans Arabic','Geeza Pro',Inter,sans-serif" }}
        >
          {it.sub}
        </text>
      ) : null}
      {it.pro ? (
        <g transform={`translate(${-w / 2 + h * 0.18} ${-h / 2 - h * 0.12})`}>
          <rect
            width={h * 0.7}
            height={h * 0.3}
            rx={h * 0.15}
            fill="#f59e0b"
            stroke={INK}
            strokeWidth={5}
          />
          <text
            x={h * 0.35}
            y={h * 0.22}
            textAnchor="middle"
            fontSize={h * 0.18}
            fontWeight={900}
            fill="#fff"
            style={{ fontFamily: LATIN }}
          >
            PRO
          </text>
        </g>
      ) : null}
    </g>
  );
}

/** The owner's dashboard: a menu list where a price is edited and an item is marked sold out. */
function DashboardItem({ screen, since }: { screen: string; since: number }) {
  const rows = [
    { name: "Caesar Salad", price: "EGP 85" },
    { name: "Grilled Chicken", price: screen === "a" ? "EGP 120" : "EGP 135", hot: screen !== "a" },
    { name: "Chocolate Cake", price: "EGP 60", sold: screen === "c" },
    { name: "Mint Lemonade", price: "EGP 45" },
  ];
  const flash = screen === "b" ? clamp01(1 - since / 0.6) : 0;
  return (
    <g direction="ltr">
      <rect
        x={-470}
        y={-700}
        width={940}
        height={1400}
        rx={40}
        fill="#1d262c"
        stroke={INK}
        strokeWidth={10}
      />
      <rect x={-440} y={-670} width={880} height={1340} rx={20} fill="#f4f6f7" />
      <rect x={-440} y={-670} width={880} height={130} rx={20} fill="#0f766e" />
      <text
        x={-400}
        y={-585}
        fontSize={60}
        fontWeight={800}
        fill="#fff"
        style={{ fontFamily: LATIN }}
      >
        Menu items
      </text>
      <text
        x={400}
        y={-585}
        textAnchor="end"
        fontSize={44}
        fontWeight={700}
        fill="#a7f3d0"
        style={{ fontFamily: LATIN }}
      >
        Dashboard
      </text>
      {rows.map((r, i) => {
        const y = -490 + i * 250;
        return (
          <g key={i}>
            <rect
              x={-410}
              y={y}
              width={820}
              height={210}
              rx={26}
              fill="#fff"
              stroke={r.hot ? "#059669" : "#cfd8dc"}
              strokeWidth={r.hot ? 8 : 3}
            />
            {r.hot ? (
              <rect
                x={-410}
                y={y}
                width={820}
                height={210}
                rx={26}
                fill="#34d399"
                opacity={0.35 * flash}
              />
            ) : null}
            <text
              x={-370}
              y={y + 92}
              fontSize={56}
              fontWeight={700}
              fill={r.sold ? "#9aa5ab" : "#1f2a30"}
              style={{ fontFamily: LATIN }}
            >
              {r.name}
            </text>
            <text
              x={-370}
              y={y + 168}
              fontSize={50}
              fontWeight={800}
              fill={r.hot ? "#059669" : "#5b6b66"}
              style={{ fontFamily: LATIN }}
            >
              {r.price}
            </text>
            {i === 2 ? (
              <g>
                <rect
                  x={150}
                  y={y + 62}
                  width={220}
                  height={90}
                  rx={45}
                  fill={r.sold ? "#e5383b" : "#10b981"}
                />
                <circle cx={r.sold ? 192 : 328} cy={y + 107} r={36} fill="#fff" />
              </g>
            ) : null}
            {r.sold ? (
              <text
                x={370}
                y={y + 190}
                textAnchor="end"
                fontSize={42}
                fontWeight={800}
                fill="#e5383b"
                style={{ fontFamily: LATIN }}
              >
                Sold out
              </text>
            ) : null}
          </g>
        );
      })}
      {screen !== "a" ? (
        <g opacity={clamp01(since / 0.2)}>
          <rect x={-250} y={600} width={500} height={90} rx={45} fill="#059669" />
          <text
            x={0}
            y={662}
            textAnchor="middle"
            fontSize={50}
            fontWeight={800}
            fill="#fff"
            style={{ fontFamily: LATIN }}
          >
            Saved
          </text>
        </g>
      ) : null}
    </g>
  );
}

const LATIN = "'Inter','Helvetica Neue',Arial,sans-serif";

/** What a phone shows: a QR to scan, the menu with the order highlighted, or the sent confirmation. */
function PhoneScreen({
  screen,
  s,
  dish,
  since,
}: {
  screen: string;
  s: number;
  dish: string;
  since: number;
}) {
  const fs = s * 0.045;
  const w = s * 0.46;
  const top = -s * 0.42;
  if (screen === "qr") {
    const sweep = ((since * 1.4) % 1) * s * 0.5;
    return (
      <g>
        <g transform={`scale(${s / 520})`}>
          <QR s={190} />
        </g>
        <rect
          x={-w / 2 + 8}
          y={-s * 0.26 + sweep}
          width={w - 16}
          height={s * 0.012}
          fill="#14b8a6"
          opacity={0.9}
        />
        <text
          x={0}
          y={s * 0.36}
          textAnchor="middle"
          fontSize={fs * 1.1}
          fontWeight={700}
          fill="#0f766e"
          style={{ fontFamily: LATIN }}
        >
          Scan to order
        </text>
      </g>
    );
  }
  if (screen === "sent") {
    const pop = clamp01(since / 0.25);
    return (
      <g transform={`scale(${0.6 + 0.4 * pop})`}>
        <circle cx={0} cy={-s * 0.05} r={s * 0.14} fill="#059669" />
        <path
          d={`M${-s * 0.07} ${-s * 0.05} l${s * 0.05} ${s * 0.06} l${s * 0.1} ${-s * 0.12}`}
          fill="none"
          stroke="#fff"
          strokeWidth={s * 0.03}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text
          x={0}
          y={s * 0.22}
          textAnchor="middle"
          fontSize={fs * 1.3}
          fontWeight={800}
          fill="#0f766e"
          style={{ fontFamily: LATIN }}
        >
          Order sent
        </text>
      </g>
    );
  }
  const rows = ["Caesar Salad", "Grilled Chicken", dish, "Chocolate Cake"];
  const lines = wrap(dish, 14);
  const pick = since > 0.9;
  return (
    <g>
      <rect x={-w / 2} y={top} width={w} height={s * 0.09} fill="#0f766e" />
      <text
        x={0}
        y={top + s * 0.06}
        textAnchor="middle"
        fontSize={fs * 1.2}
        fontWeight={800}
        fill="#fff"
        style={{ fontFamily: LATIN }}
      >
        Menu
      </text>
      {rows.map((r, i) => {
        const y = top + s * 0.12 + i * s * 0.17;
        const hot = i === 2;
        return (
          <g key={i}>
            <rect
              x={-w / 2 + 8}
              y={y}
              width={w - 16}
              height={s * 0.15}
              rx={10}
              fill={hot && pick ? "#d1fae5" : "#fff"}
              stroke={hot && pick ? "#059669" : "#cfd8dc"}
              strokeWidth={hot && pick ? 4 : 2}
            />
            {hot ? (
              <g>
                {lines.slice(0, 3).map((ln, li) => (
                  <text
                    key={li}
                    x={-w / 2 + 20}
                    y={y + s * (0.05 + li * 0.04)}
                    fontSize={fs * 0.66}
                    fontWeight={700}
                    fill="#1f2a30"
                    style={{ fontFamily: LATIN }}
                  >
                    {ln}
                  </text>
                ))}
              </g>
            ) : (
              <text
                x={-w / 2 + 20}
                y={y + s * 0.095}
                fontSize={fs * 0.9}
                fontWeight={600}
                fill="#1f2a30"
                style={{ fontFamily: LATIN }}
              >
                {r}
              </text>
            )}
          </g>
        );
      })}
      {pick ? (
        <g>
          <rect
            x={-w / 2 + 14}
            y={s * 0.33}
            width={w - 28}
            height={s * 0.075}
            rx={12}
            fill="#059669"
          />
          <text
            x={0}
            y={s * 0.385}
            textAnchor="middle"
            fontSize={fs}
            fontWeight={800}
            fill="#fff"
            style={{ fontFamily: LATIN }}
          >
            Order Now
          </text>
        </g>
      ) : null}
    </g>
  );
}

/** The kitchen tablet: waiting, then a new ticket pops in. */
function TabletScreen({
  screen,
  s,
  dish,
  table,
  since,
}: {
  screen: string;
  s: number;
  dish: string;
  table: string;
  since: number;
}) {
  const w = s * 1.1;
  const h = s * 0.74;
  const fs = s * 0.05;
  const words = wrap(dish, 14);
  const pop = clamp01(since / 0.3);
  return (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={s * 0.1} fill="#0f766e" />
      <text
        x={-w / 2 + 20}
        y={-h / 2 + s * 0.07}
        fontSize={fs * 1.1}
        fontWeight={800}
        fill="#fff"
        style={{ fontFamily: LATIN }}
      >
        KITCHEN
      </text>
      {screen === "ticket" ? (
        <g transform={`translate(0 ${(1 - pop) * -40}) scale(${0.9 + 0.1 * pop})`} opacity={pop}>
          <rect
            x={-w / 2 + 24}
            y={-h / 2 + s * 0.16}
            width={w * 0.52}
            height={h * 0.66}
            rx={14}
            fill="#fff7d6"
            stroke="#b58900"
            strokeWidth={5}
          />
          <text
            x={-w / 2 + 44}
            y={-h / 2 + s * 0.26}
            fontSize={fs * 0.95}
            fontWeight={800}
            fill="#3a2218"
            style={{ fontFamily: LATIN }}
          >
            {table}
          </text>
          {words.slice(0, 4).map((ln, i) => (
            <text
              key={i}
              x={-w / 2 + 44}
              y={-h / 2 + s * 0.36 + i * fs * 1.25}
              fontSize={fs * 1.05}
              fontWeight={700}
              fill="#1f2a30"
              style={{ fontFamily: LATIN }}
            >
              {ln}
            </text>
          ))}
          <rect
            x={w / 2 - 190}
            y={-h / 2 + s * 0.17}
            width={110}
            height={44}
            rx={22}
            fill={Math.floor(since * 3) % 2 ? "#059669" : "#10b981"}
          />
          <text
            x={w / 2 - 135}
            y={-h / 2 + s * 0.17 + 31}
            textAnchor="middle"
            fontSize={fs * 0.9}
            fontWeight={800}
            fill="#fff"
            style={{ fontFamily: LATIN }}
          >
            NEW
          </text>
        </g>
      ) : (
        <text
          x={0}
          y={s * 0.05}
          textAnchor="middle"
          fontSize={fs}
          fill="#7b8a93"
          style={{ fontFamily: LATIN }}
        >
          Waiting for orders...
        </text>
      )}
    </g>
  );
}

/** The time of the first keyframe that carries this screen name, so a screen can animate from when it began. */
const firstKeyOf = (keys: Key[] | undefined, screen: unknown): number | undefined =>
  (keys ?? []).find((k) => k.screen === screen)?.t;

function ItemView({ it, t }: { it: Item; t: number }) {
  const [k0, k1, k] = around(it.keys ?? [{ t: 0 }], t);
  const o = mix(num(k0.o, 1), num(k1.o, 1), k);
  if (o <= 0.001) return null;
  const x = mix(num(k0.x, it.x), num(k1.x, it.x), k);
  const y = mix(num(k0.y, it.y), num(k1.y, it.y), k);
  const rot = mix(num(k0.rot, it.rot ?? 0), num(k1.rot, it.rot ?? 0), k);
  const sc = mix(num(k0.s, 1), num(k1.s, 1), k);
  const s = it.size ?? 220;
  return (
    <g opacity={o} transform={`translate(${x} ${y}) rotate(${rot}) scale(${sc})`}>
      {it.type === "qr" ? <QR s={s} /> : null}
      {it.type === "menu" || it.type === "paper" ? (
        <g>
          <path
            d={`M${-s / 2} ${-s * 0.7} L${s / 2} ${-s * 0.7} L${s / 2 - 8} ${s * 0.1} L${s / 2} ${s * 0.7} L${-s / 2 + 10} ${s * 0.7} L${-s / 2} ${s * 0.2}Z`}
            fill="#f7efdc"
            stroke={INK}
            strokeWidth={6}
            strokeLinejoin="round"
          />
          {Array.from({ length: 6 }).map((_, i) => (
            <path
              key={i}
              d={`M${-s / 2 + 28} ${-s * 0.5 + i * s * 0.18} H${s / 2 - 36 - (i % 3) * 20}`}
              stroke="#8a7a60"
              strokeWidth={8}
              strokeLinecap="round"
            />
          ))}
          {it.type === "menu" ? (
            <ellipse
              cx={s * 0.12}
              cy={s * 0.18}
              rx={s * 0.2}
              ry={s * 0.14}
              fill="#9a5f36"
              opacity={0.55}
            />
          ) : null}
        </g>
      ) : null}
      {it.type === "phone" ? (
        <g>
          <rect
            x={-s * 0.28}
            y={-s * 0.5}
            width={s * 0.56}
            height={s}
            rx={22}
            fill="#26323a"
            stroke={INK}
            strokeWidth={6}
          />
          <rect
            x={-s * 0.23}
            y={-s * 0.42}
            width={s * 0.46}
            height={s * 0.84}
            rx={12}
            fill="#f4fbf8"
          />
          <g direction="ltr">
            <PhoneScreen
              screen={String(k0.screen ?? "qr")}
              s={s}
              dish={it.text ?? "Gnocchi Bruschetta"}
              since={t - (firstKeyOf(it.keys, k0.screen) ?? 0)}
            />
          </g>
        </g>
      ) : null}
      {it.type === "card" ? (
        <CardItem
          it={it}
          w={s}
          since={t - ((it.keys ?? []).find((q) => num(q.o, 1) > 0)?.t ?? 0)}
        />
      ) : null}
      {it.type === "dashboard" ? (
        <g transform={`scale(${s / 1500})`}>
          <DashboardItem
            screen={String(k0.screen ?? "a")}
            since={t - (firstKeyOf(it.keys, k0.screen) ?? 0)}
          />
        </g>
      ) : null}
      {it.type === "tablet" ? (
        <g>
          <rect
            x={-s * 0.6}
            y={-s * 0.42}
            width={s * 1.2}
            height={s * 0.84}
            rx={26}
            fill="#1d262c"
            stroke={INK}
            strokeWidth={7}
          />
          <rect
            x={-s * 0.55}
            y={-s * 0.37}
            width={s * 1.1}
            height={s * 0.74}
            rx={10}
            fill="#f4f6f7"
          />
          <g direction="ltr">
            <TabletScreen
              screen={String(k0.screen ?? "idle")}
              s={s}
              dish={it.text ?? "Gnocchi Bruschetta"}
              table="TABLE 5"
              since={t - (firstKeyOf(it.keys, "ticket") ?? 0)}
            />
          </g>
        </g>
      ) : null}
    </g>
  );
}

type Bubble = {
  t: number;
  dur: number;
  text: string;
  x: number;
  y: number;
  dir?: "rtl" | "ltr";
  size?: number;
  tone?: string;
  thought?: boolean;
};

function BubbleView({ b, t }: { b: Bubble; t: number }) {
  const local = t - b.t;
  if (local < 0 || local > b.dur) return null;
  const pop = EASE_IN_OUT(clamp01(local / 0.18));
  const out = clamp01((b.dur - local) / 0.12);
  const size = b.size ?? 64;
  // "|" breaks the text into lines.
  const lines = (b.text ?? "").split("|");
  const longest = Math.max(...lines.map((l) => l.length));
  const w = b.icon ? 330 : Math.max(220, longest * size * 0.55 + 90);
  const h = b.icon ? 250 : size * (1.25 * lines.length + 0.65);
  const font = "'IBM Plex Sans Arabic','Geeza Pro','Segoe UI',Inter,sans-serif";
  const fill = b.tone ?? "#fff";
  const label = lines.map((ln, i) => (
    <text
      key={i}
      x={0}
      y={-h / 2 + size * (1.15 + 1.25 * i)}
      textAnchor="middle"
      fontSize={size}
      fontWeight={800}
      fill={INK}
      direction={b.dir ?? "rtl"}
      style={{ fontFamily: font }}
    >
      {ln}
    </text>
  ));
  if (b.banner) {
    // A rounded on-screen text card in the brand colour.
    const bw = Math.max(300, longest * size * 0.56 + 120);
    const rise = (1 - pop) * 30;
    return (
      <g transform={`translate(${b.x} ${b.y + rise}) scale(${out})`} opacity={pop}>
        <rect
          x={-bw / 2}
          y={-size * 0.95}
          width={bw}
          height={size * 1.9}
          rx={size * 0.5}
          fill="#059669"
          stroke={INK}
          strokeWidth={7}
        />
        <text
          x={0}
          y={size * 0.33}
          textAnchor="middle"
          fontSize={size}
          fontWeight={800}
          fill="#fff"
          direction={b.dir ?? "rtl"}
          style={{ fontFamily: font }}
        >
          {b.text}
        </text>
      </g>
    );
  }
  if (b.thought) {
    // A cloud with small circles trailing down to the thinker's head.
    const bumps = Math.max(8, Math.round(w / 80));
    return (
      <g transform={`translate(${b.x} ${b.y}) scale(${pop * out})`}>
        <g fill={fill} stroke={INK} strokeWidth={7}>
          <circle cx={-w * 0.12} cy={h / 2 + 100} r={14} />
          <circle cx={-w * 0.16} cy={h / 2 + 62} r={22} />
          <circle cx={-w * 0.2} cy={h / 2 + 26} r={32} />
          {Array.from({ length: bumps }).map((_, i) => {
            const a = (i / bumps) * Math.PI * 2;
            return (
              <ellipse
                key={i}
                cx={Math.cos(a) * (w / 2 - 6)}
                cy={Math.sin(a) * (h / 2 - 4)}
                rx={w / 5.5}
                ry={h / 3}
              />
            );
          })}
        </g>
        <ellipse cx={0} cy={0} rx={w / 2} ry={h / 2 + 2} fill={fill} />
        {b.icon === "mute" ? (
          <g stroke={INK} strokeWidth={9} strokeLinejoin="round" strokeLinecap="round">
            <path d="M-70 -28 h38 l52 -42 v140 l-52 -42 h-38z" fill="#7b868e" />
            <path d="M44 -34 q26 34 0 68 M72 -56 q44 56 0 112" fill="none" opacity={0.55} />
            <path d="M-86 -86 L96 96 M96 -86 L-86 96" stroke="#e5383b" strokeWidth={20} />
          </g>
        ) : (
          label
        )}
      </g>
    );
  }
  return (
    <g transform={`translate(${b.x} ${b.y}) scale(${pop * out})`}>
      <path
        d={`M${-w / 2} ${-h / 2} h${w} a30 30 0 0 1 30 30 v${h - 60} a30 30 0 0 1 -30 30 h${-w / 2 + 30} l-24 40 l-6 -40 h${-w / 2 + 0} a30 30 0 0 1 -30 -30 v${-(h - 60)} a30 30 0 0 1 30 -30z`}
        fill={fill}
        stroke={INK}
        strokeWidth={7}
        strokeLinejoin="round"
      />
      {label}
    </g>
  );
}

export type PuppetProps = {
  set: SetName;
  camera: Key[];
  actors: Actor[];
  crowd?: Crowd;
  items?: Item[];
  bubbles?: Bubble[];
  shake?: Array<{ t: number; dur: number; amp: number }>;
  tint?: string;
  /** Paper grain over the picture. */
  grain?: boolean;
  /** The branded end card fading in over a blurred, dimmed scene. */
  endcard?: { t: number; title: string; sub: string; cta: string };
};

export const Puppet: React.FC<PuppetProps> = ({
  set,
  camera,
  actors,
  crowd,
  items,
  bubbles,
  shake,
  tint,
  grain,
  endcard,
}) => {
  const { t } = useScene();
  const [c0, c1, ck] = around(camera ?? [{ t: 0 }], t);
  const cam = {
    x: mix(num(c0.x, 540), num(c1.x, 540), ck),
    y: mix(num(c0.y, 960), num(c1.y, 960), ck),
    z: mix(num(c0.z, 1), num(c1.z, 1), ck),
  };
  const sh = (shake ?? []).reduce(
    (s, e) => (t >= e.t && t <= e.t + e.dur ? s + e.amp * (1 - (t - e.t) / e.dur) : s),
    0,
  );
  const jx = sh * Math.sin(t * 90);
  const jy = sh * Math.cos(t * 77);
  const layer = (depth: number): string => {
    const z = 1 + (cam.z - 1) * depth;
    const fx = 540 + (cam.x - 540) * depth;
    const fy = 960 + (cam.y - 960) * depth;
    return `translate(${540 + jx} ${960 + jy}) scale(${z}) translate(${-fx} ${-fy})`;
  };
  const layers = layersOf(set);
  const stage = (
    <g transform={layer(1)}>
      {crowd ? <CrowdView c={crowd} t={t} /> : null}
      {[...actors]
        .sort((a, b) => (a.y ?? GROUND) - (b.y ?? GROUND))
        .map((a) => (
          <ActorView key={a.id} a={a} t={t} />
        ))}
      {foregroundOf(set)}
      {(items ?? []).map((it) => (
        <ItemView key={it.id} it={it} t={t} />
      ))}
      {(bubbles ?? []).map((b, i) => (
        <BubbleView key={i} b={b} t={t} />
      ))}
    </g>
  );
  const endK = endcard ? EASE_IN_OUT(clamp01((t - endcard.t) / 0.7)) : 0;
  return (
    <AbsoluteFill style={{ background: "#f6e6b4" }}>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1080 1920"
        preserveAspectRatio="xMidYMid slice"
        style={{ filter: endK ? `blur(${endK * 14}px) brightness(${1 - endK * 0.55})` : undefined }}
      >
        {layers.map((l, i) => (
          <g key={i} transform={layer(l.depth)}>
            {l.node}
          </g>
        ))}
        {stage}
        {tint ? <rect width={1080} height={1920} fill={tint} opacity={0.18} /> : null}
        {grain ? (
          <g style={{ mixBlendMode: "multiply" }}>
            <filter id="paper" x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.9"
                numOctaves={2}
                seed={7}
                result="n"
              />
              <feColorMatrix
                in="n"
                type="matrix"
                values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.15  0 0 0 0.5 -0.12"
              />
            </filter>
            <rect width={1080} height={1920} filter="url(#paper)" opacity={0.55} />
          </g>
        ) : null}
      </svg>
      {endcard && endK > 0 ? (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: endK }}>
          <div
            style={{
              transform: `translateY(${(1 - endK) * 40}px) scale(${0.94 + 0.06 * endK})`,
              textAlign: "center",
              fontFamily: "'IBM Plex Sans Arabic','Geeza Pro',Inter,sans-serif",
            }}
          >
            <div
              style={{
                fontSize: 150,
                fontWeight: 900,
                color: "#fff",
                letterSpacing: -4,
                lineHeight: 1,
              }}
            >
              {endcard.title}
            </div>
            <div
              style={{
                width: 260,
                height: 12,
                background: "#10b981",
                borderRadius: 6,
                margin: "34px auto",
              }}
            />
            <div style={{ fontSize: 74, fontWeight: 800, color: "#d1fae5", direction: "ltr" }}>
              {endcard.sub}
            </div>
            <div
              style={{
                marginTop: 56,
                display: "inline-block",
                fontSize: 58,
                fontWeight: 800,
                color: "#052e2b",
                background: "#34d399",
                padding: "26px 56px",
                borderRadius: 60,
              }}
            >
              {endcard.cta}
            </div>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
