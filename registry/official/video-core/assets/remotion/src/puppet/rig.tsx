// A flat 2D character drawn from code: one rig, many looks. Pure drawing: every frame depends only on the
// numbers it is given (pose angles, face values), so the same data always renders the same picture.
// Local units: the character's feet are at (0,0) and it stands about 700 units tall (up is negative y).
import React from "react";

export type Look = {
  skin: string;
  hair: string;
  hairStyle: "quiff" | "bun" | "bald" | "short" | "hijab" | "curly" | "bob";
  shirt: string;
  pants: string;
  shoes?: string;
  mustache?: boolean;
  stubble?: boolean;
  glasses?: boolean;
  earrings?: boolean;
  apron?: string;
  bag?: string;
  headwrap?: string;
  /** A chef's tall white hat. */
  toque?: boolean;
  /** A flat silhouette: everything in one colour (used for crowds). */
  flat?: string;
  build?: number;
};

/** Arm angles in degrees: shoulder from "straight down" (90 = out sideways, 180 = straight up), elbow bends further up. */
export type Arm = [number, number];
export type Pose = { l: Arm; r: Arm };
export const POSES: Record<string, Pose> = {
  idle: { l: [7, 22], r: [7, 22] },
  up: { l: [128, 40], r: [128, 40] },
  cheer: { l: [158, 18], r: [158, 18] },
  point: { l: [8, 24], r: [78, 20] },
  hips: { l: [34, -120], r: [34, -120] },
  wave: { l: [8, 24], r: [128, 55] },
  hold: { l: [38, 100], r: [38, 100] },
  shrug: { l: [22, 88], r: [22, 88] },
  facepalm: { l: [8, 24], r: [30, 140] },
  plead: { l: [36, 118], r: [36, 118] },
  carry: { l: [16, 60], r: [52, 96] },
  explain: { l: [14, 40], r: [58, 70] },
};

/** Face values blended between keyframes: brow tilt, brow height, lid closure, mouth shape weights. */
export type Face = {
  brow: number; // degrees, positive = inner ends down (angry)
  browY: number; // positive = raised
  lid: number; // 0 open .. 1 shut
  smile: number; // -1 sad .. 1 big smile
  open: number; // 0 closed .. 1 shouting
};
export const EMOTIONS: Record<string, Face> = {
  neutral: { brow: 0, browY: 0, lid: 0, smile: 0.1, open: 0 },
  happy: { brow: -6, browY: 6, lid: 0.1, smile: 0.9, open: 0.15 },
  angry: { brow: 22, browY: -4, lid: 0.15, smile: -0.6, open: 0.5 },
  shock: { brow: -10, browY: 14, lid: 0, smile: -0.1, open: 0.8 },
  sad: { brow: -16, browY: 0, lid: 0.2, smile: -0.8, open: 0.05 },
  relieved: { brow: -8, browY: 4, lid: 0.55, smile: 0.8, open: 0.1 },
  tired: { brow: -6, browY: -6, lid: 0.5, smile: -0.2, open: 0.05 },
  shout: { brow: 16, browY: 2, lid: 0.1, smile: -0.4, open: 1 },
};

const INK = "#3a2218";
const SW = 7;

const polar = (x: number, y: number, len: number, deg: number, sx: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [x + sx * len * Math.sin(a), y + len * Math.cos(a)];
};

/** A tapered limb between two points as a closed shape, `w0` wide at the start and `w1` at the end. */
function limb(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number): string {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.hypot(dx, dy) || 1;
  const nx = (-dy / n) * 0.5;
  const ny = (dx / n) * 0.5;
  return `M${x0 + nx * w0} ${y0 + ny * w0} L${x1 + nx * w1} ${y1 + ny * w1} L${x1 - nx * w1} ${y1 - ny * w1} L${x0 - nx * w0} ${y0 - ny * w0}Z`;
}

