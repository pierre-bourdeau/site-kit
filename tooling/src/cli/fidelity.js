import { parseArgs } from "node:util";
import { figmaClient, runFidelity } from "../fidelity.js";

export async function run(args) {
  const { values } = parseArgs({
    args,
    options: {
      base: { type: "string", default: "http://localhost:4321" },
      pages: { type: "string", default: "tests/fidelity" },
      out: { type: "string", default: "fidelity-report" },
      tolerance: { type: "string", default: "1" },
    },
  });
  const { chromium } = await import("playwright");
  const { failures, results } = await runFidelity({
    base: values.base,
    pagesDir: values.pages,
    out: values.out,
    tolerance: Number(values.tolerance),
    figma: figmaClient(),
    chromium,
  });
  if (results.length) console.log(`Rapport visuel (non bloquant) : ${values.out}/index.html`);
  if (failures.length) {
    console.error(`\n${failures.length} écart(s) avec Figma (tolérance ±${values.tolerance}px) :`);
    for (const f of failures) console.error(`  ✗ ${f}`);
    return 1;
  }
  console.log("Fidélité au design : tous les éléments sont à leur place.");
  return 0;
}
