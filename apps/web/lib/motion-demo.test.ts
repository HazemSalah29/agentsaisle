import { describe, expect, it } from "vitest";
// @ts-expect-error plain ES module shipped inside the skill
import { PERSONALITIES as SKILL } from "../../../registry/official/design-motion-ui/scripts/_motion.mjs";
import { PERSONALITIES, staggerDelay } from "./motion-demo";

const bezier = (s: string) =>
  (/cubic-bezier\(([^)]+)\)/.exec(s)?.[1] ?? "").split(",").map((n) => Number(n.trim()));

describe("motion demo tokens", () => {
  it("match the skill's personalities", () => {
    for (const [name, t] of Object.entries(PERSONALITIES)) {
      const s = SKILL[name];
      expect(t.dur).toEqual(s.dur);
      expect(t.enter).toEqual(bezier(s.ease.enter));
      expect(t.exit).toEqual(bezier(s.ease.exit));
      expect([t.stagger, t.maxStagger, t.travel]).toEqual([s.stagger, s.maxStagger, s.travel]);
    }
  });
  it("caps the total stagger", () => {
    const t = PERSONALITIES.calm;
    expect(staggerDelay(t, 3, 4)).toBeCloseTo(0.15);
    expect(staggerDelay(t, 19, 20) * 1000).toBeLessThanOrEqual(t.maxStagger);
    expect(staggerDelay(t, 0, 1)).toBe(0);
  });
});