function Arm({
  at,
  side,
  arm,
  look,
}: {
  at: [number, number];
  side: 1 | -1;
  arm: Arm;
  look: Look;
}) {
  const k = look.build ?? 1;
  const sleeve = look.flat ?? look.shirt;
  const skin = look.flat ?? look.skin;
  const [sx, sy] = at;
  const [ex, ey] = polar(sx, sy, 118 * k, arm[0], side);
  const [wx, wy] = polar(ex, ey, 104 * k, arm[0] + arm[1], side);
  const ang = ((arm[0] + arm[1]) * Math.PI) / 180;
  // The hand points along the forearm; the thumb sits on the inner side.
  const hx = wx + side * Math.sin(ang) * 22 * k;
  const hy = wy + Math.cos(ang) * 22 * k;
  const rot = (Math.atan2(hy - wy, hx - wx) * 180) / Math.PI;
  return (
    <g strokeLinecap="round" strokeLinejoin="round" stroke={INK} strokeWidth={SW}>
      <path d={limb(sx, sy, ex, ey, 50 * k, 40 * k)} fill={sleeve} />
      <circle cx={ex} cy={ey} r={20 * k} fill={sleeve} stroke="none" />
      <path d={limb(ex, ey, wx, wy, 40 * k, 31 * k)} fill={sleeve} />
      <circle cx={sx} cy={sy} r={25 * k} fill={sleeve} stroke="none" />
      <g transform={`translate(${wx} ${wy}) rotate(${rot - 0})`}>
        <ellipse cx={22 * k} cy={0} rx={27 * k} ry={21 * k} fill={skin} />
        <ellipse
          cx={14 * k}
          cy={side * -17 * k}
          rx={13 * k}
          ry={9 * k}
          fill={skin}
          transform={`rotate(${side * -30} ${14 * k} ${side * -17 * k})`}
        />
      </g>
    </g>
  );
}

function Hair({ look }: { look: Look }) {
  const c = look.flat ? look.flat : look.hair;
  switch (look.hairStyle) {
    case "quiff":
      return (
        <g fill={c} stroke={INK} strokeWidth={SW} strokeLinejoin="round">
          <path d="M-96 -655 C-110 -760 -40 -800 20 -792 C80 -800 118 -740 96 -655 C70 -705 40 -716 -4 -708 C-44 -704 -76 -690 -96 -655Z" />
          <path d="M-20 -790 C10 -840 70 -830 84 -792 C60 -806 30 -800 -20 -790Z" />
        </g>
      );
    case "short":
      return (
        <path
          d="M-96 -655 C-104 -750 -50 -790 4 -790 C70 -790 110 -740 96 -655 C70 -700 20 -716 -20 -708 C-56 -702 -80 -688 -96 -655Z"
          fill={c}
          stroke={INK}
          strokeWidth={SW}
          strokeLinejoin="round"
        />
      );
    case "curly":
      return (
        <g fill={c} stroke={INK} strokeWidth={SW} strokeLinejoin="round">
          {Array.from({ length: 9 }).map((_, i) => {
            const a = Math.PI + (i / 8) * Math.PI;
            return (
              <circle
                key={i}
                cx={Math.cos(a) * 92}
                cy={-690 + Math.sin(a) * 96}
                r={i % 2 ? 34 : 40}
              />
            );
          })}
          <path d="M-96 -650 C-106 -740 -50 -770 4 -770 C64 -770 108 -736 96 -650 C80 -690 50 -700 20 -696 C-10 -716 -60 -704 -96 -650Z" />
          {[-50, -10, 34, 66].map((x, i) => (
            <circle key={`f${i}`} cx={x} cy={-712 + (i % 2) * 8} r={20} />
          ))}
        </g>
      );
    case "bob":
      return (
        <g fill={c} stroke={INK} strokeWidth={SW} strokeLinejoin="round">
          {/* shoulder-length sides that frame the face without covering it */}
          <path d="M-100 -668 C-120 -600 -116 -540 -96 -496 L-52 -500 C-70 -540 -72 -600 -70 -664Z" />
          <path d="M100 -668 C120 -600 116 -540 96 -496 L52 -500 C70 -540 72 -600 70 -664Z" />
          <path d="M-100 -650 C-114 -764 -52 -800 4 -800 C70 -800 118 -762 100 -650 C84 -692 56 -706 30 -712 C10 -690 -40 -690 -60 -714 C-84 -702 -96 -682 -100 -650Z" />
        </g>
      );
    case "bun":
      return (
        <g fill={c} stroke={INK} strokeWidth={SW} strokeLinejoin="round">
          <circle cx={4} cy={-815} r={50} />
          <path d="M-98 -650 C-112 -770 -50 -800 4 -800 C70 -800 116 -762 98 -650 C92 -700 60 -716 30 -722 C10 -690 -40 -690 -60 -718 C-84 -706 -94 -684 -98 -650Z" />
        </g>
      );
    case "hijab":
      return (
        <g
          fill={look.flat ?? look.headwrap ?? "#f2e6c9"}
          stroke={INK}
          strokeWidth={SW}
          strokeLinejoin="round"
        >
          <path d="M-112 -620 C-130 -770 -50 -810 4 -810 C70 -810 134 -760 112 -620 C112 -560 120 -520 130 -500 L-130 -500 C-114 -530 -112 -570 -112 -620Z" />
          <ellipse cx={0} cy={-640} rx={86} ry={96} fill={look.flat ?? look.skin} />
        </g>
      );
    default:
      return null;
  }
}

