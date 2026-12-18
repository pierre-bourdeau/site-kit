import { parseArgs } from "node:util";
import { runOverflow } from "../overflow.js";

export async function run(args) {
  const { values } = parseArgs({
    args,
    options: {
      base: { type: "string", default: "http://localhost:4321" },
      paths: { type: "string", default: "/" },
    },
  });
  const { chromium } = await import("playwright");
  const failures = await runOverflow({ base: values.base, paths: values.paths.split(","), chromium });
  if (failures.length) {
    for (const f of failures) console.error(`  ✗ ${f}`);
    return 1;
  }
  console.log("Aucun débordement horizontal.");
  return 0;
}
