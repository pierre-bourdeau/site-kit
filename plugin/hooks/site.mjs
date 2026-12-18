// Shared by the hooks: read the payload and find the Lumos site a file belongs to.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export const payload = () => JSON.parse(readFileSync(0, "utf8") || "{}");

/** Nearest folder above `path` holding astro.config.mjs, or null. */
export function siteRoot(path) {
  let dir = resolve(path);
  while (true) {
    if (existsSync(join(dir, "astro.config.mjs"))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export const rel = (root, file) => relative(root, resolve(file)).split("\\").join("/");

/** Exit 2: Claude Code blocks the action and shows stderr to Claude. */
export function block(message) {
  process.stderr.write(message + "\n");
  process.exit(2);
}