/** The mouth: `open` 0..1, `smile` -1..1. */
function Mouth({ face, color }: { face: Face; color: string }) {
  const y = -588;
  const w = 34 + 14 * Math.max(0, face.smile) + 10 * face.open;
  const curve = 30 * face.smile;
  if (face.open < 0.12) {
    return (
      <path
        d={`M${-w} ${y} Q0 ${y + curve + 6} ${w} ${y}`}
        fill="none"
        stroke={INK}
        strokeWidth={SW}
        strokeLinecap="round"
      />
    );
  }
  const h = 10 + 62 * face.open;
  return (
    <g>
      <path
        d={`M${-w} ${y} Q0 ${y - 8 + curve * 0.4} ${w} ${y} Q${w * 0.9} ${y + h} 0 ${y + h} Q${-w * 0.9} ${y + h} ${-w} ${y}Z`}
        fill={color}
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      {face.open > 0.35 ? (
        <ellipse cx={0} cy={y + h * 0.72} rx={w * 0.5} ry={h * 0.2} fill="#e8707a" />
      ) : null}
    </g>
  );
}

export type PersonProps = {
  look: Look;
  pose: Pose;
  face: Face;
  /** Where the eyes look, -1..1 on each axis. */
  gaze?: [number, number];
  /** Body lean in degrees (forward is positive) and head tilt in degrees. */
  lean?: number;
  tilt?: number;
  /** 0..1 chance-free blink value for this frame (1 = eyes shut). */
  blink?: number;
  /** Vertical squash of the whole body (1 = normal), used for bounces. */
  squash?: number;
  flip?: boolean;
  /** Holding a prop in the hands: drawn by the caller over the figure. */
};

