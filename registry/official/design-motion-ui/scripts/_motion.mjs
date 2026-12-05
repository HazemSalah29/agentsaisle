// Pure helpers for design-motion-ui: the four motion personalities, token output and the text-only lint.
// No network. Nothing from the user's project is run or imported; files are read as text.

export const PERSONALITIES = {
  calm: {
    note: "Product UI, dashboards, forms. Quiet, short, never in the way.",
    dur: { instant: 90, fast: 160, base: 240, slow: 360, hero: 520 },
    ease: {
      enter: "cubic-bezier(0.22, 1, 0.36, 1)",
      exit: "cubic-bezier(0.4, 0, 1, 1)",
      move: "cubic-bezier(0.4, 0, 0.2, 1)",
      ambient: "cubic-bezier(0.37, 0, 0.63, 1)",
    },
    stagger: 50,
    maxStagger: 400,
    travel: 12,
  },
  snappy: {
    note: "Tools and dense apps. Fast feedback, almost no wait.",
    dur: { instant: 70, fast: 120, base: 180, slow: 260, hero: 380 },
    ease: {
      enter: "cubic-bezier(0.16, 1, 0.3, 1)",
      exit: "cubic-bezier(0.5, 0, 1, 1)",
      move: "cubic-bezier(0.45, 0, 0.15, 1)",
      ambient: "cubic-bezier(0.37, 0, 0.63, 1)",
    },
    stagger: 30,
    maxStagger: 300,
    travel: 8,
  },
  playful: {
    note: "Consumer, kids, onboarding. Small overshoot, bigger travel.",
    dur: { instant: 100, fast: 200, base: 320, slow: 480, hero: 700 },
    ease: {
      enter: "cubic-bezier(0.34, 1.56, 0.64, 1)",
      exit: "cubic-bezier(0.6, 0, 0.9, 0.4)",
      move: "cubic-bezier(0.5, 0, 0.2, 1.2)",
      ambient: "cubic-bezier(0.45, 0.05, 0.55, 0.95)",
    },
    stagger: 70,
    maxStagger: 500,
    travel: 20,
  },
  premium: {
    note: "Brand sites, launches, portfolios. Slow, smooth, long deceleration.",
    dur: { instant: 120, fast: 240, base: 400, slow: 640, hero: 960 },
    ease: {
      enter: "cubic-bezier(0.19, 1, 0.22, 1)",
      exit: "cubic-bezier(0.55, 0, 1, 0.45)",
      move: "cubic-bezier(0.65, 0, 0.35, 1)",
      ambient: "cubic-bezier(0.37, 0, 0.63, 1)",
    },
    stagger: 80,
    maxStagger: 500,
    travel: 24,
  },
};

export const FORMATS = ["css", "json", "tailwind"];

export function tokens(name) {
  const p = PERSONALITIES[name];
  if (!p)
    throw new Error(
      `unknown personality "${name}". Known: ${Object.keys(PERSONALITIES).join(", ")}`,
    );
  return p;
}

export function renderTokens(name, format = "css") {
  const p = tokens(name);
  if (format === "json") return JSON.stringify({ personality: name, ...p }, null, 2) + "\n";
  if (format === "tailwind") {
    const pad = (o, fn) =>
      Object.entries(o)
        .map(([k, v]) => `        ${k}: "${fn(v)}",`)
        .join("\n");
    return [
      `// motion tokens: ${name}. Merge into tailwind.config theme.extend`,
      "{",
      "  transitionDuration: {",
      pad(p.dur, (v) => `${v}ms`),
      "  },",
      "  transitionTimingFunction: {",
      pad(p.ease, (v) => v),
      "  },",
      "}",
      "",
    ]
      .join("\n")
      .replace(/^ {8}/gm, "    ");
  }
  if (format !== "css") throw new Error(`unknown format "${format}". Known: ${FORMATS.join(", ")}`);
  const lines = [`/* motion tokens: ${name} (${p.note}) */`, ":root {"];
  for (const [k, v] of Object.entries(p.dur)) lines.push(`  --motion-duration-${k}: ${v}ms;`);
  for (const [k, v] of Object.entries(p.ease)) lines.push(`  --motion-ease-${k}: ${v};`);
  lines.push(`  --motion-stagger: ${p.stagger}ms;`, `  --motion-stagger-max: ${p.maxStagger}ms;`);
  lines.push(
    `  --motion-travel: ${p.travel}px;`,
    "}",
    "",
    "@media (prefers-reduced-motion: reduce) {",
    "  :root {",
  );
  for (const k of Object.keys(p.dur)) lines.push(`    --motion-duration-${k}: 1ms;`);
  lines.push("    --motion-stagger: 0ms;", "    --motion-travel: 0px;", "  }", "}", "");
  return lines.join("\n");
}

// ---- lint ----------------------------------------------------------------------------------------------------

export const RULES = {
  MU01: "Duration over 1200 ms on a non-looping animation",
  MU02: "transition on all properties",
  MU03: "linear easing on a transition",
  MU04: "Transition on a layout property (width, height, top, left, margin, padding)",
  MU05: "Motion without any prefers-reduced-motion handling",
  MU06: "Stagger step over 150 ms",
};

