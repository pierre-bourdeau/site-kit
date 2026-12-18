// Stop: before handing back to Pierre, a Lumos site with changes must pass `npm run check`.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { payload, block } from "./site.mjs";

const input = payload();
const root = input.cwd ?? process.cwd();
// Second stop in a row: Claude already got the failures once, don't loop.
if (input.stop_hook_active || !existsSync(join(root, "astro.config.mjs"))) process.exit(0);

const scripts = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts ?? {};
const status = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
if (!scripts.check || status.status !== 0 || !status.stdout.trim()) process.exit(0);

const r = spawnSync("npm", ["run", "check", "--silent"], { cwd: root, encoding: "utf8" });
if (r.status !== 0) {
  const tail = (r.stdout + r.stderr).trim().split("\n").slice(-60).join("\n");
  block(`\`npm run check\` échoue : corrige avant de rendre la main à Pierre, ou explique-lui ce qui bloque.\n${tail}`);
}