export const Person: React.FC<PersonProps> = ({
  look,
  pose,
  face,
  gaze = [0, 0],
  lean = 0,
  tilt = 0,
  blink = 0,
  squash = 1,
  flip,
}) => {
  const flat = look.flat;
  const skin = flat ?? look.skin;
  const shirt = flat ?? look.shirt;
  const pants = flat ?? look.pants;
  const k = look.build ?? 1;
  const lid = Math.min(1, Math.max(face.lid, blink));
  const eyeH = 26 * (1 - 0.92 * lid);
  const [gx, gy] = gaze;
  const browLine = (side: 1 | -1) => {
    // Positive `brow` drops the inner end (angry); negative lifts it (sad, shocked).
    const cx = side * 36;
    const y = -690 - face.browY;
    const d = face.brow * 0.8;
    return `M${cx + side * 26} ${y - d} L${cx - side * 26} ${y + d}`;
  };
  return (
    <g transform={`${flip ? "scale(-1,1)" : ""} scale(1,${squash})`}>
      {/* legs */}
      <g stroke={INK} strokeWidth={SW} strokeLinejoin="round">
        <rect x={-64 * k} y={-250} width={56 * k} height={212} rx={22} fill={pants} />
        <rect x={8 * k} y={-250} width={56 * k} height={212} rx={22} fill={pants} />
        <path
          d={`M${-70 * k} -44 h62 q18 0 22 22 q0 20 -22 20 h-70 q-24 0 -20 -20 q4 -22 28 -22Z`}
          fill={flat ?? look.shoes ?? "#2a1d18"}
        />
        <path
          d={`M${8 * k} -44 h62 q18 0 22 22 q0 20 -22 20 h-70 q-24 0 -20 -20 q4 -22 28 -22Z`}
          fill={flat ?? look.shoes ?? "#2a1d18"}
          transform={`translate(${0} 0)`}
        />
      </g>
      <g transform="translate(0 96)">
        <g transform={`rotate(${lean} 0 -340)`}>
          {/* back arm (left) behind the torso */}
          <Arm at={[-84 * k, -528]} side={-1} arm={pose.l} look={look} />
          {/* torso: broad shoulders, a waist, soft hips */}
          <path
            d={`M${-100 * k} -330 C${-92 * k} -400 ${-98 * k} -480 ${-96 * k} -520 Q${-96 * k} -572 -48 -572 L48 -572 Q${96 * k} -572 ${96 * k} -520 C${98 * k} -480 ${92 * k} -400 ${100 * k} -330 Q0 -312 ${-100 * k} -330Z`}
            fill={shirt}
            stroke={INK}
            strokeWidth={SW}
            strokeLinejoin="round"
          />
          {!flat ? (
            <path
              d={`M${-98 * k} -352 Q0 -334 ${98 * k} -352`}
              fill="none"
              stroke={INK}
              strokeWidth={4}
              opacity={0.45}
            />
          ) : null}
          {look.apron && !flat ? (
            <g>
              <path
                d={`M${-62 * k} -540 L${62 * k} -540 L${74 * k} -318 Q0 -304 ${-74 * k} -318Z`}
                fill={look.apron}
                stroke={INK}
                strokeWidth={SW}
                strokeLinejoin="round"
              />
              <path
                d={`M${-62 * k} -540 L-30 -572 M${62 * k} -540 L30 -572`}
                stroke={INK}
                strokeWidth={6}
              />
              <rect
                x={-30 * k}
                y={-430}
                width={60 * k}
                height={50}
                rx={10}
                fill="none"
                stroke={INK}
                strokeWidth={4}
                opacity={0.5}
              />
            </g>
          ) : null}
          {!flat && !look.apron ? (
            <path
              d="M-34 -572 L0 -528 L34 -572"
              fill="#fff"
              fillOpacity={0.55}
              stroke={INK}
              strokeWidth={5}
              strokeLinejoin="round"
            />
          ) : null}
          {look.bag && !flat ? (
            <g>
              <path
                d={`M${-70 * k} -568 L${70 * k} -338`}
                stroke={INK}
                strokeWidth={20}
                strokeLinecap="round"
              />
              <path
                d={`M${-70 * k} -568 L${70 * k} -338`}
                stroke={look.bag}
                strokeWidth={10}
                strokeLinecap="round"
              />
              <rect
                x={44 * k}
                y={-372}
                width={80}
                height={64}
                rx={14}
                fill={look.bag}
                stroke={INK}
                strokeWidth={SW}
              />
            </g>
          ) : null}
          {/* neck + head */}
          <rect x={-26} y={-600} width={52} height={50} fill={skin} stroke={INK} strokeWidth={SW} />
          <g transform={`rotate(${tilt} 0 -600) translate(0 -600) scale(0.94) translate(0 600)`}>
            {look.hairStyle === "hijab" ? <Hair look={look} /> : null}
            {look.hairStyle !== "hijab" ? (
              <g>
                <ellipse
                  cx={-92}
                  cy={-636}
                  rx={16}
                  ry={26}
                  fill={skin}
                  stroke={INK}
                  strokeWidth={SW}
                />
                <ellipse
                  cx={92}
                  cy={-636}
                  rx={16}
                  ry={26}
                  fill={skin}
                  stroke={INK}
                  strokeWidth={SW}
                />
                <ellipse
                  cx={0}
                  cy={-640}
                  rx={92}
                  ry={102}
                  fill={skin}
                  stroke={INK}
                  strokeWidth={SW}
                />
              </g>
            ) : null}
            {look.hairStyle !== "hijab" ? <Hair look={look} /> : null}
            {look.earrings && !flat ? (
              <g fill="#e9b73c" stroke={INK} strokeWidth={4}>
                <circle cx={-92} cy={-596} r={11} />
                <circle cx={92} cy={-596} r={11} />
              </g>
            ) : null}
            {/* cheeks */}
            {!flat ? (
              <g fill="#ef7f6a" opacity={0.45}>
                <ellipse cx={-58} cy={-610} rx={22} ry={13} />
                <ellipse cx={58} cy={-610} rx={22} ry={13} />
              </g>
            ) : null}
            {/* eyes */}
            {[-1, 1].map((s) => (
              <g key={s}>
                <ellipse
                  cx={s * 36}
                  cy={-650}
                  rx={21}
                  ry={Math.max(2.5, eyeH)}
                  fill="#fff"
                  stroke={INK}
                  strokeWidth={5}
                />
                <ellipse
                  cx={s * 36 + gx * 8}
                  cy={-650 + gy * 8}
                  rx={11}
                  ry={Math.max(1.5, Math.min(14, eyeH * 0.6))}
                  fill={flat ? "#2c2640" : "#2a1a12"}
                />
                <path
                  d={browLine(s as 1 | -1)}
                  stroke={INK}
                  strokeWidth={9}
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            ))}
            {/* nose */}
            {!flat ? (
              <path
                d="M-6 -626 Q0 -612 10 -622"
                stroke={INK}
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
              />
            ) : null}
            {look.stubble && !flat ? (
              <g fill={INK} opacity={0.38}>
                {Array.from({ length: 34 }).map((_, i) => {
                  const a = 0.12 * Math.PI + (i / 33) * 0.76 * Math.PI;
                  const rr = 64 + ((i * 37) % 22);
                  return (
                    <circle
                      key={i}
                      cx={Math.cos(a) * 80}
                      cy={-640 + Math.sin(a) * rr * 0.98}
                      r={2.6}
                    />
                  );
                })}
              </g>
            ) : null}
            {look.mustache && !flat ? (
              <path
                d="M-42 -604 Q-20 -626 0 -608 Q20 -626 42 -604 Q20 -596 0 -600 Q-20 -596 -42 -604Z"
                fill={look.hair}
                stroke={INK}
                strokeWidth={4}
                strokeLinejoin="round"
              />
            ) : null}
            <Mouth face={face} color={flat ? "#2c2640" : "#7a2a2a"} />
            {look.toque && !flat ? (
              <g fill="#fff" stroke={INK} strokeWidth={SW} strokeLinejoin="round">
                <path d="M-84 -716 C-124 -760 -90 -830 -30 -812 C-20 -862 40 -862 50 -812 C110 -830 128 -760 84 -716 Z" />
                <rect x={-84} y={-724} width={168} height={34} rx={8} />
              </g>
            ) : null}
            {look.glasses && !flat ? (
              <g fill="none" stroke={INK} strokeWidth={6}>
                <circle cx={-36} cy={-650} r={30} />
                <circle cx={36} cy={-650} r={30} />
                <path d="M-6 -652 L6 -652" />
              </g>
            ) : null}
          </g>
          {/* front arm (right) over the torso */}
          <Arm at={[84 * k, -528]} side={1} arm={pose.r} look={look} />
        </g>
      </g>
    </g>
  );
};
