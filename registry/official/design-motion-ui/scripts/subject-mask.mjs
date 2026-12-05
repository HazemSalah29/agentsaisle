// Lift the subject out of a photo into a black and white mask, using macOS's built-in Vision framework.
//   node subject-mask.mjs photo.jpg photo-mask.png
// macOS 14 or later with the Swift compiler (Xcode command line tools). The photo never leaves the machine.
// Elsewhere it exits 2: supply a mask or a transparent PNG from your own editor instead.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export function plan(platform, argv) {
  if (platform !== "darwin")
    return {
      error:
        "subject-mask needs macOS (Vision framework). Supply a mask or a transparent PNG from your own editor.",
    };
  const [input, output] = argv;
  if (!input || !output) return { error: "usage: subject-mask.mjs photo.jpg photo-mask.png" };
  if (!existsSync(input)) return { error: `${input} not found` };
  return { input, output };
}

function main() {
  const p = plan(process.platform, process.argv.slice(2));
  if (p.error) {
    console.error(`subject-mask: ${p.error}`);
    process.exit(2);
  }
  try {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "lift-"));
    const bin = path.join(tmp, "lift");
    execFileSync(
      "swiftc",
      ["-O", path.join(here, "..", "assets", "tools", "lift-subject.swift"), "-o", bin],
      { stdio: "inherit" },
    );
    execFileSync(bin, [path.resolve(p.input), path.resolve(p.output)], { stdio: "inherit" });
  } catch (e) {
    console.error(
      `subject-mask: ${e.code === "ENOENT" ? "swiftc not found (xcode-select --install)" : e.message}`,
    );
    process.exit(2);
  }
}

// realpathSync: a script reached through a symlinked folder must still count as the entry point.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main();