export const MAX_DURATION_MS = 1200;
export const MAX_STAGGER_MS = 150;

const toMs = (n, unit) => (unit === "s" ? n * 1000 : n);
const LAYOUT = /\b(width|height|top|left|right|bottom|margin(?:-[a-z]+)?|padding(?:-[a-z]+)?)\b/;

/** Findings for one file's text. `file` is only used in the result. Line numbers start at 1. */
export function lintText(file, text) {
  const out = [];
  const add = (rule, line, note) => out.push({ rule, file, line, note });
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const ln = i + 1;
    const line = raw.trim();
    if (!line || line.startsWith("//") || line.startsWith("/*") || line.startsWith("*")) return;
    const isTransition =
      /\btransition(-property|-timing-function)?\s*:/i.test(line) || /\btransition\s*=/.test(line);
    const looping = /infinite|repeat:\s*Infinity|repeat="indefinite"/i.test(line);
    // MU01: durations in CSS (700ms, 2s) and in JS option objects (duration: 2 means seconds)
    if (!looping && /(transition|animation|duration)/i.test(line)) {
      let seen = false;
      for (const m of line.matchAll(/(?<![\w.-])(\d*\.?\d+)(ms|s)\b/g)) {
        if (/delay/i.test(line.slice(Math.max(0, m.index - 20), m.index))) continue;
        if (toMs(Number(m[1]), m[2]) > MAX_DURATION_MS && !seen) {
          add("MU01", ln, `${m[0]} is longer than ${MAX_DURATION_MS} ms`);
          seen = true;
        }
      }
      const js = /\bduration\s*:\s*(\d*\.?\d+)\b(?!\s*(?:ms|s))/.exec(line);
      if (!seen && js && Number(js[1]) * 1000 > MAX_DURATION_MS)
        add("MU01", ln, `duration ${js[1]} s is longer than ${MAX_DURATION_MS} ms`);
    }
    if (isTransition && /(^|[\s:])all\b/.test(line.replace(/transition-property\s*:/i, ":")))
      add("MU02", ln, "name the properties (opacity, transform)");
    if (/\btransition-all\b/.test(line)) add("MU02", ln, "transition-all animates every property");
    if (isTransition && /\blinear\b/.test(line) && !looping)
      add("MU03", ln, "use an ease-out for entrances, ease-in for exits");
    if (/\bease-linear\b/.test(line) && /\btransition\b/.test(line))
      add("MU03", ln, "ease-linear on a transition");
    if (isTransition && !/all\b/.test(line)) {
      const m = LAYOUT.exec(line.replace(/^.*?transition[a-z-]*\s*[:=]/i, ""));
      if (m) add("MU04", ln, `${m[1]} triggers layout; animate transform or opacity`);
    }
    // MU06: delay built from an index times a step, or a framer stagger
    const step =
      /delay[^;\n]*\*\s*(\d*\.?\d+)(ms|s)?\b/i.exec(line) ??
      /\*\s*(\d*\.?\d+)(ms|s)\b[^;\n]*delay/i.exec(line);
    if (step && toMs(Number(step[1]), step[2] ?? "ms") > MAX_STAGGER_MS)
      add("MU06", ln, `stagger step ${step[1]}${step[2] ?? "ms"} is over ${MAX_STAGGER_MS} ms`);
    const sc = /staggerChildren\s*:\s*(\d*\.?\d+)/.exec(line);
    if (sc && Number(sc[1]) * 1000 > MAX_STAGGER_MS)
      add("MU06", ln, `staggerChildren ${sc[1]} s is over ${MAX_STAGGER_MS} ms`);
  });
  return out;
}

const hasMotion = (t) =>
  /@keyframes|\btransition\s*[:=]|\banimation\s*:|\banimate\(|framer-motion|\bmotion\./.test(t);
const hasReduced = (t) =>
  /prefers-reduced-motion|useReducedMotion|motion-reduce:|reducedMotion/.test(t);

/** `files` is [{file, text}]. Adds the project-level MU05 finding when motion exists and nothing handles reduced motion. */
export function lintProject(files) {
  const out = files.flatMap((f) => lintText(f.file, f.text));
  const motion = files.filter((f) => hasMotion(f.text));
  if (motion.length && !files.some((f) => hasReduced(f.text)))
    out.push({
      rule: "MU05",
      file: motion[0].file,
      line: 1,
      note: `${motion.length} file(s) animate; none honor prefers-reduced-motion`,
    });
  return out;
}

export function formatFindings(findings, cap = 40) {
  if (!findings.length) return ["motion-lint: clean"];
  const lines = findings.slice(0, cap - 2).map((f) => `${f.rule} ${f.file}:${f.line} ${f.note}`);
  if (findings.length > cap - 2) lines.push(`... and ${findings.length - (cap - 2)} more`);
  lines.push(`motion-lint: ${findings.length} finding(s)`);
  return lines;
}
