/**
 * The design-motion-ui personalities, as numbers for the example page. The source of truth is the skill's
 * scripts/_motion.mjs; motion-demo.test.ts fails if the two drift apart.
 */
export type Personality = "calm" | "snappy" | "playful" | "premium";

export interface Tokens {
  dur: { instant: number; fast: number; base: number; slow: number; hero: number };
  enter: [number, number, number, number];
  exit: [number, number, number, number];
  stagger: number;
  maxStagger: number;
  travel: number;
}

export const PERSONALITIES: Record<Personality, Tokens> = {
  calm: {
    dur: { instant: 90, fast: 160, base: 240, slow: 360, hero: 520 },
    enter: [0.22, 1, 0.36, 1],
    exit: [0.4, 0, 1, 1],
    stagger: 50,
    maxStagger: 400,
    travel: 12,
  },
  snappy: {
    dur: { instant: 70, fast: 120, base: 180, slow: 260, hero: 380 },
    enter: [0.16, 1, 0.3, 1],
    exit: [0.5, 0, 1, 1],
    stagger: 30,
    maxStagger: 300,
    travel: 8,
  },
  playful: {
    dur: { instant: 100, fast: 200, base: 320, slow: 480, hero: 700 },
    enter: [0.34, 1.56, 0.64, 1],
    exit: [0.6, 0, 0.9, 0.4],
    stagger: 70,
    maxStagger: 500,
    travel: 20,
  },
  premium: {
    dur: { instant: 120, fast: 240, base: 400, slow: 640, hero: 960 },
    enter: [0.19, 1, 0.22, 1],
    exit: [0.55, 0, 1, 0.45],
    stagger: 80,
    maxStagger: 500,
    travel: 24,
  },
};

/** Delay in seconds for item `i` of `n`, never pushing the last item past the personality's cap. */
export function staggerDelay(t: Tokens, i: number, n: number): number {
  const step = n > 1 ? Math.min(t.stagger, t.maxStagger / (n - 1)) : 0;
  return (step * i) / 1000;
}
